'use client'

import { useState } from 'react'
import Link from 'next/link'
import {
  Archive,
  ArrowUpRight,
  CheckCircle2,
  Database,
  Download,
  Loader2,
  Mail,
  ShieldCheck,
  XCircle,
} from 'lucide-react'
import { cn } from '@/lib/utils'

type CheckItem = {
  label: string
  ok: boolean
  detail: string
}

export function AgencyToolsDashboard({
  checks,
  counts,
  primaryColor,
}: {
  checks: CheckItem[]
  counts: { restaurants: number; orders: number; guests: number; hotLogs: number }
  primaryColor: string
}) {
  const [archiving, setArchiving] = useState(false)
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null)

  async function runArchive() {
    setArchiving(true)
    setMsg(null)
    try {
      const res = await fetch('/api/agency/activity/logs', { method: 'POST' })
      const json = (await res.json()) as {
        ok?: boolean
        archived?: number
        skipped?: string
        error?: string
      }
      if (!res.ok || !json.ok) {
        setMsg({ kind: 'err', text: json.error ?? 'Archive run failed.' })
        return
      }
      setMsg({
        kind: 'ok',
        text: json.skipped
          ? json.skipped
          : json.archived
            ? `Archived ${json.archived} email logs to Google Sheets.`
            : 'No overflow logs right now (keeping latest 100 in Neon).',
      })
    } catch {
      setMsg({ kind: 'err', text: 'Network error.' })
    } finally {
      setArchiving(false)
    }
  }

  return (
    <div className="grid w-full min-w-0 gap-5">
      <div>
        <h1 className="text-[19px] font-semibold tracking-tight text-ink">System &amp; Tools</h1>
        <p className="text-[12.5px] text-muted">
          Live integration checks, database footprint, and one-click agency maintenance.
        </p>
      </div>

      {/* Live Database Counts */}
      <div className="grid grid-cols-2 divide-y divide-line overflow-hidden rounded-xl border border-line bg-white sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        {[
          { label: 'Outlets', value: String(counts.restaurants) },
          { label: 'Total Orders', value: String(counts.orders) },
          { label: 'Total Guests', value: String(counts.guests) },
          { label: 'Hot Email Logs', value: `${counts.hotLogs} / 100` },
        ].map((s) => (
          <div key={s.label} className="px-4 py-3">
            <p className="text-[11px] text-muted">{s.label}</p>
            <p className="mt-1 text-[20px] font-semibold tracking-tight text-ink tabular-nums">
              {s.value}
            </p>
          </div>
        ))}
      </div>

      {/* Integration Health Grid */}
      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {checks.map((check) => (
          <div key={check.label} className="rounded-xl border border-line bg-white p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[13px] font-semibold text-ink">{check.label}</span>
              {check.ok ? (
                <CheckCircle2 className="size-4 shrink-0 text-[#1f6a32]" aria-hidden="true" />
              ) : (
                <XCircle className="size-4 shrink-0 text-amber-600" aria-hidden="true" />
              )}
            </div>
            <p className="mt-1.5 text-[12px] text-muted">{check.detail}</p>
          </div>
        ))}
      </section>

      {msg ? (
        <div
          className={cn(
            'rounded-lg border px-3.5 py-2 text-[12.5px] font-medium',
            msg.kind === 'ok'
              ? 'border-[#b9dfc1] bg-[#edf7ef] text-[#1f6a32]'
              : 'border-red/25 bg-red/[0.06] text-red',
          )}
        >
          {msg.text}
        </div>
      ) : null}

      {/* One-click Tools */}
      <section className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        <div className="flex flex-col justify-between gap-3 rounded-xl border border-line bg-white p-4">
          <div>
            <div className="flex items-center gap-2 text-ink">
              <Database className="size-4 text-muted" aria-hidden="true" />
              <h2 className="text-[13.5px] font-semibold">Infrastructure Health</h2>
            </div>
            <p className="mt-1 text-[12px] text-muted">
              Wake-safe R2 snapshots, capacity estimates, costs (USD/INR), and alerts.
            </p>
          </div>
          <Link
            href="/agency/infrastructure"
            className="inline-flex h-8.5 w-full items-center justify-center gap-1.5 rounded-lg border border-line bg-white text-[12.5px] font-medium text-ink transition-colors hover:border-ink/30"
          >
            Open Monitor
            <ArrowUpRight className="size-3.5 text-muted" aria-hidden="true" />
          </Link>
        </div>
        <div className="flex flex-col justify-between gap-3 rounded-xl border border-line bg-white p-4">
          <div>
            <div className="flex items-center gap-2 text-ink">
              <Archive className="size-4 text-muted" aria-hidden="true" />
              <h2 className="text-[13.5px] font-semibold">Archive Email Logs</h2>
            </div>
            <p className="mt-1 text-[12px] text-muted">
              Push rows older than 100 into your Google Sheet archive and free Neon space.
            </p>
          </div>
          <button
            type="button"
            disabled={archiving}
            onClick={runArchive}
            className="inline-flex h-8.5 w-full items-center justify-center gap-1.5 rounded-lg text-[12.5px] font-medium text-white disabled:opacity-50"
            style={{ backgroundColor: primaryColor }}
          >
            {archiving ? <Loader2 className="size-3.5 animate-spin" /> : <Archive className="size-3.5" />}
            {archiving ? 'Running…' : 'Run archive now'}
          </button>
        </div>

        <div className="flex flex-col justify-between gap-3 rounded-xl border border-line bg-white p-4">
          <div>
            <div className="flex items-center gap-2 text-ink">
              <Download className="size-4 text-muted" aria-hidden="true" />
              <h2 className="text-[13.5px] font-semibold">Export Portfolio CSV</h2>
            </div>
            <p className="mt-1 text-[12px] text-muted">
              Download every outlet, owner email, OTP status, plan, fee, and 30-day metrics.
            </p>
          </div>
          <a
            href="/api/agency/export"
            className="inline-flex h-8.5 w-full items-center justify-center gap-1.5 rounded-lg border border-line bg-white text-[12.5px] font-medium text-ink transition-colors hover:border-ink/30"
          >
            <Download className="size-3.5 text-muted" aria-hidden="true" />
            Download CSV
          </a>
        </div>

        <div className="flex flex-col justify-between gap-3 rounded-xl border border-line bg-white p-4">
          <div>
            <div className="flex items-center gap-2 text-ink">
              <Mail className="size-4 text-muted" aria-hidden="true" />
              <h2 className="text-[13.5px] font-semibold">Test Email Templates</h2>
            </div>
            <p className="mt-1 text-[12px] text-muted">
              Preview all 12 codebase templates live and send a real Brevo test to your inbox.
            </p>
          </div>
          <Link
            href="/agency/emails"
            className="inline-flex h-8.5 w-full items-center justify-center gap-1.5 rounded-lg border border-line bg-white text-[12.5px] font-medium text-ink transition-colors hover:border-ink/30"
          >
            Open Templates
            <ArrowUpRight className="size-3.5 text-muted" aria-hidden="true" />
          </Link>
        </div>
      </section>

      <div className="flex flex-wrap items-center gap-4 text-[11.5px] text-muted">
        <span className="inline-flex items-center gap-1.5">
          <Database className="size-3.5" aria-hidden="true" /> Neon Postgres · Hot Tier
        </span>
        <span className="inline-flex items-center gap-1.5">
          <ShieldCheck className="size-3.5" aria-hidden="true" /> Cloudflare Zero Trust + Per-Email PIN
        </span>
      </div>
    </div>
  )
}
