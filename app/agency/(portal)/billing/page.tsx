import Link from 'next/link'
import { desc, eq } from 'drizzle-orm'
import { AgencyInvoicesSection } from '@/components/agency/billing-invoices'
import { getAgencySettings } from '@/lib/agency/auth'
import { getAgencyBillingOverview } from '@/lib/agency/service'
import { db } from '@/lib/db'
import { agencyInvoices, restaurants } from '@/lib/db/schema'
import { formatInr } from '@/lib/format'

export const dynamic = 'force-dynamic'

export default async function AgencyBillingPage() {
  const [billing, settings, invoiceRows] = await Promise.all([
    getAgencyBillingOverview(),
    getAgencySettings(),
    db
      .select({
        id: agencyInvoices.id,
        invoiceNumber: agencyInvoices.invoiceNumber,
        restaurantId: agencyInvoices.restaurantId,
        restaurantName: restaurants.name,
        amountInr: agencyInvoices.amountInr,
        gstPercent: agencyInvoices.gstPercent,
        gstInr: agencyInvoices.gstInr,
        totalInr: agencyInvoices.totalInr,
        periodLabel: agencyInvoices.periodLabel,
        status: agencyInvoices.status,
        issuedAt: agencyInvoices.issuedAt,
      })
      .from(agencyInvoices)
      .innerJoin(restaurants, eq(restaurants.id, agencyInvoices.restaurantId))
      .orderBy(desc(agencyInvoices.issuedAt)),
  ])
  const arrInr = billing.kpis.mrrInr * 12

  return (
    <div className="grid w-full min-w-0 gap-5">
      <div>
        <h1 className="text-[20px] font-semibold tracking-tight text-ink">Billing</h1>
        <p className="mt-0.5 text-[13px] text-muted">
          Recurring revenue, subscriptions, and printable GST invoices.
        </p>
      </div>

      <div className="grid grid-cols-2 divide-y divide-line overflow-hidden rounded-xl border border-line bg-white sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        {[
          { label: 'MRR', value: formatInr(billing.kpis.mrrInr) },
          { label: 'ARR', value: formatInr(arrInr) },
          { label: 'Trials', value: String(billing.kpis.trialAccounts) },
          { label: 'Client GMV (30d)', value: formatInr(billing.kpis.revenue30dInr) },
        ].map((stat) => (
          <div key={stat.label} className="px-4 py-3.5">
            <p className="text-[11.5px] text-muted">{stat.label}</p>
            <p className="mt-1 text-[22px] font-semibold tracking-tight text-ink tabular-nums">
              {stat.value}
            </p>
          </div>
        ))}
      </div>

      <div className="grid gap-3 md:grid-cols-3">
        {billing.tiers.map((tier) => (
          <div key={tier.key} className="rounded-xl border border-line bg-white p-4">
            <p className="text-[12px] font-medium text-muted">{tier.name}</p>
            <p className="mt-1 text-[20px] font-semibold tracking-tight text-ink tabular-nums">
              {formatInr(tier.mrrInr)}
              <span className="ml-1 text-[11.5px] font-normal text-muted">/mo</span>
            </p>
            <p className="mt-2 text-[11.5px] text-muted">
              {tier.activeCount} active · {tier.trialCount} trial · {tier.suspendedCount} paused
            </p>
          </div>
        ))}
      </div>

      {/* GST Invoices */}
      <AgencyInvoicesSection
        initialInvoices={invoiceRows.map((i) => ({ ...i, issuedAt: i.issuedAt.toISOString() }))}
        outlets={billing.accounts.map((a) => ({
          id: a.id,
          name: a.name,
          defaultFee: a.subscription.amountInr,
        }))}
        primaryColor={settings.primaryColor}
      />

      {/* Subscriptions Ledger */}
      <div className="w-full min-w-0 overflow-hidden rounded-xl border border-line bg-white">
        <div className="border-b border-line px-4 py-3">
          <h2 className="text-[14px] font-semibold text-ink">Subscriptions</h2>
        </div>
        <div className="w-full overflow-hidden">
          <table className="w-full table-fixed border-collapse text-left">
            <thead>
              <tr className="border-b border-line bg-paper/50 text-[11px] font-medium text-muted">
                <th className="w-[34%] px-4 py-2.5 sm:w-[26%]">Outlet</th>
                <th className="hidden w-[20%] px-2.5 py-2.5 md:table-cell">Plan</th>
                <th className="w-[18%] px-2.5 py-2.5 sm:w-[14%]">Status</th>
                <th className="w-[24%] px-2.5 py-2.5 text-right sm:w-[16%]">Fee / mo</th>
                <th className="hidden w-[14%] px-2.5 py-2.5 text-right sm:table-cell">Rev (30d)</th>
                <th className="w-[24%] px-4 py-2.5 text-right sm:w-[10%]">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line/70 text-[12.5px]">
              {billing.accounts.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-muted">
                    No sub-accounts yet.
                  </td>
                </tr>
              ) : (
                billing.accounts.map((a) => (
                  <tr key={a.id} className="h-11 bg-white hover:bg-paper/45">
                    <td className="truncate px-4 py-2 font-medium text-ink" title={a.name}>
                      {a.name}
                    </td>
                    <td className="hidden truncate px-2.5 py-2 text-muted md:table-cell">
                      {a.subscription.planName}
                    </td>
                    <td className="truncate px-2.5 py-2 capitalize text-ink">{a.accountStatus}</td>
                    <td className="truncate px-2.5 py-2 text-right font-medium text-ink tabular-nums">
                      {formatInr(a.subscription.amountInr)}
                    </td>
                    <td className="hidden truncate px-2.5 py-2 text-right text-muted tabular-nums sm:table-cell">
                      {formatInr(a.stats.revenue30dInr)}
                    </td>
                    <td className="px-4 py-2 text-right">
                      <Link
                        href={`/agency/accounts/${a.id}`}
                        className="text-[12px] font-medium text-ink underline underline-offset-4 hover:opacity-70"
                      >
                        Edit
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
