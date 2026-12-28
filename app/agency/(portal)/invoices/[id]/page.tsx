import { notFound } from 'next/navigation'
import Link from 'next/link'
import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { ArrowLeft } from 'lucide-react'
import { PrintInvoiceButton } from '@/components/agency/print-invoice-button'
import { getAgencySettings, requireAgencyAdmin } from '@/lib/agency/auth'
import { db } from '@/lib/db'
import { agencyInvoices, restaurants } from '@/lib/db/schema'
import { formatDateTimeIST, formatInr } from '@/lib/format'

export const dynamic = 'force-dynamic'

const uuidSchema = z.string().uuid()

export default async function AgencyInvoicePrintPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  await requireAgencyAdmin()
  const { id } = await params
  if (!uuidSchema.safeParse(id).success) notFound()

  const [row] = await db
    .select({ invoice: agencyInvoices, restaurant: restaurants })
    .from(agencyInvoices)
    .innerJoin(restaurants, eq(restaurants.id, agencyInvoices.restaurantId))
    .where(eq(agencyInvoices.id, id))
    .limit(1)
  if (!row) notFound()

  const settings = await getAgencySettings()
  const { invoice, restaurant } = row

  return (
    <div className="mx-auto grid max-w-2xl gap-4">
      <div className="flex items-center justify-between print:hidden">
        <Link
          href="/agency/billing"
          className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-muted hover:text-ink"
        >
          <ArrowLeft className="size-3.5" />
          Back to Billing
        </Link>
        <PrintInvoiceButton />
      </div>

      <article className="rounded-xl border border-line bg-white p-8 print:rounded-none print:border-0 print:p-0">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-6">
          <div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="https://dinegrowth.in/logo.webp"
              alt="DineGrowth"
              className="mb-2 size-9 rounded-lg object-cover"
            />
            <h1 className="text-[18px] font-bold text-ink">
              {settings.legalName || settings.agencyName}
            </h1>
            {settings.address ? (
              <p className="mt-1 max-w-xs text-[12px] text-muted">{settings.address}</p>
            ) : null}
            {settings.gstin ? (
              <p className="mt-1 font-mono text-[11.5px] text-ink">GSTIN: {settings.gstin}</p>
            ) : null}
            <p className="mt-0.5 text-[12px] text-muted">{settings.supportEmail}</p>
          </div>
          <div className="text-right">
            <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted">
              Tax Invoice
            </p>
            <p className="mt-1 font-mono text-[16px] font-bold text-ink">{invoice.invoiceNumber}</p>
            <p className="mt-1 text-[12px] text-muted">
              Issued: {formatDateTimeIST(invoice.issuedAt)}
            </p>
            <span
              className={`mt-2 inline-block rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase ${
                invoice.status === 'paid'
                  ? 'bg-[#edf7ef] text-[#1f6a32]'
                  : invoice.status === 'void'
                    ? 'bg-stone text-muted'
                    : 'bg-amber-50 text-amber-800'
              }`}
            >
              {invoice.status}
            </span>
          </div>
        </div>

        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          <div>
            <p className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted">
              Billed To
            </p>
            <p className="mt-1 text-[14px] font-semibold text-ink">{restaurant.name}</p>
            <p className="text-[12.5px] text-muted">
              {restaurant.locality ? `${restaurant.locality}, ` : ''}
              {restaurant.city}
            </p>
            <p className="text-[12px] text-muted">{restaurant.notificationEmail}</p>
            {restaurant.gstin ? (
              <p className="mt-1 font-mono text-[11.5px] text-ink">GSTIN: {restaurant.gstin}</p>
            ) : null}
          </div>
          <div className="sm:text-right">
            <p className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted">
              Service Period
            </p>
            <p className="mt-1 text-[13.5px] font-semibold text-ink">{invoice.periodLabel}</p>
            <p className="mt-0.5 font-mono text-[11.5px] text-muted">SAC: {invoice.sacCode}</p>
          </div>
        </div>

        <table className="mt-7 w-full border-collapse text-left text-[13px]">
          <thead>
            <tr className="border-y border-line bg-paper/50 text-[11px] font-semibold uppercase tracking-[0.06em] text-muted">
              <th className="py-2.5 pr-3">Description</th>
              <th className="w-24 py-2.5 text-center">SAC</th>
              <th className="w-28 py-2.5 text-right">Amount</th>
            </tr>
          </thead>
          <tbody>
            <tr className="border-b border-line/70">
              <td className="py-3.5 pr-3 font-medium text-ink">
                DineGrowth OS Platform Subscription ({invoice.periodLabel})
                {invoice.notes ? (
                  <p className="mt-0.5 text-[11.5px] font-normal text-muted">{invoice.notes}</p>
                ) : null}
              </td>
              <td className="py-3.5 text-center font-mono text-[12px] text-muted">
                {invoice.sacCode}
              </td>
              <td className="py-3.5 text-right font-medium tabular-nums text-ink">
                {formatInr(invoice.amountInr)}
              </td>
            </tr>
          </tbody>
        </table>

        <div className="mt-5 flex justify-end">
          <div className="grid w-64 gap-1.5 text-[13px]">
            <div className="flex justify-between text-muted">
              <span>Subtotal</span>
              <span className="tabular-nums text-ink">{formatInr(invoice.amountInr)}</span>
            </div>
            <div className="flex justify-between text-muted">
              <span>GST ({invoice.gstPercent}%)</span>
              <span className="tabular-nums text-ink">{formatInr(invoice.gstInr)}</span>
            </div>
            <div className="mt-1 flex justify-between border-t border-line pt-2 text-[15px] font-bold text-ink">
              <span>Total</span>
              <span className="tabular-nums">{formatInr(invoice.totalInr)}</span>
            </div>
          </div>
        </div>

        <p className="mt-10 border-t border-line pt-4 text-center text-[11.5px] text-muted">
          This is a computer-generated invoice issued by {settings.legalName || settings.agencyName}.
        </p>
      </article>
    </div>
  )
}
