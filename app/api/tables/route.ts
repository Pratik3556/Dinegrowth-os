import { NextResponse } from 'next/server'
import { and, asc, eq, inArray } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '@/lib/db'
import { restaurantTables, tableSessions } from '@/lib/db/schema'
import { getContext } from '@/lib/auth/context'
import { can } from '@/lib/permissions'
import { bumpOrdersVersion } from '@/lib/services/orders'
import { randomToken } from '@/lib/security'

export const dynamic = 'force-dynamic'

function makeQrCode(): string {
  return (
    randomToken(6)
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '')
      .slice(0, 8) || `t${Date.now().toString(36).slice(-5)}`
  )
}

const createSingleSchema = z.object({
  mode: z.literal('single').default('single'),
  label: z.string().trim().min(1, 'Enter a table label (e.g. T1).').max(24),
  zone: z.string().trim().min(1).max(40).default('Main Dining'),
  seats: z.number().int().min(1).max(24).default(4),
  shape: z.enum(['square', 'round', 'booth', 'rect']).default('square'),
  layoutX: z.number().finite().min(60).max(940).optional(),
  layoutY: z.number().finite().min(80).max(920).optional(),
})

const createBatchSchema = z.object({
  mode: z.literal('batch'),
  prefix: z.string().trim().max(10).default('T'),
  start: z.number().int().min(1).max(500),
  end: z.number().int().min(1).max(500),
  zone: z.string().trim().min(1).max(40).default('Main Dining'),
  seats: z.number().int().min(1).max(24).default(4),
  shape: z.enum(['square', 'round', 'booth', 'rect']).default('square'),
})

const patchSchema = z.object({
  id: z.string().uuid(),
  label: z.string().trim().min(1).max(24).optional(),
  zone: z.string().trim().min(1).max(40).optional(),
  seats: z.number().int().min(1).max(24).optional(),
  shape: z.enum(['square', 'round', 'booth', 'rect']).optional(),
})

const deleteSchema = z.object({
  id: z.string().uuid(),
})

function canManageTables(role: string): boolean {
  return role === 'owner' || role === 'manager' || can(role as Parameters<typeof can>[0], 'links:write')
}

export async function GET() {
  const context = await getContext()
  if (!context) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 })

  const rows = await db
    .select({
      id: restaurantTables.id,
      label: restaurantTables.label,
      zone: restaurantTables.zone,
      seats: restaurantTables.seats,
      qrCode: restaurantTables.qrCode,
      layoutX: restaurantTables.layoutX,
      layoutY: restaurantTables.layoutY,
      shape: restaurantTables.shape,
      isActive: restaurantTables.isActive,
    })
    .from(restaurantTables)
    .where(and(eq(restaurantTables.restaurantId, context.restaurant.id), eq(restaurantTables.isActive, true)))
    .orderBy(asc(restaurantTables.zone), asc(restaurantTables.label))

  return NextResponse.json({ ok: true, tables: rows })
}

export async function POST(request: Request) {
  const context = await getContext()
  if (!context) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 })
  if (!canManageTables(context.role)) {
    return NextResponse.json({ ok: false, error: 'Only owners or managers can add tables.' }, { status: 403 })
  }

  const raw = await request.json().catch(() => null)
  const isBatch = raw && typeof raw === 'object' && 'mode' in raw && raw.mode === 'batch'

  const restaurantId = context.restaurant.id
  const existing = await db
    .select({ id: restaurantTables.id, label: restaurantTables.label })
    .from(restaurantTables)
    .where(eq(restaurantTables.restaurantId, restaurantId))

  const existingLabels = new Set(existing.map((e) => e.label.toLowerCase()))

  if (isBatch) {
    const parsed = createBatchSchema.safeParse(raw)
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid batch range.' },
        { status: 400 },
      )
    }
    const { prefix, start, end, zone, seats, shape } = parsed.data
    const low = Math.min(start, end)
    const high = Math.min(low + 49, Math.max(start, end))
    const labels: string[] = []
    for (let i = low; i <= high; i++) {
      const lbl = `${prefix}${i}`.slice(0, 24)
      if (!existingLabels.has(lbl.toLowerCase())) labels.push(lbl)
    }
    if (labels.length === 0) {
      return NextResponse.json({ ok: false, error: 'All tables in that range already exist.' }, { status: 409 })
    }

    const baseIdx = existing.length
    const inserted = await db
      .insert(restaurantTables)
      .values(
        labels.map((label, i) => {
          const idx = baseIdx + i
          const col = idx % 5
          const row = Math.floor(idx / 5) % 4
          return {
            restaurantId,
            label,
            zone,
            seats,
            shape,
            qrCode: makeQrCode(),
            layoutX: 160 + col * 170,
            layoutY: 180 + row * 190,
            isActive: true,
          }
        }),
      )
      .returning()

    await bumpOrdersVersion(restaurantId)
    return NextResponse.json({ ok: true, created: inserted.length, tables: inserted }, { status: 201 })
  }

  const parsed = createSingleSchema.safeParse(raw)
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid table details.' },
      { status: 400 },
    )
  }

  if (existingLabels.has(parsed.data.label.toLowerCase())) {
    return NextResponse.json(
      { ok: false, error: `Table "${parsed.data.label}" already exists.` },
      { status: 409 },
    )
  }

  const idx = existing.length
  const col = idx % 5
  const row = Math.floor(idx / 5) % 4

  let created: typeof restaurantTables.$inferSelect | null = null
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const [inserted] = await db
        .insert(restaurantTables)
        .values({
          restaurantId,
          label: parsed.data.label,
          zone: parsed.data.zone,
          seats: parsed.data.seats,
          shape: parsed.data.shape,
          qrCode: makeQrCode(),
          layoutX: Math.round(parsed.data.layoutX ?? 160 + col * 170),
          layoutY: Math.round(parsed.data.layoutY ?? 180 + row * 190),
          isActive: true,
        })
        .returning()
      if (inserted) {
        created = inserted
        break
      }
    } catch {
      /* retry on rare qrCode collision */
    }
  }

  if (!created) {
    return NextResponse.json({ ok: false, error: 'Could not create table.' }, { status: 500 })
  }

  await bumpOrdersVersion(restaurantId)
  return NextResponse.json({ ok: true, table: created }, { status: 201 })
}

export async function PATCH(request: Request) {
  const context = await getContext()
  if (!context) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 })
  if (!canManageTables(context.role)) {
    return NextResponse.json({ ok: false, error: 'Forbidden' }, { status: 403 })
  }

  const parsed = patchSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: 'Invalid table update.' }, { status: 400 })
  }

  const [updated] = await db
    .update(restaurantTables)
    .set({
      ...(parsed.data.label ? { label: parsed.data.label } : {}),
      ...(parsed.data.zone ? { zone: parsed.data.zone } : {}),
      ...(parsed.data.seats ? { seats: parsed.data.seats } : {}),
      ...(parsed.data.shape ? { shape: parsed.data.shape } : {}),
    })
    .where(and(eq(restaurantTables.id, parsed.data.id), eq(restaurantTables.restaurantId, context.restaurant.id)))
    .returning()

  if (!updated) return NextResponse.json({ ok: false, error: 'Table not found.' }, { status: 404 })
  await bumpOrdersVersion(context.restaurant.id)
  return NextResponse.json({ ok: true, table: updated })
}

export async function DELETE(request: Request) {
  const context = await getContext()
  if (!context) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 })
  if (!canManageTables(context.role)) {
    return NextResponse.json({ ok: false, error: 'Forbidden' }, { status: 403 })
  }

  const parsed = deleteSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: 'Invalid table ID.' }, { status: 400 })
  }

  const [tbl] = await db
    .select({ id: restaurantTables.id, label: restaurantTables.label })
    .from(restaurantTables)
    .where(and(eq(restaurantTables.id, parsed.data.id), eq(restaurantTables.restaurantId, context.restaurant.id)))
    .limit(1)
  if (!tbl) return NextResponse.json({ ok: false, error: 'Table not found.' }, { status: 404 })

  const [openSess] = await db
    .select({ id: tableSessions.id })
    .from(tableSessions)
    .where(
      and(
        eq(tableSessions.restaurantId, context.restaurant.id),
        eq(tableSessions.tableLabel, tbl.label),
        inArray(tableSessions.status, ['open', 'bill_requested']),
      ),
    )
    .limit(1)
  if (openSess) {
    return NextResponse.json(
      { ok: false, error: `Close Table ${tbl.label}'s open bill before deleting it.` },
      { status: 409 },
    )
  }

  await db
    .delete(restaurantTables)
    .where(and(eq(restaurantTables.id, tbl.id), eq(restaurantTables.restaurantId, context.restaurant.id)))

  await bumpOrdersVersion(context.restaurant.id)
  return NextResponse.json({ ok: true })
}
