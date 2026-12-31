import { and, eq, inArray, sql } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '@/lib/db'
import { restaurantTables, restaurants, tableSessions } from '@/lib/db/schema'
import { getContext } from '@/lib/auth/context'
import { can } from '@/lib/permissions'
import { readTableQrStateMap } from '@/lib/table-qr-mode'
import { readPaymentConfig } from '@/lib/upi'

export const dynamic = 'force-dynamic'

const bodySchema = z.object({
  tableLabel: z.string().trim().min(1).max(24),
  mode: z.enum(['auto', 'payment', 'review', 'ordering']),
})

/**
 * Lets Owner / Manager / Host / Waiter switch a table's QR mode:
 * - `'payment'`  — ONLY while an unpaid bill is open AND UPI payments are configured
 * - `'review'` / `'ordering'` — ONLY after the table's bill is marked paid
 */
export async function PATCH(request: Request) {
  const context = await getContext()
  if (!context) return Response.json({ error: 'Unauthorized' }, { status: 401 })
  if (
    !can(context.role, 'orders:write') &&
    !can(context.role, 'bookings:write') &&
    !can(context.role, 'settings:write')
  ) {
    return Response.json({ error: 'Forbidden' }, { status: 403 })
  }

  const parsed = bodySchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) {
    return Response.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid QR mode request.' },
      { status: 400 },
    )
  }

  const { tableLabel, mode } = parsed.data

  const result = await db.transaction(async (tx) => {
    const [table] = await tx
      .select({ id: restaurantTables.id, label: restaurantTables.label, qrCode: restaurantTables.qrCode })
      .from(restaurantTables)
      .where(
        and(
          eq(restaurantTables.restaurantId, context.restaurant.id),
          eq(restaurantTables.label, tableLabel),
        ),
      )
      .limit(1)

    if (!table) {
      return { ok: false as const, status: 404, error: `Table "${tableLabel}" not found.` }
    }

    const [activeSession] = await tx
      .select({ id: tableSessions.id })
      .from(tableSessions)
      .where(
        and(
          eq(tableSessions.restaurantId, context.restaurant.id),
          eq(tableSessions.tableLabel, table.label),
          inArray(tableSessions.status, ['open', 'bill_requested']),
        ),
      )
      .limit(1)

    const [restRow] = await tx
      .select({ branding: restaurants.branding })
      .from(restaurants)
      .where(eq(restaurants.id, context.restaurant.id))
      .limit(1)
    const currentBranding = (restRow?.branding ?? {}) as Record<string, unknown>

    if (mode === 'payment') {
      if (!activeSession) {
        return { ok: false as const, status: 409, error: `Table ${table.label} has no open bill to pay.` }
      }
      const payCfg = readPaymentConfig(currentBranding)
      if (!payCfg.enabled) {
        return {
          ok: false as const,
          status: 409,
          error: 'Enable your UPI Merchant QR under Payment Integrations first.',
        }
      }
    } else if (activeSession) {
      return {
        ok: false as const,
        status: 409,
        error: `Cannot switch to ${mode} while Table ${table.label} has an unpaid bill. Mark the bill paid first.`,
      }
    }

    const qrMap = readTableQrStateMap(currentBranding)
    qrMap[table.qrCode] = {
      mode,
      updatedAt: Date.now(),
      ...(mode === 'payment' && activeSession ? { sessionId: activeSession.id } : {}),
    }

    await tx
      .update(restaurants)
      .set({
        branding: {
          ...currentBranding,
          tableQrState: qrMap,
        },
        ordersVersion: sql`${restaurants.ordersVersion} + 1`,
        updatedAt: new Date(),
      })
      .where(eq(restaurants.id, context.restaurant.id))

    return { ok: true as const, qrCode: table.qrCode, mode }
  })

  if (!result.ok) {
    return Response.json({ error: result.error }, { status: result.status })
  }
  return Response.json({ ok: true, qrCode: result.qrCode, mode: result.mode })
}
