import Link from 'next/link'
import { ArrowUpRight, IndianRupee, Layers, TrendingUp, Users } from 'lucide-react'
import { PageHeader } from '@/components/ui/brand'
import { getAgencyBillingOverview } from '@/lib/agency/service'
import { formatInr } from '@/lib/format'

export const dynamic = 'force-dynamic'

export default async function AgencyBillingPage() {
  const billing = await getAgencyBillingOverview()
  const arrInr = billing.kpis.mrrInr * 12

  return (
    <div className="grid gap-6">
      <PageHeader
        eyebrow="Agency revenue"
        title="Billing & MRR"
        description="Monthly recurring revenue rolled up across all active restaurant sub-accounts by plan tier."
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="dg-card p-5">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-semibold uppercase tracking-[0.09em] text-muted">
              Active MRR
            </p>
            <IndianRupee className="size-4 text-muted" aria-hidden="true" />
          </div>
          <p className="mt-2 font-display text-[30px] leading-none text-ink tabular-nums">
            {formatInr(billing.kpis.mrrInr)}
          </p>
          <p className="mt-2 text-[12px] text-muted">
            {billing.kpis.activeAccounts} active paying outlets
          </p>
        </div>
        <div className="dg-card p-5">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-semibold uppercase tracking-[0.09em] text-muted">
              Annual Run Rate
            </p>
            <TrendingUp className="size-4 text-muted" aria-hidden="true" />
          </div>
          <p className="mt-2 font-display text-[30px] leading-none text-ink tabular-nums">
            {formatInr(arrInr)}
          </p>
          <p className="mt-2 text-[12px] text-muted">Projected ARR from active MRR</p>
        </div>
        <div className="dg-card p-5">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-semibold uppercase tracking-[0.09em] text-muted">
              Trials in Pipeline
            </p>
            <Layers className="size-4 text-muted" aria-hidden="true" />
          </div>
          <p className="mt-2 font-display text-[30px] leading-none text-ink tabular-nums">
            {billing.kpis.trialAccounts}
          </p>
          <p className="mt-2 text-[12px] text-muted">
            {billing.kpis.suspendedAccounts} paused / suspended
          </p>
        </div>
        <div className="dg-card p-5">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-semibold uppercase tracking-[0.09em] text-muted">
              Client GMV (30d)
            </p>
            <Users className="size-4 text-muted" aria-hidden="true" />
          </div>
          <p className="mt-2 font-display text-[30px] leading-none text-ink tabular-nums">
            {formatInr(billing.kpis.revenue30dInr)}
          </p>
          <p className="mt-2 text-[12px] text-muted">
            {billing.kpis.orders30d} dine-in orders processed
          </p>
        </div>
      </div>

      {/* Tier Breakdown */}
      <div className="grid gap-4 md:grid-cols-3">
        {billing.tiers.map((tier) => (
          <div key={tier.key} className="dg-card p-5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.09em] text-muted">
              {tier.name}
            </p>
            <p className="mt-2 font-display text-[28px] leading-none text-ink tabular-nums">
              {formatInr(tier.mrrInr)}
              <span className="ml-1.5 font-sans text-[12px] font-normal text-muted">/mo MRR</span>
            </p>
            <p className="mt-1.5 text-[12px] text-muted">
              List price {formatInr(tier.listPriceInr)}/mo
            </p>
            <div className="mt-4 flex flex-wrap gap-2 text-[11.5px]">
              <span className="rounded-full bg-[#e8f5eb] px-2.5 py-0.5 font-semibold text-[#1f6a32]">
                {tier.activeCount} active
              </span>
              <span className="rounded-full bg-amber-50 px-2.5 py-0.5 font-semibold text-amber-800">
                {tier.trialCount} trial
              </span>
              <span className="rounded-full bg-stone px-2.5 py-0.5 font-semibold text-muted">
                {tier.suspendedCount} paused
              </span>
            </div>
          </div>
        ))}
      </div>

      {/* Accounts Subscription Ledger */}
      <div className="dg-card overflow-hidden">
        <div className="border-b border-line px-5 py-4">
          <h2 className="font-display text-[22px] text-ink">Sub-Account Subscriptions</h2>
        </div>
        <div className="no-scrollbar overflow-x-auto">
          <table className="w-full min-w-[680px] border-collapse text-left">
            <thead>
              <tr className="border-b border-line bg-paper/70 text-[10.5px] font-semibold uppercase tracking-[0.09em] text-muted">
                <th className="px-5 py-2.5">Outlet</th>
                <th className="px-3 py-2.5">Plan</th>
                <th className="px-3 py-2.5">Status</th>
                <th className="px-3 py-2.5 text-right">Monthly Fee</th>
                <th className="px-3 py-2.5 text-right">Outlet Revenue (30d)</th>
                <th className="px-5 py-2.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line/80 text-[13px]">
              {billing.accounts.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-muted">
                    No client sub-accounts yet.
                  </td>
                </tr>
              ) : (
                billing.accounts.map((a) => (
                  <tr key={a.id} className="h-11 bg-white">
                    <td className="px-5 py-2 font-semibold text-ink">{a.name}</td>
                    <td className="px-3 py-2 text-muted">{a.subscription.planName}</td>
                    <td className="px-3 py-2 capitalize text-ink">{a.accountStatus}</td>
                    <td className="px-3 py-2 text-right font-semibold text-ink tabular-nums">
                      {formatInr(a.subscription.amountInr)}
                    </td>
                    <td className="px-3 py-2 text-right text-muted tabular-nums">
                      {formatInr(a.stats.revenue30dInr)}
                    </td>
                    <td className="px-5 py-2 text-right">
                      <Link
                        href={`/agency/accounts/${a.id}`}
                        className="inline-flex items-center gap-1 rounded-full border border-line px-2.5 py-1 text-[11px] font-semibold text-ink hover:border-ink/40"
                      >
                        Edit
                        <ArrowUpRight className="size-3" aria-hidden="true" />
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
