import { and, desc, eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { financeEntries, type FinanceEntryType, type PaymentMode } from '@/lib/db/schema'
import { getContext } from '@/lib/auth/context'
import { can } from '@/lib/permissions'
import { isValidDateString, istDateString } from '@/lib/format'

export const dynamic = 'force-dynamic'

const VALID_TYPES = new Set<FinanceEntryType>(['expense', 'income'])
const VALID_MODES = new Set<PaymentMode>(['upi', 'cash', 'card', 'bank_transfer', 'other'])

function csvEscape(value: string | number | null | undefined): string {
  const s = String(value ?? '')
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

/** CSV Export for the restaurant owner's finance ledger. */
export async function GET() {
  const context = await getContext()
  if (!context) return new Response('Unauthorized', { status: 401 })
  if (!can(context.role, 'finance:read')) return new Response('Forbidden', { status: 403 })

  const rows = await db
    .select()
    .from(financeEntries)
    .where(eq(financeEntries.restaurantId, context.restaurant.id))
    .orderBy(desc(financeEntries.entryDate), desc(financeEntries.createdAt))

  const lines = [
    'Date,Type,Category,Title,Amount (INR),Payment Mode,Vendor,Notes',
    ...rows.map((r) =>
      [
        csvEscape(r.entryDate),
        csvEscape(r.type),
        csvEscape(r.category),
        csvEscape(r.title),
        r.amountInr,
        csvEscape(r.paymentMode),
        csvEscape(r.vendor),
        csvEscape(r.notes),
      ].join(','),
    ),
  ]

  return new Response(lines.join('\n'), {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${context.restaurant.slug}-finance-ledger.csv"`,
      'Cache-Control': 'no-store',
    },
  })
}

export async function POST(request: Request) {
  const context = await getContext()
  if (!context) return Response.json({ error: 'Unauthorized' }, { status: 401 })
  if (!can(context.role, 'finance:write')) return Response.json({ error: 'Owner access required.' }, { status: 403 })

  let body: {
    type?: string
    category?: string
    title?: string
    amountInr?: number | string
    paymentMode?: string
    entryDate?: string
    vendor?: string
    notes?: string
  }
  try {
    body = (await request.json()) as typeof body
  } catch {
    return Response.json({ error: 'Invalid request body.' }, { status: 400 })
  }

  const type: FinanceEntryType = VALID_TYPES.has(body.type as FinanceEntryType)
    ? (body.type as FinanceEntryType)
    : 'expense'
  const category = (body.category ?? '').trim().slice(0, 60)
  const title = (body.title ?? '').trim().slice(0, 120)
  const amountInr = Math.round(Number(body.amountInr))
  const paymentMode: PaymentMode = VALID_MODES.has(body.paymentMode as PaymentMode)
    ? (body.paymentMode as PaymentMode)
    : 'upi'
  const entryDate = body.entryDate && isValidDateString(body.entryDate) ? body.entryDate : istDateString()

  if (!category) return Response.json({ error: 'Choose a category.' }, { status: 400 })
  if (title.length < 2) return Response.json({ error: 'Enter a short description.' }, { status: 400 })
  if (!Number.isFinite(amountInr) || amountInr <= 0 || amountInr > 100_000_000) {
    return Response.json({ error: 'Enter a valid amount in ₹.' }, { status: 400 })
  }

  const [created] = await db
    .insert(financeEntries)
    .values({
      restaurantId: context.restaurant.id,
      type,
      category,
      title,
      amountInr,
      paymentMode,
      entryDate,
      vendor: body.vendor?.trim().slice(0, 80) || null,
      notes: body.notes?.trim().slice(0, 300) || null,
      createdByUserId: context.user.id,
    })
    .returning()

  return Response.json({ ok: true, entry: created }, { status: 201 })
}

export async function DELETE(request: Request) {
  const context = await getContext()
  if (!context) return Response.json({ error: 'Unauthorized' }, { status: 401 })
  if (!can(context.role, 'finance:write')) return Response.json({ error: 'Owner access required.' }, { status: 403 })

  const id = new URL(request.url).searchParams.get('id')?.trim()
  if (!id) return Response.json({ error: 'Entry ID required.' }, { status: 400 })

  await db
    .delete(financeEntries)
    .where(and(eq(financeEntries.id, id), eq(financeEntries.restaurantId, context.restaurant.id)))

  return Response.json({ ok: true })
}
