'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { formatDateTimeIST } from '@/lib/format'
import { cn } from '@/lib/utils'

type ActivityData = {
  emails: Array<{
    id: string
    restaurantId: string | null
    restaurantName: string | null
    kind: string
    toAddress: string
    status: string
    subject: string | null
    error: string | null
    createdAt: string
  }>
  emailStats: { total: number; sent: number; failed: number; dryRun: number }
  sessions: Array<{
    id: string
    email: string
    name: string
    userAgent: string | null
    createdAt: string
    expiresAt: string
  }>
  blockers: Array<{
    id: string
    name: string
    city: string
    ownerEmail: string | null
    missing: string[]
  }>
}

export function AgencyActivityView({ data }: { data: ActivityData }) {
  const [tab, setTab] = useState<'emails' | 'blockers' | 'logins'>('emails')
  const [emailFilter, setEmailFilter] = useState<'all' | 'sent' | 'failed' | 'dry_run'>('all')

  const filteredEmails = useMemo(() => {
    if (emailFilter === 'all') return data.emails
    return data.emails.filter((e) => e.status === emailFilter)
  }, [data.emails, emailFilter])

  return (
    <div className="grid gap-5">
      <div>
        <h1 className="text-[20px] font-semibold tracking-tight text-ink">Activity &amp; Logs</h1>
        <p className="mt-0.5 text-[13px] text-muted">
          Email delivery logs, incomplete outlet launches, and agency PIN unlocks.
        </p>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-1 border-b border-line pb-2">
        {[
          { key: 'emails' as const, label: `Email Logs (${data.emailStats.total})` },
          { key: 'blockers' as const, label: `Launch Blockers (${data.blockers.length})` },
          { key: 'logins' as const, label: `Agency Logins (${data.sessions.length})` },
        ].map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={cn(
              'rounded-md px-3 py-1.5 text-[12.5px] font-medium transition-colors',
              tab === t.key ? 'bg-ink text-white' : 'text-muted hover:bg-white hover:text-ink',
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'emails' ? (
        <div className="grid gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { key: 'all', label: `All ${data.emailStats.total}` },
                { key: 'sent', label: `Sent ${data.emailStats.sent}` },
                { key: 'failed', label: `Failed ${data.emailStats.failed}` },
                { key: 'dry_run', label: `Dry run ${data.emailStats.dryRun}` },
              ] as const
            ).map((f) => (
              <button
                key={f.key}
                type="button"
                onClick={() => setEmailFilter(f.key)}
                className={cn(
                  'rounded-md border px-2.5 py-1 text-[11.5px] font-medium',
                  emailFilter === f.key
                    ? 'border-ink bg-white text-ink'
                    : 'border-transparent text-muted hover:text-ink',
                )}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="overflow-hidden rounded-xl border border-line bg-white">
            <div className="no-scrollbar overflow-x-auto">
              <table className="w-full min-w-[760px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-line bg-paper/50 text-[11px] font-medium text-muted">
                    <th className="px-4 py-2.5">When</th>
                    <th className="px-3 py-2.5">To</th>
                    <th className="px-3 py-2.5">Outlet</th>
                    <th className="px-3 py-2.5">Type</th>
                    <th className="px-3 py-2.5">Status</th>
                    <th className="px-4 py-2.5">Subject / Error</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/70 text-[12.5px]">
                  {filteredEmails.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-10 text-center text-muted">
                        No emails match this filter.
                      </td>
                    </tr>
                  ) : (
                    filteredEmails.map((m) => (
                      <tr key={m.id} className="bg-white hover:bg-paper/40">
                        <td className="px-4 py-2.5 whitespace-nowrap text-muted">
                          {formatDateTimeIST(m.createdAt)}
                        </td>
                        <td className="px-3 py-2.5 font-medium text-ink">{m.toAddress}</td>
                        <td className="px-3 py-2.5 text-muted">
                          {m.restaurantId ? (
                            <Link
                              href={`/agency/accounts/${m.restaurantId}`}
                              className="hover:text-ink hover:underline"
                            >
                              {m.restaurantName ?? 'Outlet'}
                            </Link>
                          ) : (
                            'Agency'
                          )}
                        </td>
                        <td className="px-3 py-2.5 font-mono text-[11px] text-muted">{m.kind}</td>
                        <td className="px-3 py-2.5">
                          <span
                            className={cn(
                              'text-[11.5px] font-medium',
                              m.status === 'sent'
                                ? 'text-[#1f6a32]'
                                : m.status === 'failed'
                                  ? 'text-red'
                                  : 'text-amber-700',
                            )}
                          >
                            {m.status}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 max-w-[260px] truncate text-muted" title={m.error ?? m.subject ?? ''}>
                          {m.error ? <span className="text-red">{m.error}</span> : m.subject ?? '—'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : tab === 'blockers' ? (
        <div className="overflow-hidden rounded-xl border border-line bg-white">
          <div className="no-scrollbar overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-left">
              <thead>
                <tr className="border-b border-line bg-paper/50 text-[11px] font-medium text-muted">
                  <th className="px-4 py-2.5">Outlet</th>
                  <th className="px-3 py-2.5">Owner</th>
                  <th className="px-3 py-2.5">Missing steps</th>
                  <th className="px-4 py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/70 text-[13px]">
                {data.blockers.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-10 text-center text-muted">
                      Every outlet is fully set up.
                    </td>
                  </tr>
                ) : (
                  data.blockers.map((b) => (
                    <tr key={b.id} className="h-12 hover:bg-paper/45">
                      <td className="px-4 py-2 font-medium text-ink">
                        {b.name} <span className="text-[11.5px] font-normal text-muted">· {b.city}</span>
                      </td>
                      <td className="px-3 py-2 text-muted">{b.ownerEmail ?? '—'}</td>
                      <td className="px-3 py-2">
                        <div className="flex flex-wrap gap-1">
                          {b.missing.map((item) => (
                            <span
                              key={item}
                              className="rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800"
                            >
                              {item}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="px-4 py-2 text-right">
                        <Link
                          href={`/agency/accounts/${b.id}`}
                          className="text-[12px] font-medium text-ink underline underline-offset-4 hover:opacity-70"
                        >
                          Open
                        </Link>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-line bg-white">
          <div className="no-scrollbar overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-left">
              <thead>
                <tr className="border-b border-line bg-paper/50 text-[11px] font-medium text-muted">
                  <th className="px-4 py-2.5">Unlocked at</th>
                  <th className="px-3 py-2.5">Admin email</th>
                  <th className="px-3 py-2.5">Expires</th>
                  <th className="px-4 py-2.5">Device / Browser</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/70 text-[12.5px]">
                {data.sessions.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-10 text-center text-muted">
                      No sessions recorded yet.
                    </td>
                  </tr>
                ) : (
                  data.sessions.map((s) => (
                    <tr key={s.id} className="h-11 hover:bg-paper/45">
                      <td className="px-4 py-2 whitespace-nowrap text-muted">
                        {formatDateTimeIST(s.createdAt)}
                      </td>
                      <td className="px-3 py-2 font-medium text-ink">{s.email}</td>
                      <td className="px-3 py-2 whitespace-nowrap text-muted">
                        {formatDateTimeIST(s.expiresAt)}
                      </td>
                      <td className="px-4 py-2 max-w-[260px] truncate text-muted">
                        {s.userAgent ?? '—'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
