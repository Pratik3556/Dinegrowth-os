'use client'

import { useState } from 'react'
import Link from 'next/link'
import { AlertCircle, ArrowUpRight, TrendingDown, TrendingUp } from 'lucide-react'
import type { AnalyticsRange, RichAgencyAnalytics } from '@/lib/agency/analytics'
import { formatInr } from '@/lib/format'
import { cn } from '@/lib/utils'

function DeltaBadge({ pct }: { pct: number | null }) {
  if (pct === null) return <span className="text-[11px] text-muted">—</span>
  const positive = pct >= 0
  return (
    <span
      className={cn(
        'inline-flex items-center gap-0.5 text-[11px] font-medium tabular-nums',
        positive ? 'text-[#1f6a32]' : 'text-red',
      )}
    >
      {positive ? <TrendingUp className="size-3" /> : <TrendingDown className="size-3" />}
      {positive ? '+' : ''}
      {pct}%
    </span>
  )
}

function buildSmoothPath(points: Array<{ x: number; y: number }>): string {
  if (points.length === 0) return ''
  if (points.length === 1) return `M ${points[0]!.x} ${points[0]!.y}`
  let d = `M ${points[0]!.x} ${points[0]!.y}`
  for (let i = 0; i < points.length - 1; i += 1) {
    const p0 = points[i]!
    const p1 = points[i + 1]!
    const cx = (p0.x + p1.x) / 2
    d += ` C ${cx} ${p0.y}, ${cx} ${p1.y}, ${p1.x} ${p1.y}`
  }
  return d
}

function TrendAreaChart({
  series,
  metric,
  accentColor,
}: {
  series: RichAgencyAnalytics['dailySeries']
  metric: 'revenueInr' | 'orders'
  accentColor: string
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null)
  const w = 640
  const h = 190
  const padL = 46
  const padR = 12
  const padT = 14
  const padB = 26
  const innerW = w - padL - padR
  const innerH = h - padT - padB

  const values = series.map((d) => d[metric])
  const maxVal = Math.max(metric === 'orders' ? 4 : 500, ...values)

  const points = series.map((d, i) => {
    const x = padL + (series.length > 1 ? (i / (series.length - 1)) * innerW : innerW / 2)
    const y = padT + innerH - (d[metric] / maxVal) * innerH
    return { x, y, item: d }
  })

  const linePath = buildSmoothPath(points)
  const areaPath =
    points.length > 0
      ? `${linePath} L ${points[points.length - 1]!.x} ${padT + innerH} L ${points[0]!.x} ${padT + innerH} Z`
      : ''

  const gridSteps = [0, 0.5, 1]
  const active = hoverIdx !== null ? points[hoverIdx] : null
  const labelInterval = series.length <= 7 ? 1 : series.length <= 30 ? 5 : 15

  return (
    <div className="relative w-full">
      <svg
        viewBox={`0 0 ${w} ${h}`}
        className="h-[210px] w-full overflow-visible"
        onMouseLeave={() => setHoverIdx(null)}
      >
        <defs>
          <linearGradient id="agTrendGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={accentColor} stopOpacity="0.22" />
            <stop offset="100%" stopColor={accentColor} stopOpacity="0.01" />
          </linearGradient>
        </defs>

        {gridSteps.map((step) => {
          const y = padT + innerH - step * innerH
          const tickVal = Math.round(maxVal * step)
          return (
            <g key={step}>
              <line
                x1={padL}
                x2={w - padR}
                y1={y}
                y2={y}
                stroke="#e6dfd7"
                strokeDasharray={step === 0 ? undefined : '3 3'}
                strokeWidth="1"
              />
              <text
                x={padL - 8}
                y={y + 3.5}
                textAnchor="end"
                className="fill-[#6f605b] text-[10px]"
              >
                {metric === 'revenueInr'
                  ? tickVal >= 1000
                    ? `₹${(tickVal / 1000).toFixed(tickVal % 1000 === 0 ? 0 : 1)}k`
                    : `₹${tickVal}`
                  : tickVal}
              </text>
            </g>
          )
        })}

        {areaPath ? <path d={areaPath} fill="url(#agTrendGrad)" /> : null}
        {linePath ? (
          <path d={linePath} fill="none" stroke={accentColor} strokeWidth="2.2" strokeLinecap="round" />
        ) : null}

        {series.map((d, i) => {
          if (i % labelInterval !== 0 && i !== series.length - 1) return null
          const x = points[i]!.x
          return (
            <text
              key={d.day}
              x={x}
              y={h - 6}
              textAnchor="middle"
              className="fill-[#6f605b] text-[10px]"
            >
              {d.day.slice(5)}
            </text>
          )
        })}

        {active ? (
          <g>
            <line
              x1={active.x}
              x2={active.x}
              y1={padT}
              y2={padT + innerH}
              stroke="#241514"
              strokeOpacity="0.2"
              strokeDasharray="2 2"
            />
            <circle
              cx={active.x}
              cy={active.y}
              r="4.5"
              fill={accentColor}
              stroke="#ffffff"
              strokeWidth="2"
            />
          </g>
        ) : null}

        {/* Invisible hover hit zones */}
        {points.map((pt, i) => {
          const colW = innerW / Math.max(1, points.length - 1)
          return (
            <rect
              key={pt.item.day}
              x={Math.max(padL, pt.x - colW / 2)}
              y={padT}
              width={colW}
              height={innerH}
              fill="transparent"
              onMouseEnter={() => setHoverIdx(i)}
            />
          )
        })}
      </svg>

      {active ? (
        <div
          className="pointer-events-none absolute top-2 z-10 rounded-lg border border-line bg-white px-2.5 py-1.5 shadow-md"
          style={{
            left: `clamp(8px, calc(${(active.x / w) * 100}% - 58px), calc(100% - 130px))`,
          }}
        >
          <p className="text-[10.5px] font-medium text-muted">{active.item.day}</p>
          <p className="text-[12.5px] font-semibold text-ink tabular-nums">
            {metric === 'revenueInr'
              ? formatInr(active.item.revenueInr)
              : `${active.item.orders} orders`}
          </p>
          <p className="text-[10.5px] text-muted tabular-nums">
            {metric === 'revenueInr'
              ? `${active.item.orders} orders`
              : `${formatInr(active.item.revenueInr)} GMV`}
          </p>
        </div>
      ) : null}
    </div>
  )
}

function DonutChart({
  segments,
  centerValue,
  centerLabel,
}: {
  segments: Array<{ key: string; label: string; value: number; color: string; sub?: string }>
  centerValue: string
  centerLabel: string
}) {
  const [hovered, setHovered] = useState<string | null>(null)
  const total = segments.reduce((s, seg) => s + seg.value, 0)
  const r = 52
  const c = 2 * Math.PI * r
  let offset = 0

  const activeSeg = segments.find((s) => s.key === hovered)

  return (
    <div className="flex w-full min-w-0 flex-col items-center gap-4">
      <div className="relative size-32 shrink-0">
        <svg viewBox="0 0 140 140" className="size-full -rotate-90">
          <circle cx="70" cy="70" r={r} fill="none" stroke="#f0ebe4" strokeWidth="18" />
          {total > 0
            ? segments.map((seg) => {
                if (seg.value <= 0) return null
                const len = (seg.value / total) * c
                const dashOffset = -offset
                offset += len
                const isHov = hovered === seg.key
                return (
                  <circle
                    key={seg.key}
                    cx="70"
                    cy="70"
                    r={r}
                    fill="none"
                    stroke={seg.color}
                    strokeWidth={isHov ? 21 : 18}
                    strokeDasharray={`${len} ${c - len}`}
                    strokeDashoffset={dashOffset}
                    className="cursor-pointer transition-all duration-150"
                    onMouseEnter={() => setHovered(seg.key)}
                    onMouseLeave={() => setHovered(null)}
                  />
                )
              })
            : null}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-3 text-center">
          <span className="truncate text-[17px] font-semibold leading-none text-ink tabular-nums">
            {activeSeg ? (activeSeg.sub ?? activeSeg.value) : centerValue}
          </span>
          <span className="mt-1 truncate text-[10px] text-muted">
            {activeSeg ? activeSeg.label : centerLabel}
          </span>
        </div>
      </div>

      <div className="grid w-full min-w-0 gap-1">
        {segments.map((seg) => {
          const pct = total > 0 ? Math.round((seg.value / total) * 100) : 0
          return (
            <button
              key={seg.key}
              type="button"
              onMouseEnter={() => setHovered(seg.key)}
              onMouseLeave={() => setHovered(null)}
              className={cn(
                'flex w-full min-w-0 items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-[12px] transition-colors',
                hovered === seg.key ? 'bg-paper' : 'hover:bg-paper/60',
              )}
            >
              <span className="flex min-w-0 flex-1 items-center gap-2">
                <span
                  className="size-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: seg.color }}
                />
                <span className="truncate font-medium text-ink" title={seg.label}>
                  {seg.label}
                </span>
              </span>
              <span className="shrink-0 whitespace-nowrap tabular-nums text-[11.5px] text-muted">
                <span className="font-semibold text-ink">{seg.sub ?? seg.value}</span>{' '}
                <span>({pct}%)</span>
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

function SegmentedRatioBar({
  title,
  items,
}: {
  title: string
  items: Array<{ label: string; value: number; color: string }>
}) {
  const total = items.reduce((s, i) => s + i.value, 0)
  return (
    <div className="grid gap-2">
      <div className="flex items-center justify-between text-[12.5px]">
        <span className="font-medium text-ink">{title}</span>
        <span className="text-[11.5px] tabular-nums text-muted">{total} total</span>
      </div>
      <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-paper">
        {total > 0
          ? items.map((item) => {
              if (item.value <= 0) return null
              const pct = (item.value / total) * 100
              return (
                <div
                  key={item.label}
                  title={`${item.label}: ${item.value} (${Math.round(pct)}%)`}
                  style={{ width: `${pct}%`, backgroundColor: item.color }}
                  className="h-full first:rounded-l-full last:rounded-r-full"
                />
              )
            })
          : null}
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted">
        {items.map((item) => (
          <span key={item.label} className="inline-flex items-center gap-1.5">
            <span className="size-2 rounded-full" style={{ backgroundColor: item.color }} />
            <span>{item.label}</span>
            <span className="font-medium text-ink tabular-nums">{item.value}</span>
          </span>
        ))}
      </div>
    </div>
  )
}

export function AgencyAnalyticsDashboard({
  initialData,
  primaryColor,
}: {
  initialData: RichAgencyAnalytics
  primaryColor: string
}) {
  const [data, setData] = useState(initialData)
  const [range, setRange] = useState<AnalyticsRange>(initialData.range)
  const [trendMetric, setTrendMetric] = useState<'revenueInr' | 'orders'>('revenueInr')
  const [donutMode, setDonutMode] = useState<'status' | 'plan'>('status')
  const [loading, setLoading] = useState(false)

  async function switchRange(next: AnalyticsRange) {
    if (next === range) return
    setRange(next)
    setLoading(true)
    try {
      const res = await fetch(`/api/agency/analytics?range=${next}`, { cache: 'no-store' })
      const json = (await res.json()) as { ok?: boolean; data?: RichAgencyAnalytics }
      if (res.ok && json.ok && json.data) setData(json.data)
    } finally {
      setLoading(false)
    }
  }

  const maxOutletRev = Math.max(1, ...data.topOutlets.map((o) => o.revenueInr))

  const statusSegments = [
    { key: 'active', label: 'Active', value: data.statusBreakdown.active, color: '#2a7a3b' },
    { key: 'trial', label: 'Trial', value: data.statusBreakdown.trial, color: '#d97706' },
    { key: 'suspended', label: 'Paused', value: data.statusBreakdown.suspended, color: '#b91c1c' },
  ]

  const planColors = ['#241514', primaryColor, '#4c72a8']
  const planSegments = data.planBreakdown.map((p, idx) => ({
    key: p.key,
    label: p.name,
    value: p.mrrInr > 0 ? p.mrrInr : p.count,
    sub: p.mrrInr > 0 ? formatInr(p.mrrInr) : `${p.count}`,
    color: planColors[idx % planColors.length]!,
  }))

  return (
    <div className={cn('grid w-full min-w-0 gap-4 transition-opacity', loading && 'opacity-70')}>
      {/* Header + Time Range */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-[19px] font-semibold tracking-tight text-ink">Analytics</h1>
          <p className="text-[12.5px] text-muted">
            Revenue momentum, outlet health, and guest retention across your portfolio.
          </p>
        </div>
        <div className="flex items-center gap-0.5 rounded-lg border border-line bg-white p-0.5">
          {(['7d', '30d', '90d'] as AnalyticsRange[]).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => switchRange(r)}
              className={cn(
                'rounded-md px-3 py-1 text-[12px] font-medium transition-colors',
                range === r ? 'bg-ink text-white' : 'text-muted hover:text-ink',
              )}
            >
              {r}
            </button>
          ))}
        </div>
      </div>

      {/* Focused KPI Strip */}
      <div className="grid grid-cols-2 divide-y divide-line overflow-hidden rounded-xl border border-line bg-white sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        <div className="px-4 py-3">
          <p className="text-[11px] text-muted">Agency MRR</p>
          <p className="mt-1 text-[21px] font-semibold tracking-tight text-ink tabular-nums">
            {formatInr(data.kpis.mrrInr)}
          </p>
          <p className="mt-0.5 text-[11px] text-muted">
            {data.statusBreakdown.active} paying · {data.statusBreakdown.trial} trial
          </p>
        </div>
        <div className="px-4 py-3">
          <div className="flex items-center justify-between gap-1">
            <p className="text-[11px] text-muted">Client GMV ({range})</p>
            <DeltaBadge pct={data.kpis.gmvDeltaPct} />
          </div>
          <p className="mt-1 text-[21px] font-semibold tracking-tight text-ink tabular-nums">
            {formatInr(data.kpis.gmvInr)}
          </p>
          <p className="mt-0.5 text-[11px] text-muted">
            Avg order {formatInr(data.kpis.avgOrderValueInr)}
          </p>
        </div>
        <div className="px-4 py-3">
          <div className="flex items-center justify-between gap-1">
            <p className="text-[11px] text-muted">Orders ({range})</p>
            <DeltaBadge pct={data.kpis.ordersDeltaPct} />
          </div>
          <p className="mt-1 text-[21px] font-semibold tracking-tight text-ink tabular-nums">
            {data.kpis.ordersCount}
          </p>
          <p className="mt-0.5 text-[11px] text-muted">vs previous {range}</p>
        </div>
        <div className="px-4 py-3">
          <p className="text-[11px] text-muted">Active Outlets</p>
          <p className="mt-1 text-[21px] font-semibold tracking-tight text-ink tabular-nums">
            {data.kpis.activeOutletsCount}
            <span className="text-[13px] font-normal text-muted"> / {data.kpis.totalOutletsCount}</span>
          </p>
          <p className="mt-0.5 text-[11px] text-muted">Repeat diners: {data.guestRetention.repeatPct}%</p>
        </div>
      </div>

      {/* Main Row: Smooth Area Trend Chart + Donut Breakdown */}
      <div className="grid min-w-0 gap-4 xl:grid-cols-3">
        <section className="min-w-0 rounded-xl border border-line bg-white p-4 xl:col-span-2">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-[13.5px] font-semibold text-ink">
                {trendMetric === 'revenueInr' ? 'Settled GMV Trend' : 'Order Volume Trend'}
              </h2>
              <p className="text-[11.5px] text-muted">Hover any day to inspect revenue and orders.</p>
            </div>
            <div className="flex items-center gap-0.5 rounded-md border border-line bg-paper/60 p-0.5">
              <button
                type="button"
                onClick={() => setTrendMetric('revenueInr')}
                className={cn(
                  'rounded px-2 py-0.5 text-[11px] font-medium',
                  trendMetric === 'revenueInr' ? 'bg-white text-ink shadow-xs' : 'text-muted hover:text-ink',
                )}
              >
                GMV (₹)
              </button>
              <button
                type="button"
                onClick={() => setTrendMetric('orders')}
                className={cn(
                  'rounded px-2 py-0.5 text-[11px] font-medium',
                  trendMetric === 'orders' ? 'bg-white text-ink shadow-xs' : 'text-muted hover:text-ink',
                )}
              >
                Orders
              </button>
            </div>
          </div>
          <TrendAreaChart
            series={data.dailySeries}
            metric={trendMetric}
            accentColor={primaryColor}
          />
        </section>

        <section className="flex min-w-0 flex-col justify-between rounded-xl border border-line bg-white p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="text-[13.5px] font-semibold text-ink">
              {donutMode === 'status' ? 'Account Health' : 'MRR by Plan'}
            </h2>
            <div className="flex items-center gap-0.5 rounded-md border border-line bg-paper/60 p-0.5">
              <button
                type="button"
                onClick={() => setDonutMode('status')}
                className={cn(
                  'rounded px-2 py-0.5 text-[11px] font-medium',
                  donutMode === 'status' ? 'bg-white text-ink shadow-xs' : 'text-muted',
                )}
              >
                Status
              </button>
              <button
                type="button"
                onClick={() => setDonutMode('plan')}
                className={cn(
                  'rounded px-2 py-0.5 text-[11px] font-medium',
                  donutMode === 'plan' ? 'bg-white text-ink shadow-xs' : 'text-muted',
                )}
              >
                Plans
              </button>
            </div>
          </div>
          <DonutChart
            segments={donutMode === 'status' ? statusSegments : planSegments}
            centerValue={
              donutMode === 'status'
                ? String(data.kpis.totalOutletsCount)
                : formatInr(data.kpis.mrrInr)
            }
            centerLabel={donutMode === 'status' ? 'outlets' : 'total MRR'}
          />
        </section>
      </div>

      {/* Bottom Row: Top Outlets Bar Chart + Operational Health Ratios + Quiet Outlets */}
      <div className="grid min-w-0 gap-4 xl:grid-cols-3">
        {/* Ranked Horizontal Bar Chart */}
        <section className="min-w-0 rounded-xl border border-line bg-white p-4">
          <h2 className="text-[13.5px] font-semibold text-ink">Top Outlets ({range})</h2>
          <p className="text-[11.5px] text-muted">Ranked by settled dine-in revenue.</p>
          <div className="mt-4 grid gap-3">
            {data.topOutlets.length === 0 ? (
              <p className="py-6 text-center text-[12px] text-muted">No outlet activity yet.</p>
            ) : (
              data.topOutlets.map((o) => {
                const pct = o.revenueInr > 0 ? Math.max(4, Math.round((o.revenueInr / maxOutletRev) * 100)) : 2
                return (
                  <Link
                    key={o.id}
                    href={`/agency/accounts/${o.id}`}
                    className="group grid gap-1"
                  >
                    <div className="flex min-w-0 items-center justify-between gap-2 text-[12px]">
                      <span className="min-w-0 flex-1 truncate font-medium text-ink group-hover:underline">
                        {o.name}
                      </span>
                      <span className="shrink-0 tabular-nums text-muted">
                        <span className="font-semibold text-ink">{formatInr(o.revenueInr)}</span> · {o.orders} ord
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-paper">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${pct}%`,
                          backgroundColor: o.revenueInr > 0 ? primaryColor : '#ddd5cb',
                        }}
                      />
                    </div>
                  </Link>
                )
              })
            )}
          </div>
        </section>

        {/* Segmented Operational Ratios */}
        <section className="grid min-w-0 content-start gap-5 rounded-xl border border-line bg-white p-4">
          <div>
            <h2 className="text-[13.5px] font-semibold text-ink">Operational Mix</h2>
            <p className="text-[11.5px] text-muted">Channels, retention, and booking outcomes.</p>
          </div>
          <SegmentedRatioBar
            title="Order Channel"
            items={[
              { label: 'QR Dine-in', value: data.sourceCounts.qr, color: primaryColor },
              { label: 'Staff / Manual', value: data.sourceCounts.staff, color: '#241514' },
              { label: 'Other', value: data.sourceCounts.other, color: '#a89b91' },
            ]}
          />
          <SegmentedRatioBar
            title="Guest Retention"
            items={[
              { label: 'Repeat (2+ visits)', value: data.guestRetention.repeat, color: '#2a7a3b' },
              { label: 'First-time', value: data.guestRetention.oneTime, color: '#cbbfb2' },
            ]}
          />
          <SegmentedRatioBar
            title={`Bookings (${range})`}
            items={[
              { label: 'Completed', value: data.bookingCounts.completed, color: '#2a7a3b' },
              { label: 'Confirmed', value: data.bookingCounts.confirmed, color: '#1b3b6f' },
              { label: 'Seated', value: data.bookingCounts.seated, color: '#9c5a18' },
              { label: 'No-show', value: data.bookingCounts.no_show, color: '#b91c1c' },
              { label: 'Cancelled', value: data.bookingCounts.cancelled, color: '#a89b91' },
            ]}
          />
        </section>

        {/* At-Risk / Quiet Outlets */}
        <section className="min-w-0 rounded-xl border border-line bg-white p-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-[13.5px] font-semibold text-ink">Quiet Outlets (14d)</h2>
              <p className="text-[11.5px] text-muted">Active or trial outlets with 0 orders.</p>
            </div>
            <AlertCircle className="size-4 text-amber-600" aria-hidden="true" />
          </div>
          <div className="mt-3 divide-y divide-line/70">
            {data.quietOutlets.length === 0 ? (
              <p className="py-6 text-center text-[12px] text-[#1f6a32]">
                Every active outlet has recent orders.
              </p>
            ) : (
              data.quietOutlets.map((q) => (
                <Link
                  key={q.id}
                  href={`/agency/accounts/${q.id}`}
                  className="flex min-w-0 items-center justify-between gap-2 overflow-hidden py-2 text-[12.5px] transition-colors hover:text-red"
                >
                  <div className="min-w-0 flex-1 overflow-hidden">
                    <p className="truncate font-medium text-ink">{q.name}</p>
                    <p className="text-[11px] text-muted">
                      {q.city} · {q.accountStatus} · {q.daysSinceCreated}d old
                    </p>
                  </div>
                  <ArrowUpRight className="size-3.5 shrink-0 text-muted" aria-hidden="true" />
                </Link>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  )
}
