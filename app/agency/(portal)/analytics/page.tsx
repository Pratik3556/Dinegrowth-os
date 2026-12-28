import Link from 'next/link'
import { getAgencyAnalytics } from '@/lib/agency/insights'
import { formatInr } from '@/lib/format'

export const dynamic = 'force-dynamic'

export default async function AgencyAnalyticsPage() {
  const data = await getAgencyAnalytics()
  const maxOrders = Math.max(1, ...data.dailySeries.map((d) => d.orders))

  return (
    <div className="grid gap-5">
      <div>
        <h1 className="text-[20px] font-semibold tracking-tight text-ink">Analytics</h1>
        <p className="mt-0.5 text-[13px] text-muted">
          Cross-outlet order volume, onboarding funnel, and module adoption.
        </p>
      </div>

      {/* 14-day Order Volume */}
      <section className="rounded-xl border border-line bg-white p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="text-[14px] font-semibold text-ink">Orders — last 14 days</h2>
            <p className="text-[12px] text-muted">
              {data.orders14d} total orders · {formatInr(data.revenue14dInr)} settled dine-in
            </p>
          </div>
        </div>
        <div className="mt-5 flex h-36 items-end gap-1.5">
          {data.dailySeries.map((d) => {
            const pct = Math.max(d.orders > 0 ? 8 : 2, Math.round((d.orders / maxOrders) * 100))
            return (
              <div key={d.day} className="group flex flex-1 flex-col items-center gap-1.5">
                <div className="relative flex h-28 w-full items-end">
                  <div
                    title={`${d.day}: ${d.orders} orders · ${formatInr(d.revenueInr)}`}
                    className={`w-full rounded-t-sm transition-colors ${
                      d.orders > 0 ? 'bg-ink group-hover:bg-red' : 'bg-line/70'
                    }`}
                    style={{ height: `${pct}%` }}
                  />
                </div>
                <span className="hidden text-[10px] text-muted sm:block">{d.day.slice(8)}</span>
              </div>
            )
          })}
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Onboarding Funnel */}
        <section className="rounded-xl border border-line bg-white p-5">
          <h2 className="text-[14px] font-semibold text-ink">Onboarding Funnel</h2>
          <p className="mt-0.5 text-[12px] text-muted">
            How far outlets have progressed from creation to first live order.
          </p>
          <div className="mt-4 grid gap-3">
            {data.funnel.map((step) => {
              const pct = data.totalOutlets > 0 ? Math.round((step.count / data.totalOutlets) * 100) : 0
              return (
                <div key={step.label} className="grid gap-1">
                  <div className="flex items-center justify-between text-[12.5px]">
                    <span className="text-ink">{step.label}</span>
                    <span className="tabular-nums text-muted">
                      <span className="font-semibold text-ink">{step.count}</span> / {data.totalOutlets} ({pct}%)
                    </span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-paper">
                    <div className="h-full rounded-full bg-ink" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              )
            })}
          </div>
        </section>

        {/* Feature Adoption */}
        <section className="rounded-xl border border-line bg-white p-5">
          <h2 className="text-[14px] font-semibold text-ink">Module Adoption</h2>
          <p className="mt-0.5 text-[12px] text-muted">
            Active modules enabled across all {data.totalOutlets} outlets.
          </p>
          <div className="mt-4 grid gap-3">
            {data.adoption.map((item) => (
              <div key={item.label} className="grid gap-1">
                <div className="flex items-center justify-between text-[12.5px]">
                  <span className="text-ink">{item.label}</span>
                  <span className="tabular-nums text-muted">
                    <span className="font-semibold text-ink">{item.pct}%</span> ({item.count})
                  </span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-paper">
                  <div className="h-full rounded-full bg-red/85" style={{ width: `${item.pct}%` }} />
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Top Outlets */}
      <section className="overflow-hidden rounded-xl border border-line bg-white">
        <div className="border-b border-line px-5 py-3.5">
          <h2 className="text-[14px] font-semibold text-ink">Top Outlets (30 days)</h2>
        </div>
        <div className="no-scrollbar overflow-x-auto">
          <table className="w-full min-w-[540px] border-collapse text-left">
            <thead>
              <tr className="border-b border-line bg-paper/50 text-[11px] font-medium text-muted">
                <th className="px-5 py-2.5">Outlet</th>
                <th className="px-3 py-2.5">City</th>
                <th className="px-3 py-2.5 text-right">Orders</th>
                <th className="px-3 py-2.5 text-right">Revenue</th>
                <th className="px-5 py-2.5 text-right">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line/70 text-[13px]">
              {data.topOutlets.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-8 text-center text-muted">
                    No outlets yet.
                  </td>
                </tr>
              ) : (
                data.topOutlets.map((o) => (
                  <tr key={o.id} className="h-11 hover:bg-paper/45">
                    <td className="px-5 py-2 font-medium text-ink">{o.name}</td>
                    <td className="px-3 py-2 text-muted">{o.city}</td>
                    <td className="px-3 py-2 text-right tabular-nums text-ink">{o.orders30d}</td>
                    <td className="px-3 py-2 text-right font-medium tabular-nums text-ink">
                      {formatInr(o.revenue30dInr)}
                    </td>
                    <td className="px-5 py-2 text-right">
                      <Link
                        href={`/agency/accounts/${o.id}`}
                        className="text-[12px] font-medium text-ink underline underline-offset-4 hover:opacity-70"
                      >
                        Manage
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
