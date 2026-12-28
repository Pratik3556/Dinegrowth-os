import { NextResponse } from 'next/server'
import { desc, eq, like } from 'drizzle-orm'
import { z } from 'zod'
import { getAgencyAdmin, getAgencySettings } from '@/lib/agency/auth'
import { db } from '@/lib/db'
import { agencyInvoices, restaurants } from '@/lib/db/schema'
import { sendEmail } from '@/lib/email/brevo'
import { agencyInvoiceEmail } from '@/lib/email/templates'

const createSchema = z.object({
  restaurantId: z.string().uuid(),
  amountInr: z.number().finite().min(1).max(1_000_000),
  gstPercent: z.number().int().min(0).max(28).default(18),
  sacCode: z.string().trim().min(4).max(12).default('998314'),
  periodLabel: z.string().trim().min(2).max(60),
  notes: z.string().trim().max(300).optional(),
})

const patchSchema = z.object({
  id: z.string().uuid(),
  status: z.enum(['paid', 'unpaid', 'void']).optional(),
  sendEmail: z.boolean().optional(),
})

const deleteSchema = z.object({ id: z.string().uuid() })

export async function GET() {
  const admin = await getAgencyAdmin()
  if (!admin) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 })

  const rows = await db
    .select({
      id: agencyInvoices.id,
      invoiceNumber: agencyInvoices.invoiceNumber,
      restaurantId: agencyInvoices.restaurantId,
      restaurantName: restaurants.name,
      amountInr: agencyInvoices.amountInr,
      gstPercent: agencyInvoices.gstPercent,
      gstInr: agencyInvoices.gstInr,
      totalInr: agencyInvoices.totalInr,
      sacCode: agencyInvoices.sacCode,
      periodLabel: agencyInvoices.periodLabel,
      status: agencyInvoices.status,
      notes: agencyInvoices.notes,
      issuedAt: agencyInvoices.issuedAt,
      paidAt: agencyInvoices.paidAt,
    })
    .from(agencyInvoices)
    .innerJoin(restaurants, eq(restaurants.id, agencyInvoices.restaurantId))
    .orderBy(desc(agencyInvoices.issuedAt))

  return NextResponse.json({ ok: true, invoices: rows })
}

export async function POST(request: Request) {
  const admin = await getAgencyAdmin()
  if (!admin) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 })

  const parsed = createSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid invoice.' },
      { status: 400 },
    )
  }

  const settings = await getAgencySettings()
  const year = new Date().getFullYear()
  const prefix = `${settings.invoicePrefix || 'DG-INV'}-${year}-`
  const [existingNums, [outlet]] = await Promise.all([
    db
      .select({ invoiceNumber: agencyInvoices.invoiceNumber })
      .from(agencyInvoices)
      .where(like(agencyInvoices.invoiceNumber, `${prefix}%`)),
    db.select({ name: restaurants.name }).from(restaurants).where(eq(restaurants.id, parsed.data.restaurantId)).limit(1),
  ])

  if (!outlet) return NextResponse.json({ ok: false, error: 'Outlet not found.' }, { status: 404 })

  let maxSeq = 0
  for (const row of existingNums) {
    const tail = row.invoiceNumber.slice(prefix.length)
    const num = Number.parseInt(tail, 10)
    if (Number.isFinite(num) && num > maxSeq) maxSeq = num
  }
  const seq = String(maxSeq + 1).padStart(3, '0')
  const invoiceNumber = `${prefix}${seq}`
  const amountInr = Math.round(parsed.data.amountInr)
  const gstInr = Math.round((amountInr * parsed.data.gstPercent) / 100)
  const totalInr = amountInr + gstInr

  const [created] = await db
    .insert(agencyInvoices)
    .values({
      invoiceNumber,
      restaurantId: parsed.data.restaurantId,
      amountInr,
      gstPercent: parsed.data.gstPercent,
      gstInr,
      totalInr,
      sacCode: parsed.data.sacCode,
      periodLabel: parsed.data.periodLabel,
      status: 'unpaid',
      notes: parsed.data.notes || null,
    })
    .returning()

  return NextResponse.json(
    { ok: true, invoice: { ...created!, restaurantName: outlet.name } },
    { status: 201 },
  )
}

export async function PATCH(request: Request) {
  const admin = await getAgencyAdmin()
  if (!admin) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 })

  const parsed = patchSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ ok: false, error: 'Invalid request.' }, { status: 400 })

  if (parsed.data.sendEmail) {
    const [row] = await db
      .select({ invoice: agencyInvoices, restaurant: restaurants })
      .from(agencyInvoices)
      .innerJoin(restaurants, eq(restaurants.id, agencyInvoices.restaurantId))
      .where(eq(agencyInvoices.id, parsed.data.id))
      .limit(1)
    if (!row) return NextResponse.json({ ok: false, error: 'Invoice not found.' }, { status: 404 })

    const settings = await getAgencySettings()
    const invoiceUrl = `https://${settings.agencyDomain}/agency/invoices/${row.invoice.id}`
    const tpl = agencyInvoiceEmail({
      invoiceNumber: row.invoice.invoiceNumber,
      restaurantName: row.restaurant.name,
      periodLabel: row.invoice.periodLabel,
      totalInr: row.invoice.totalInr,
      invoiceUrl,
      supportEmail: settings.supportEmail,
    })
    const mail = await sendEmail({
      to: row.restaurant.notificationEmail,
      subject: tpl.subject,
      html: tpl.html,
      restaurantId: row.restaurant.id,
      kind: 'agency_invoice',
    })
    return NextResponse.json({
      ok: mail.status !== 'failed',
      emailStatus: mail.status,
      sentTo: row.restaurant.notificationEmail,
      error: mail.status === 'failed' ? 'Email delivery failed. Check Brevo settings.' : undefined,
    })
  }

  if (!parsed.data.status) {
    return NextResponse.json({ ok: false, error: 'Provide status or sendEmail.' }, { status: 400 })
  }

  const [updated] = await db
    .update(agencyInvoices)
    .set({
      status: parsed.data.status,
      paidAt: parsed.data.status === 'paid' ? new Date() : null,
    })
    .where(eq(agencyInvoices.id, parsed.data.id))
    .returning()

  return NextResponse.json({ ok: true, invoice: updated })
}

export async function DELETE(request: Request) {
  const admin = await getAgencyAdmin()
  if (!admin) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 })

  const parsed = deleteSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ ok: false, error: 'Invalid ID.' }, { status: 400 })

  await db.delete(agencyInvoices).where(eq(agencyInvoices.id, parsed.data.id))
  return NextResponse.json({ ok: true })
}
