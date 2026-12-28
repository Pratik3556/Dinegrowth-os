import Link from 'next/link'
import { getAgencyBillingOverview } from '@/lib/agency/service'
import { formatInr } from '@/lib/format'

export const dynamic = 'force-dynamic'

export default async function AgencyBillingPage() {
  const billing = await getAgencyBillingOverview()
  const arrInr = billing.kpis.mrrInr * 12

  return (
    <div className="grid gap-5">
      <div>
        <h1 className="text-[20px] font-semibold tracking-tight text-ink">Billing</h1>
        <p className="mt-0.5 text-[13px] text-muted">
          Monthly recurring revenue across active sub-accounts.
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

      <div className="overflow-hidden rounded-xl border border-line bg-white">
        <div className="no-scrollbar overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-left">
            <thead>
              <tr className="border-b border-line bg-paper/50 text-[11px] font-medium text-muted">
                <th className="px-4 py-2.5">Outlet</th>
                <th className="px-3 py-2.5">Plan</th>
                <th className="px-3 py-2.5">Status</th>
                <th className="px-3 py-2.5 text-right">Fee / mo</th>
                <th className="px-3 py-2.5 text-right">Revenue (30d)</th>
                <th className="px-4 py-2.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line/70 text-[13px]">
              {billing.accounts.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-muted">
                    No sub-accounts yet.
                  </td>
                </tr>
              ) : (
                billing.accounts.map((a) => (
                  <tr key={a.id} className="h-11 bg-white hover:bg-paper/45">
                    <td className="px-4 py-2 font-medium text-ink">{a.name}</td>
                    <td className="px-3 py-2 text-muted">{a.subscription.planName}</td>
                    <td className="px-3 py-2 capitalize text-ink">{a.accountStatus}</td>
                    <td className="px-3 py-2 text-right font-medium text-ink tabular-nums">
                      {formatInr(a.subscription.amountInr)}
                    </td>
                    <td className="px-3 py-2 text-right text-muted tabular-nums">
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
