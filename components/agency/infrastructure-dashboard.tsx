'use client'

import { useEffect, useState } from 'react'
import {
  Activity,
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Cloud,
  Database,
  FileText,
  Mail,
  RefreshCw,
  Server,
  Settings2,
  ShieldCheck,
  Table2,
  Wifi,
  XCircle,
} from 'lucide-react'
import { Modal } from '@/components/ui/modal'
import type {
  DailyRollup,
  DataSourceKind,
  HealthLevel,
  InfraAlertItem,
  InfraConfig,
  InfraDashboardPayload,
  ServiceKey,
  ServiceReport,
} from '@/lib/agency/infrastructure/types'
import { formatDateTimeIST, formatInr } from '@/lib/format'
import { cn } from '@/lib/utils'

const SERVICE_ICONS: Record<ServiceKey, React.ComponentType<{ className?: string }>> = {
  cloudflare_workers: Server,
  neon_postgres: Database,
  neon_realtime: Wifi,
  cloudflare_r2: Cloud,
  brevo: Mail,
  google_sheets: Table2,
  scheduled_jobs: Clock,
  cloudflare_zero_trust: ShieldCheck,
}

const SOURCE_LABELS: Record<DataSourceKind, string> = {
  live_check: 'Live',
  provider_api_delayed: 'Provider API',
  internal_log: 'Logged',
  estimated: 'Estimated',
  unavailable: 'Unavailable',
}

function statusPillClasses(level: HealthLevel): string {
  switch (level) {
    case 'healthy':
      return 'border-[#b9dfc1] bg-[#edf7ef] text-[#1f6a32]'
    case 'warning':
      return 'border-amber-200 bg-amber-50 text-amber-800'
    case 'critical':
      return 'border-red/25 bg-red/[0.08] text-red'
    case 'unconfigured':
      return 'border-line bg-paper text-muted'
    default:
      return 'border-line bg-paper text-muted'
  }
}

function statusLabel(level: HealthLevel): string {
  switch (level) {
    case 'healthy':
      return 'Healthy'
    case 'warning':
      return 'Warning'
    case 'critical':
      return 'Critical'
    case 'unconfigured':
      return 'Not configured'
    default:
      return 'Pending'
  }
}

function barColor(level: HealthLevel): string {
  if (level === 'critical') return '#b91c1c'
  if (level === 'warning') return '#d97706'
  if (level === 'healthy') return '#2a7a3b'
  return '#cbbfb2'
}

function formatUsdLocal(val: number | null): string {
  if (val === null || !Number.isFinite(val)) return 'Unavailable'
  return `$${val.toFixed(val > 0 && val < 0.01 ? 4 : 2)}`
}

function RollupChart({
  rollups,
  metric,
  accentColor,
}: {
  rollups: DailyRollup[]
  metric: 'workersRequests' | 'neonStorageBytes' | 'emailsSent' | 'estimatedCostInr'
  accentColor: string
}) {
  const points = rollups
    .map((r) => {
      const raw = r[metric]
      const value =
        raw === null || raw === undefined
          ? null
          : metric === 'neonStorageBytes'
            ? Math.round((raw / (1024 * 1024)) * 100) / 100
            : raw
      return { day: r.day, value }
    })
    .filter((p): p is { day: string; value: number } => p.value !== null)

  if (points.length === 0) {
    return (
      <div className="flex h-[170px] items-center justify-center rounded-lg border border-dashed border-line text-[12px] text-muted">
        No measured history yet for this metric. Run refreshes over multiple days to build trends.
      </div>
    )
  }

  const maxVal = Math.max(1, ...points.map((p) => p.value))
  const w = 640
  const h = 170
  const padL = 44
  const padR = 14
  const padT = 12
  const padB = 24
  const innerW = w - padL - padR
  const innerH = h - padT - padB

  const unitLabel =
    metric === 'neonStorageBytes' ? ' MB' : metric === 'estimatedCostInr' ? ' ₹' : ''

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-[180px] w-full overflow-visible">
      {[0, 0.5, 1].map((step) => {
        const y = padT + innerH - step * innerH
        const tick = Math.round(maxVal * step * 10) / 10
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
            <text x={padL - 6} y={y + 3.5} textAnchor="end" className="fill-[#6f605b] text-[10px]">
              {tick}
              {unitLabel}
            </text>
          </g>
        )
      })}

      {points.length === 1 ? (
        <rect
          x={padL + innerW / 2 - 14}
          y={padT + innerH - Math.max(4, (points[0]!.value / maxVal) * innerH)}
          width={28}
          height={Math.max(4, (points[0]!.value / maxVal) * innerH)}
          rx={4}
          fill={accentColor}
        />
      ) : (
        points.map((p, idx) => {
          const barW = Math.max(4, Math.min(28, innerW / points.length - 4))
          const x = padL + (idx / points.length) * innerW + 2
          const bh = Math.max(3, (p.value / maxVal) * innerH)
          return (
            <rect
              key={p.day}
              x={x}
              y={padT + innerH - bh}
              width={barW}
              height={bh}
              rx={3}
              fill={accentColor}
              fillOpacity={0.85}
            >
              <title>
                {p.day}: {p.value}
                {unitLabel}
              </title>
            </rect>
          )
        })
      )}

      {points.map((p, idx) => {
        const stride = Math.max(1, Math.ceil(points.length / 6))
        if (idx % stride !== 0 && idx !== points.length - 1) return null
        const x =
          points.length === 1
            ? padL + innerW / 2
            : padL + (idx / points.length) * innerW + 10
        return (
          <text
            key={p.day}
            x={x}
            y={h - 6}
            textAnchor="middle"
            className="fill-[#6f605b] text-[10px]"
          >
            {p.day.slice(5)}
          </text>
        )
      })}
    </svg>
  )
}

export function InfrastructureDashboard({
  initialData,
  primaryColor,
}: {
  initialData: InfraDashboardPayload
  primaryColor: string
}) {
  const [data, setData] = useState(initialData)
  const [refreshing, setRefreshing] = useState(false)
  const [cooldown, setCooldown] = useState(initialData.cooldownRemainingSeconds)
  const [expanded, setExpanded] = useState<Record<string, boolean>>({})
  const [chartMetric, setChartMetric] = useState<
    'workersRequests' | 'neonStorageBytes' | 'emailsSent' | 'estimatedCostInr'
  >('neonStorageBytes')
  const [notice, setNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null)
  const [configOpen, setConfigOpen] = useState(false)
  const [draftConfig, setDraftConfig] = useState<InfraConfig>(initialData.config)
  const [alertEmailsText, setAlertEmailsText] = useState(initialData.config.alertRecipients.join(', '))
  const [savingConfig, setSavingConfig] = useState(false)
  const [sendingReport, setSendingReport] = useState(false)

  useEffect(() => {
    if (cooldown <= 0) return
    const t = setInterval(() => setCooldown((c) => Math.max(0, c - 1)), 1000)
    return () => clearInterval(t)
  }, [cooldown])

  async function handleRefresh() {
    if (refreshing || cooldown > 0) return
    setRefreshing(true)
    setNotice(null)
    try {
      const res = await fetch('/api/agency/infrastructure/refresh', { method: 'POST' })
      const json = (await res.json()) as {
        ok?: boolean
        error?: string
        emailedAlerts?: number
        cooldownRemainingSeconds?: number
        data?: InfraDashboardPayload
      }
      if (!res.ok || !json.ok) {
        if (typeof json.cooldownRemainingSeconds === 'number') {
          setCooldown(json.cooldownRemainingSeconds)
        }
        setNotice({ kind: 'err', text: json.error ?? 'Refresh failed.' })
        return
      }
      if (json.data) {
        setData(json.data)
        setCooldown(json.data.cooldownRemainingSeconds)
        setDraftConfig(json.data.config)
      }
      setNotice({
        kind: 'ok',
        text: json.emailedAlerts
          ? `Snapshot updated in R2. Sent ${json.emailedAlerts} alert email${json.emailedAlerts === 1 ? '' : 's'}.`
          : 'Snapshot updated and cached in R2.',
      })
    } catch {
      setNotice({ kind: 'err', text: 'Network error during refresh.' })
    } finally {
      setRefreshing(false)
    }
  }

  async function handleAlertAction(id: string, action: 'acknowledge' | 'resolve') {
    const res = await fetch('/api/agency/infrastructure/alerts', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ id, action }),
    })
    const json = (await res.json()) as { ok?: boolean; alerts?: InfraAlertItem[] }
    if (res.ok && json.ok && json.alerts) {
      setData((prev) => ({ ...prev, alerts: json.alerts! }))
    }
  }

  async function handleSendReportNow() {
    if (sendingReport) return
    setSendingReport(true)
    setNotice(null)
    try {
      const res = await fetch('/api/agency/infrastructure/report', { method: 'POST' })
      const json = (await res.json()) as {
        ok?: boolean
        error?: string
        recipients?: string[]
        fileName?: string
      }
      if (!res.ok || !json.ok) {
        setNotice({ kind: 'err', text: json.error ?? 'Failed to send PDF report.' })
        return
      }
      setNotice({
        kind: 'ok',
        text: `PDF report (${json.fileName}) sent to ${json.recipients?.join(', ') ?? 'Alert Recipients'}. Not saved in DB or R2.`,
      })
    } catch {
      setNotice({ kind: 'err', text: 'Network error sending PDF report.' })
    } finally {
      setSendingReport(false)
    }
  }

  async function handleSaveConfig(e: React.FormEvent) {
    e.preventDefault()
    setSavingConfig(true)
    setNotice(null)
    try {
      const payloadConfig: InfraConfig = {
        ...draftConfig,
        alertRecipients: alertEmailsText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
      }
      const res = await fetch('/api/agency/infrastructure/config', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payloadConfig),
      })
      const json = (await res.json()) as { ok?: boolean; error?: string; config?: InfraConfig }
      if (!res.ok || !json.ok) {
        setNotice({ kind: 'err', text: json.error ?? 'Could not save config.' })
        return
      }
      const reload = await fetch('/api/agency/infrastructure', { cache: 'no-store' })
      const reloadJson = (await reload.json()) as { ok?: boolean; data?: InfraDashboardPayload }
      if (reloadJson.ok && reloadJson.data) {
        setData(reloadJson.data)
        setDraftConfig(reloadJson.data.config)
        setAlertEmailsText(reloadJson.data.config.alertRecipients.join(', '))
      }
      setConfigOpen(false)
      setNotice({ kind: 'ok', text: 'Pricing rules & alert thresholds saved to R2 (Neon not woken).' })
    } catch {
      setNotice({ kind: 'err', text: 'Network error saving settings.' })
    } finally {
      setSavingConfig(false)
    }
  }

  const snapshot = data.snapshot
  const activeAlerts = data.alerts.filter((a) => a.status !== 'resolved')

  return (
    <div className="grid w-full min-w-0 gap-4">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-[19px] font-semibold tracking-tight text-ink">
              Infrastructure Health
            </h1>
            <span className="rounded-full border border-[#b9dfc1] bg-[#edf7ef] px-2 py-0.5 text-[10.5px] font-medium text-[#1f6a32]">
              Neon Wake-Safe · R2 Snapshots
            </span>
          </div>
          <p className="mt-0.5 text-[12.5px] text-muted">
            Current stack only · Zero extra databases · Last sync:{' '}
            <span className="font-medium text-ink">
              {snapshot ? formatDateTimeIST(snapshot.lastSyncedAt) : 'Not synced yet'}
            </span>
            {snapshot ? ` (${snapshot.syncSource === 'cron_piggyback' ? 'cron' : 'manual'})` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={sendingReport}
            onClick={handleSendReportNow}
            className="inline-flex h-8.5 items-center gap-1.5 rounded-lg border border-line bg-white px-3 text-[12px] font-medium text-ink transition-colors hover:border-ink/30 disabled:opacity-55"
          >
            <FileText className="size-3.5 text-muted" aria-hidden="true" />
            {sendingReport ? 'Sending PDF…' : 'Send PDF Report'}
          </button>
          <button
            type="button"
            onClick={() => {
              setDraftConfig(data.config)
              setAlertEmailsText(data.config.alertRecipients.join(', '))
              setConfigOpen(true)
            }}
            className="inline-flex h-8.5 items-center gap-1.5 rounded-lg border border-line bg-white px-3 text-[12px] font-medium text-ink transition-colors hover:border-ink/30"
          >
            <Settings2 className="size-3.5 text-muted" aria-hidden="true" />
            Plans &amp; Thresholds
          </button>
          <button
            type="button"
            disabled={refreshing || cooldown > 0}
            onClick={handleRefresh}
            className="inline-flex h-8.5 items-center gap-1.5 rounded-lg px-3.5 text-[12px] font-medium text-white transition-opacity disabled:opacity-55"
            style={{ backgroundColor: primaryColor }}
          >
            <RefreshCw className={cn('size-3.5', refreshing && 'animate-spin')} aria-hidden="true" />
            {refreshing
              ? 'Syncing…'
              : cooldown > 0
                ? `Cooldown (${cooldown}s)`
                : 'Manual Refresh'}
          </button>
        </div>
      </div>

      {notice ? (
        <div
          className={cn(
            'rounded-lg border px-3.5 py-2 text-[12.5px] font-medium',
            notice.kind === 'ok'
              ? 'border-[#b9dfc1] bg-[#edf7ef] text-[#1f6a32]'
              : 'border-red/25 bg-red/[0.06] text-red',
          )}
        >
          {notice.text}
        </div>
      ) : null}

      {/* Overall Summary Strip */}
      <div className="grid grid-cols-2 divide-y divide-line overflow-hidden rounded-xl border border-line bg-white sm:grid-cols-5 sm:divide-x sm:divide-y-0">
        <div className="px-4 py-3">
          <p className="text-[11px] text-muted">Overall Status</p>
          <div className="mt-1 flex items-center gap-1.5">
            {snapshot?.overallStatus === 'critical' ? (
              <XCircle className="size-4 text-red" />
            ) : snapshot?.overallStatus === 'warning' ? (
              <AlertTriangle className="size-4 text-amber-600" />
            ) : (
              <CheckCircle2 className="size-4 text-[#1f6a32]" />
            )}
            <span className="text-[15px] font-semibold text-ink">
              {snapshot ? statusLabel(snapshot.overallStatus) : 'Pending first sync'}
            </span>
          </div>
          <p className="mt-0.5 text-[11px] text-muted">
            Thresholds: {data.config.thresholds.warningPct}% / {data.config.thresholds.criticalPct}%
          </p>
        </div>
        <div className="px-4 py-3">
          <p className="text-[11px] text-muted">Healthy / Warn / Crit</p>
          <p className="mt-1 text-[19px] font-semibold text-ink tabular-nums">
            {snapshot ? `${snapshot.summaryCounts.healthy} / ${snapshot.summaryCounts.warning} / ${snapshot.summaryCounts.critical}` : '—'}
          </p>
          <p className="mt-0.5 text-[11px] text-muted">
            {snapshot ? `${snapshot.summaryCounts.unconfigured} not configured` : '8 stack services'}
          </p>
        </div>
        <div className="px-4 py-3">
          <p className="text-[11px] text-muted">Est. Monthly Cost</p>
          <p className="mt-1 text-[19px] font-semibold text-ink tabular-nums">
            {snapshot?.cost.totalMonthlyInr !== null && snapshot?.cost.totalMonthlyInr !== undefined
              ? formatInr(snapshot.cost.totalMonthlyInr)
              : '—'}
          </p>
          <p className="mt-0.5 text-[11px] text-muted tabular-nums">
            {snapshot ? `${formatUsdLocal(snapshot.cost.totalMonthlyUsd)} · FX ${snapshot.cost.effectiveRate ?? 'N/A'}` : 'USD → INR live API'}
          </p>
        </div>
        <div className="px-4 py-3">
          <p className="text-[11px] text-muted">Subscription MRR</p>
          <p className="mt-1 text-[19px] font-semibold text-ink tabular-nums">
            {snapshot?.cost.monthlySubscriptionRevenueInr !== null &&
            snapshot?.cost.monthlySubscriptionRevenueInr !== undefined
              ? formatInr(snapshot.cost.monthlySubscriptionRevenueInr)
              : '—'}
          </p>
          <p className="mt-0.5 text-[11px] text-muted tabular-nums">
            {snapshot?.cost.revenueRemainingInr !== null && snapshot?.cost.revenueRemainingInr !== undefined
              ? `Net: ${formatInr(snapshot.cost.revenueRemainingInr)}`
              : 'After infra costs'}
          </p>
        </div>
        <div className="px-4 py-3">
          <p className="text-[11px] text-muted">Active Alerts</p>
          <p className="mt-1 text-[19px] font-semibold text-ink tabular-nums">{activeAlerts.length}</p>
          <p className="mt-0.5 text-[11px] text-muted">
            Snapshot store: {data.storageBackend.toUpperCase()}
          </p>
        </div>
      </div>

      {/* First-run prompt */}
      {!snapshot ? (
        <section className="rounded-xl border border-dashed border-line bg-white p-8 text-center">
          <Activity className="mx-auto size-7 text-muted" aria-hidden="true" />
          <h2 className="mt-2.5 text-[14.5px] font-semibold text-ink">
            No cached snapshot yet
          </h2>
          <p className="mx-auto mt-1 max-w-md text-[12.5px] text-muted">
            This page never wakes Neon automatically. Click <strong>Manual Refresh</strong> to
            capture your first lightweight snapshot into Cloudflare R2.
          </p>
          <button
            type="button"
            disabled={refreshing}
            onClick={handleRefresh}
            className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-lg px-4 text-[12.5px] font-medium text-white"
            style={{ backgroundColor: primaryColor }}
          >
            <RefreshCw className={cn('size-3.5', refreshing && 'animate-spin')} />
            {refreshing ? 'Capturing snapshot…' : 'Capture first snapshot'}
          </button>
        </section>
      ) : null}

      {/* Active Alerts */}
      {activeAlerts.length > 0 ? (
        <section className="grid gap-2 rounded-xl border border-amber-200 bg-amber-50/70 p-4">
          <div className="flex items-center gap-2">
            <AlertTriangle className="size-4 text-amber-700" aria-hidden="true" />
            <h2 className="text-[13.5px] font-semibold text-amber-900">
              Active Infrastructure Alerts ({activeAlerts.length})
            </h2>
          </div>
          <div className="grid gap-2">
            {activeAlerts.map((alert) => (
              <div
                key={alert.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-white px-3.5 py-2.5"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={cn(
                        'rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase',
                        statusPillClasses(alert.severity),
                      )}
                    >
                      {alert.severity}
                    </span>
                    <span className="text-[12.5px] font-semibold text-ink">{alert.title}</span>
                    {alert.status === 'acknowledged' ? (
                      <span className="text-[10.5px] text-muted">(acknowledged)</span>
                    ) : null}
                  </div>
                  <p className="mt-0.5 text-[11.5px] text-muted">{alert.message}</p>
                </div>
                <div className="flex items-center gap-1.5">
                  {alert.status === 'active' ? (
                    <button
                      type="button"
                      onClick={() => handleAlertAction(alert.id, 'acknowledge')}
                      className="rounded-md border border-line px-2 py-1 text-[11px] font-medium text-ink hover:bg-paper"
                    >
                      Acknowledge
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => handleAlertAction(alert.id, 'resolve')}
                    className="inline-flex items-center gap-1 rounded-md border border-line px-2 py-1 text-[11px] font-medium text-[#1f6a32] hover:bg-paper"
                  >
                    <Check className="size-3" /> Resolve
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {/* Connected Services Grid */}
      {snapshot ? (
        <section className="grid gap-3 md:grid-cols-2">
          {snapshot.services.map((svc: ServiceReport) => {
            const Icon = SERVICE_ICONS[svc.key] ?? Server
            const isOpen = Boolean(expanded[svc.key])
            return (
              <div
                key={svc.key}
                className="flex flex-col rounded-xl border border-line bg-white p-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-start gap-2.5">
                    <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg border border-line bg-paper text-ink">
                      <Icon className="size-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <h3 className="truncate text-[13.5px] font-semibold text-ink">{svc.name}</h3>
                      <p className="text-[11px] text-muted">
                        {svc.category} · {svc.planLabel}
                      </p>
                    </div>
                  </div>
                  <span
                    className={cn(
                      'shrink-0 rounded-full border px-2 py-0.5 text-[10.5px] font-semibold',
                      statusPillClasses(svc.status),
                    )}
                  >
                    {statusLabel(svc.status)}
                  </span>
                </div>

                <p className="mt-2.5 text-[12px] text-ink">{svc.summary}</p>
                <p className="mt-0.5 text-[10.5px] text-muted">{svc.sourceNote}</p>

                {svc.error ? (
                  <p className="mt-2 rounded-md border border-red/20 bg-red/[0.05] px-2.5 py-1.5 text-[11px] text-red">
                    {svc.error}
                  </p>
                ) : null}

                {/* Usage Progress Bars */}
                {svc.usageBars.length > 0 ? (
                  <div className="mt-3 grid gap-2.5">
                    {svc.usageBars.map((bar) => (
                      <div key={bar.label} className="grid gap-1">
                        <div className="flex items-center justify-between gap-2 text-[11.5px]">
                          <span className="truncate font-medium text-ink">{bar.label}</span>
                          <span className="shrink-0 tabular-nums text-muted">
                            {bar.pct !== null
                              ? `${bar.used} / ${bar.limit} ${bar.unit} (${bar.pct}%)`
                              : 'Unavailable'}
                          </span>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full bg-paper">
                          <div
                            className="h-full rounded-full transition-all"
                            style={{
                              width: `${bar.pct !== null ? Math.min(100, Math.max(2, bar.pct)) : 0}%`,
                              backgroundColor: barColor(bar.level),
                            }}
                          />
                        </div>
                        {bar.note ? (
                          <span className="text-[10px] text-muted">{bar.note}</span>
                        ) : null}
                      </div>
                    ))}
                  </div>
                ) : null}

                <button
                  type="button"
                  onClick={() => setExpanded((e) => ({ ...e, [svc.key]: !e[svc.key] }))}
                  className="mt-3 flex items-center justify-between border-t border-line/70 pt-2.5 text-[11.5px] font-medium text-muted transition-colors hover:text-ink"
                >
                  <span>{isOpen ? 'Hide details' : 'View metrics & limitations'}</span>
                  {isOpen ? <ChevronUp className="size-3.5" /> : <ChevronDown className="size-3.5" />}
                </button>

                {isOpen ? (
                  <div className="mt-2.5 grid gap-2">
                    <div className="divide-y divide-line/60 rounded-lg border border-line bg-paper/40">
                      {svc.metrics.map((m) => (
                        <div
                          key={m.label}
                          className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 text-[11.5px]"
                        >
                          <span className="text-muted">{m.label}</span>
                          <span className="flex items-center gap-1.5 text-right font-medium text-ink tabular-nums">
                            {m.value}
                            <span className="rounded border border-line bg-white px-1.5 py-0.2 text-[9.5px] font-normal text-muted">
                              {SOURCE_LABELS[m.source]}
                            </span>
                          </span>
                        </div>
                      ))}
                    </div>
                    {svc.limitations.length > 0 ? (
                      <ul className="grid gap-1 text-[10.5px] text-muted">
                        {svc.limitations.map((lim) => (
                          <li key={lim}>• {lim}</li>
                        ))}
                      </ul>
                    ) : null}
                  </div>
                ) : null}
              </div>
            )
          })}
        </section>
      ) : null}

      {/* Capacity & Scalability + Cost Breakdown */}
      {snapshot ? (
        <div className="grid gap-4 xl:grid-cols-2">
          {/* Capacity */}
          <section className="rounded-xl border border-line bg-white p-4">
            <h2 className="text-[14px] font-semibold text-ink">
              Capacity &amp; Scalability <span className="text-[11px] font-normal text-muted">(Estimates)</span>
            </h2>
            <p className="mt-0.5 text-[12px] text-muted">{snapshot.capacity.headline}</p>

            <div className="mt-3 grid grid-cols-2 gap-2.5">
              <div className="rounded-lg border border-line bg-paper/50 p-3">
                <p className="text-[10.5px] text-muted">Est. Additional Restaurants</p>
                <p className="mt-0.5 text-[18px] font-semibold text-ink tabular-nums">
                  {snapshot.capacity.estimatedAdditionalRestaurants !== null
                    ? snapshot.capacity.estimatedAdditionalRestaurants
                    : 'Unavailable'}
                </p>
              </div>
              <div className="rounded-lg border border-line bg-paper/50 p-3">
                <p className="text-[10.5px] text-muted">Likely Bottleneck</p>
                <p className="mt-0.5 truncate text-[12.5px] font-semibold text-ink">
                  {snapshot.capacity.mostLikelyBottleneck
                    ? `${snapshot.capacity.mostLikelyBottleneck.label} (${snapshot.capacity.mostLikelyBottleneck.utilizationPct}%)`
                    : 'Not measured yet'}
                </p>
              </div>
            </div>

            <p className="mt-2.5 rounded-lg border border-line bg-paper/40 px-3 py-2 text-[11.5px] text-ink">
              <strong className="font-semibold">Upgrade timing:</strong>{' '}
              {snapshot.capacity.recommendedUpgradeTiming}
            </p>

            <div className="mt-3 divide-y divide-line/60 rounded-lg border border-line">
              {snapshot.capacity.rows.map((row) => (
                <div key={row.label} className="flex items-center justify-between gap-2 px-3 py-1.5 text-[11.5px]">
                  <span className="text-muted">{row.label}</span>
                  <span className="font-medium text-ink tabular-nums">{row.value}</span>
                </div>
              ))}
            </div>

            <div className="mt-3 text-[10.5px] text-muted">
              <p className="font-semibold text-ink">Assumptions:</p>
              <ul className="mt-1 grid gap-0.5">
                {snapshot.capacity.assumptions.map((a) => (
                  <li key={a}>• {a}</li>
                ))}
              </ul>
            </div>
          </section>

          {/* Costs & Margin */}
          <section className="rounded-xl border border-line bg-white p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-[14px] font-semibold text-ink">
                Cost &amp; Revenue Margin{' '}
                <span className="text-[11px] font-normal text-muted">(USD &amp; INR)</span>
              </h2>
              <span className="rounded-md border border-line bg-paper px-2 py-0.5 text-[10.5px] text-muted">
                USD → INR: {snapshot.cost.effectiveRate ?? 'N/A'} ({snapshot.cost.fx.source})
              </span>
            </div>
            <p className="mt-0.5 text-[11.5px] text-muted">{snapshot.cost.note}</p>

            <div className="mt-3 grid grid-cols-3 gap-2">
              <div className="rounded-lg border border-line bg-paper/50 p-2.5">
                <p className="text-[10px] text-muted">Infra / Month</p>
                <p className="mt-0.5 text-[15px] font-semibold text-ink tabular-nums">
                  {snapshot.cost.totalMonthlyInr !== null
                    ? formatInr(snapshot.cost.totalMonthlyInr)
                    : '—'}
                </p>
                <p className="text-[10px] text-muted tabular-nums">
                  {formatUsdLocal(snapshot.cost.totalMonthlyUsd)}
                </p>
              </div>
              <div className="rounded-lg border border-line bg-paper/50 p-2.5">
                <p className="text-[10px] text-muted">Cost / Active Outlet</p>
                <p className="mt-0.5 text-[15px] font-semibold text-ink tabular-nums">
                  {snapshot.cost.costPerActiveRestaurantInr !== null
                    ? formatInr(snapshot.cost.costPerActiveRestaurantInr)
                    : '—'}
                </p>
              </div>
              <div className="rounded-lg border border-line bg-paper/50 p-2.5">
                <p className="text-[10px] text-muted">Revenue Left</p>
                <p className="mt-0.5 text-[15px] font-semibold text-[#1f6a32] tabular-nums">
                  {snapshot.cost.revenueRemainingInr !== null
                    ? formatInr(snapshot.cost.revenueRemainingInr)
                    : '—'}
                </p>
              </div>
            </div>

            <div className="mt-3 divide-y divide-line/60 rounded-lg border border-line">
              {snapshot.cost.services.map((s) => (
                <div key={s.service} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-[11.5px]">
                  <div className="min-w-0">
                    <p className="font-medium text-ink">
                      {s.name}{' '}
                      <span className="text-[10.5px] font-normal text-muted">· {s.planLabel}</span>
                    </p>
                    <p className="text-[10px] text-muted">{s.freeAllowanceRemaining}</p>
                  </div>
                  <div className="text-right tabular-nums">
                    <p className="font-semibold text-ink">
                      {s.monthlyInr !== null ? formatInr(s.monthlyInr) : 'Unavailable'}
                    </p>
                    <p className="text-[10px] text-muted">
                      {s.monthlyUsd !== null ? formatUsdLocal(s.monthlyUsd) : '—'}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      ) : null}

      {/* Historical Usage & Cost Trends */}
      <section className="rounded-xl border border-line bg-white p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-[14px] font-semibold text-ink">Historical Trends (90-day R2 Rollups)</h2>
            <p className="text-[11.5px] text-muted">
              Persisted daily inside R2 — preserves history beyond Cloudflare Free&apos;s 7-day retention.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-0.5 rounded-md border border-line bg-paper/60 p-0.5">
            {(
              [
                { key: 'neonStorageBytes', label: 'DB Size' },
                { key: 'workersRequests', label: 'Worker Req' },
                { key: 'emailsSent', label: 'Emails' },
                { key: 'estimatedCostInr', label: 'Cost (₹)' },
              ] as const
            ).map((m) => (
              <button
                key={m.key}
                type="button"
                onClick={() => setChartMetric(m.key)}
                className={cn(
                  'rounded px-2.5 py-1 text-[11px] font-medium',
                  chartMetric === m.key ? 'bg-white text-ink shadow-xs' : 'text-muted hover:text-ink',
                )}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>
        <RollupChart rollups={data.rollups} metric={chartMetric} accentColor={primaryColor} />
      </section>

      {/* Recent Scheduled Job Runs (from R2) */}
      <section className="overflow-hidden rounded-xl border border-line bg-white">
        <div className="border-b border-line px-4 py-3">
          <h2 className="text-[14px] font-semibold text-ink">Recent Scheduled Job Runs</h2>
          <p className="text-[11.5px] text-muted">
            Latest {data.jobRuns.length} executions logged directly to R2 (`infra/jobs.json`, zero DB overhead).
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-[12px]">
            <thead className="border-b border-line bg-[#faf8f5] text-[10.5px] font-medium text-muted">
              <tr>
                <th className="px-4 py-2">When</th>
                <th className="px-3 py-2">Job</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2">Duration</th>
                <th className="px-4 py-2">Details / Error</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line/60">
              {data.jobRuns.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-muted">
                    No job runs recorded yet. Runs populate automatically when crons fire.
                  </td>
                </tr>
              ) : (
                data.jobRuns.slice(0, 15).map((r) => (
                  <tr key={r.id} className="h-9 bg-white">
                    <td className="whitespace-nowrap px-4 py-1.5 text-muted">{formatDateTimeIST(r.ranAt)}</td>
                    <td className="px-3 py-1.5 font-mono text-[11px] text-ink">{r.jobKey}</td>
                    <td className="px-3 py-1.5">
                      <span
                        className={cn(
                          'rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase',
                          r.status === 'ok'
                            ? statusPillClasses('healthy')
                            : r.status === 'failed'
                              ? statusPillClasses('critical')
                              : statusPillClasses('unconfigured'),
                        )}
                      >
                        {r.status}
                      </span>
                    </td>
                    <td className="px-3 py-1.5 tabular-nums text-muted">{r.durationMs} ms</td>
                    <td className="px-4 py-1.5 text-muted">
                      {r.error ? <span className="text-red">{r.error}</span> : r.summary ? JSON.stringify(r.summary) : '—'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Plans & Thresholds Modal */}
      {configOpen ? (
        <Modal title="Plans, Pricing Rules & Alert Thresholds" onClose={() => setConfigOpen(false)} widthClass="max-w-lg">
          <form onSubmit={handleSaveConfig} className="grid gap-3.5 text-[12.5px]">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="grid gap-1">
                <span className="font-medium text-ink">Cloudflare Workers Plan</span>
                <select
                  value={draftConfig.plans.workersPlan}
                  onChange={(e) =>
                    setDraftConfig((c) => ({ ...c, plans: { ...c.plans, workersPlan: e.target.value as 'free' | 'paid' } }))
                  }
                  className="dg-input py-2 text-[12.5px]"
                >
                  <option value="free">Free (100k req/day)</option>
                  <option value="paid">Paid ($5/mo base)</option>
                </select>
              </label>
              <label className="grid gap-1">
                <span className="font-medium text-ink">Neon Plan</span>
                <select
                  value={draftConfig.plans.neonPlan}
                  onChange={(e) =>
                    setDraftConfig((c) => ({ ...c, plans: { ...c.plans, neonPlan: e.target.value as 'free' | 'launch' | 'scale' } }))
                  }
                  className="dg-input py-2 text-[12.5px]"
                >
                  <option value="free">Free</option>
                  <option value="launch">Launch (usage-based)</option>
                  <option value="scale">Scale (usage-based)</option>
                </select>
              </label>
              <label className="grid gap-1">
                <span className="font-medium text-ink">Neon Free Storage Cap (GB)</span>
                <input
                  type="number"
                  step="0.1"
                  min={0.1}
                  value={draftConfig.pricing.neonFreeStorageGb}
                  onChange={(e) =>
                    setDraftConfig((c) => ({ ...c, pricing: { ...c.pricing, neonFreeStorageGb: Number(e.target.value) || 1 } }))
                  }
                  className="dg-input py-2 text-[12.5px]"
                />
              </label>
              <label className="grid gap-1">
                <span className="font-medium text-ink">Brevo Daily Limit</span>
                <input
                  type="number"
                  min={10}
                  value={draftConfig.plans.brevoDailyLimit}
                  onChange={(e) =>
                    setDraftConfig((c) => ({ ...c, plans: { ...c.plans, brevoDailyLimit: Number(e.target.value) || 300 } }))
                  }
                  className="dg-input py-2 text-[12.5px]"
                />
              </label>
              <label className="grid gap-1">
                <span className="font-medium text-ink">Warning Threshold (%)</span>
                <input
                  type="number"
                  min={10}
                  max={95}
                  value={draftConfig.thresholds.warningPct}
                  onChange={(e) =>
                    setDraftConfig((c) => ({ ...c, thresholds: { ...c.thresholds, warningPct: Number(e.target.value) || 70 } }))
                  }
                  className="dg-input py-2 text-[12.5px]"
                />
              </label>
              <label className="grid gap-1">
                <span className="font-medium text-ink">Critical Threshold (%)</span>
                <input
                  type="number"
                  min={20}
                  max={100}
                  value={draftConfig.thresholds.criticalPct}
                  onChange={(e) =>
                    setDraftConfig((c) => ({ ...c, thresholds: { ...c.thresholds, criticalPct: Number(e.target.value) || 90 } }))
                  }
                  className="dg-input py-2 text-[12.5px]"
                />
              </label>
              <label className="grid gap-1">
                <span className="font-medium text-ink">Refresh Cooldown (sec)</span>
                <input
                  type="number"
                  min={60}
                  max={3600}
                  value={draftConfig.thresholds.refreshCooldownSeconds}
                  onChange={(e) =>
                    setDraftConfig((c) => ({ ...c, thresholds: { ...c.thresholds, refreshCooldownSeconds: Number(e.target.value) || 300 } }))
                  }
                  className="dg-input py-2 text-[12.5px]"
                />
              </label>
              <label className="grid gap-1">
                <span className="font-medium text-ink">Manual USD→INR Fallback</span>
                <input
                  type="number"
                  step="0.01"
                  placeholder="Optional override"
                  value={draftConfig.manualUsdToInr ?? ''}
                  onChange={(e) =>
                    setDraftConfig((c) => ({
                      ...c,
                      manualUsdToInr: e.target.value ? Number(e.target.value) : null,
                    }))
                  }
                  className="dg-input py-2 text-[12.5px]"
                />
              </label>
            </div>
            <label className="grid gap-1">
              <span className="font-medium text-ink">Alert Email Recipients (comma-separated, optional)</span>
              <input
                type="text"
                placeholder="Leave blank to use Agency support email"
                value={alertEmailsText}
                onChange={(e) => setAlertEmailsText(e.target.value)}
                className="dg-input py-2 text-[12.5px]"
              />
            </label>
            <div className="mt-1 flex justify-end gap-2">
              <button type="button" onClick={() => setConfigOpen(false)} className="dg-btn dg-btn-outline dg-btn-sm">
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingConfig}
                className="dg-btn dg-btn-primary dg-btn-sm"
                style={{ backgroundColor: primaryColor }}
              >
                {savingConfig ? 'Saving…' : 'Save to R2'}
              </button>
            </div>
          </form>
        </Modal>
      ) : null}
    </div>
  )
}
