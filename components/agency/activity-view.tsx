'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Archive, ChevronLeft, ChevronRight, RefreshCw } from 'lucide-react'
import { formatDateTimeIST } from '@/lib/format'
import { cn } from '@/lib/utils'

type EmailRow = {
  id: string
  restaurantId: string | null
  restaurantName: string | null
  kind: string
  toAddress: string
  status: string
  subject: string | null
  error: string | null
  createdAt: string
}

type ActivityData = {
  emails: EmailRow[]
  emailStats: { total: number; sent: number; failed: number; dryRun: number }
  hotLimit: number
  sheetConfigured: boolean
  hasMoreInitial: boolean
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

const PAGE_SIZES = [20, 50, 100] as const
type PageSize = (typeof PAGE_SIZES)[number]
type StatusFilter = 'all' | 'sent' | 'failed' | 'dry_run'

export function AgencyActivityView({ data }: { data: ActivityData }) {
  const [tab, setTab] = useState<'emails' | 'blockers' | 'logins'>('emails')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [pageSize, setPageSize] = useState<PageSize>(20)
  const [page, setPage] = useState(1)
  const [rows, setRows] = useState<EmailRow[]>(data.emails)
  const [source, setSource] = useState<'neon' | 'sheet' | 'mixed'>('neon')
  const [hotCount, setHotCount] = useState(data.emailStats.total)
  const [totalArchive, setTotalArchive] = useState<number | null>(null)
  const [sheetConfigured, setSheetConfigured] = useState(data.sheetConfigured)
  const [hasMore, setHasMore] = useState(data.hasMoreInitial)
  const [loading, setLoading] = useState(false)
  const [archiving, setArchiving] = useState(false)
  const [notice, setNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null)

  async function loadPage(nextPage: number, nextSize: PageSize, nextStatus: StatusFilter) {
    setLoading(true)
    setNotice(null)
    try {
      const res = await fetch(
        `/api/agency/activity/logs?page=${nextPage}&pageSize=${nextSize}&status=${nextStatus}`,
        { cache: 'no-store' },
      )
      const json = (await res.json()) as {
        ok?: boolean
        source?: 'neon' | 'sheet' | 'mixed'
        page?: number
        pageSize?: PageSize
        hotCount?: number
        totalArchive?: number | null
        sheetConfigured?: boolean
        hasMore?: boolean
        rows?: EmailRow[]
        error?: string
      }
      if (!res.ok || !json.ok) {
        setNotice({ kind: 'err', text: json.error ?? 'Failed to load logs.' })
        return
      }
      setPage(nextPage)
      setPageSize(nextSize)
      setStatusFilter(nextStatus)
      setRows(json.rows ?? [])
      setSource(json.source ?? 'neon')
      setHotCount(json.hotCount ?? hotCount)
      setTotalArchive(json.totalArchive ?? null)
      setSheetConfigured(Boolean(json.sheetConfigured))
      setHasMore(Boolean(json.hasMore))
      if (json.error) {
        setNotice({ kind: 'err', text: json.error })
      }
    } catch {
      setNotice({ kind: 'err', text: 'Network error while fetching logs.' })
    } finally {
      setLoading(false)
    }
  }

  async function handleArchiveNow() {
    setArchiving(true)
    setNotice(null)
    try {
      const res = await fetch('/api/agency/activity/logs', { method: 'POST' })
      const json = (await res.json()) as {
        ok?: boolean
        archived?: number
        skipped?: string
        error?: string
      }
      if (!res.ok || !json.ok) {
        setNotice({ kind: 'err', text: json.error ?? 'Archive failed.' })
        return
      }
      setNotice({
        kind: 'ok',
        text: json.skipped
          ? json.skipped
          : json.archived
            ? `Moved ${json.archived} older log${json.archived === 1 ? '' : 's'} to Google Sheet.`
            : `No overflow yet (keeping latest ${data.hotLimit} rows in Neon).`,
      })
      await loadPage(1, pageSize, statusFilter)
    } catch {
      setNotice({ kind: 'err', text: 'Network error while archiving.' })
    } finally {
      setArchiving(false)
    }
  }

  const startRow = rows.length === 0 ? 0 : (page - 1) * pageSize + 1
  const endRow = (page - 1) * pageSize + rows.length

  return (
    <div className="flex min-w-0 flex-col gap-3 lg:h-full">
      {/* Compact Header */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-[19px] font-semibold leading-tight tracking-tight text-ink">
            Activity &amp; Logs
          </h1>
          <p className="text-[12.5px] text-muted">
            Latest {data.hotLimit} emails stay in Neon for instant load; older rows archive to Google Sheets.
          </p>
        </div>
        {tab === 'emails' ? (
          <div className="flex items-center gap-2">
            <span
              className={cn(
                'rounded-md border px-2 py-1 text-[11px] font-medium',
                source === 'neon'
                  ? 'border-[#b9dfc1] bg-[#edf7ef] text-[#1f6a32]'
                  : 'border-amber-200 bg-amber-50 text-amber-800',
              )}
            >
              {source === 'neon'
                ? `Neon · Hot (${Math.min(hotCount, data.hotLimit)}/${data.hotLimit})`
                : source === 'mixed'
                  ? 'Neon + Sheet'
                  : `Google Sheet${totalArchive !== null ? ` (${totalArchive})` : ''}`}
            </span>
            {sheetConfigured ? (
              <button
                type="button"
                disabled={archiving}
                onClick={handleArchiveNow}
                className="inline-flex h-7.5 items-center gap-1 rounded-md border border-line bg-white px-2.5 text-[11.5px] font-medium text-ink transition-colors hover:border-ink/30 disabled:opacity-50"
              >
                <Archive className="size-3 text-muted" aria-hidden="true" />
                {archiving ? 'Archiving…' : 'Archive now'}
              </button>
            ) : null}
            <button
              type="button"
              disabled={loading}
              onClick={() => loadPage(page, pageSize, statusFilter)}
              className="inline-flex h-7.5 items-center gap-1 rounded-md border border-line bg-white px-2.5 text-[11.5px] font-medium text-muted transition-colors hover:border-ink/30 hover:text-ink disabled:opacity-50"
              title="Refresh current page"
            >
              <RefreshCw className={cn('size-3', loading && 'animate-spin')} aria-hidden="true" />
            </button>
          </div>
        ) : null}
      </div>

      {/* Tabs + Inline Email Controls */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-line pb-2">
        <div className="flex flex-wrap items-center gap-1">
          {[
            { key: 'emails' as const, label: `Email Logs (${hotCount})` },
            { key: 'blockers' as const, label: `Launch Blockers (${data.blockers.length})` },
            { key: 'logins' as const, label: `Agency Logins (${data.sessions.length})` },
          ].map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={cn(
                'rounded-md px-2.5 py-1 text-[12px] font-medium transition-colors',
                tab === t.key ? 'bg-ink text-white' : 'text-muted hover:bg-white hover:text-ink',
              )}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab === 'emails' ? (
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-0.5 rounded-md border border-line bg-white p-0.5">
              {(
                [
                  { key: 'all', label: 'All' },
                  { key: 'sent', label: 'Sent' },
                  { key: 'failed', label: 'Failed' },
                  { key: 'dry_run', label: 'Dry' },
                ] as const
              ).map((f) => (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => loadPage(1, pageSize, f.key)}
                  className={cn(
                    'rounded px-2 py-0.5 text-[11px] font-medium transition-colors',
                    statusFilter === f.key
                      ? 'bg-paper text-ink'
                      : 'text-muted hover:text-ink',
                  )}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1 text-[11px] text-muted">
              <span>Show</span>
              <div className="flex items-center gap-0.5 rounded-md border border-line bg-white p-0.5">
                {PAGE_SIZES.map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => loadPage(1, sz, statusFilter)}
                    className={cn(
                      'rounded px-1.5 py-0.5 font-medium tabular-nums transition-colors',
                      pageSize === sz ? 'bg-ink text-white' : 'text-muted hover:text-ink',
                    )}
                  >
                    {sz}
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : null}
      </div>

      {notice ? (
        <div
          className={cn(
            'shrink-0 rounded-lg border px-3 py-1.5 text-[12px] font-medium',
            notice.kind === 'ok'
              ? 'border-[#b9dfc1] bg-[#edf7ef] text-[#1f6a32]'
              : 'border-red/25 bg-red/[0.06] text-red',
          )}
        >
          {notice.text}
        </div>
      ) : null}

      {tab === 'emails' ? (
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-line bg-white">
          {/* Auto-fitting table container with sticky header & internal vertical scroll */}
          <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto overflow-x-hidden">
            <table className="w-full table-fixed border-collapse text-left">
              <thead className="sticky top-0 z-10 border-b border-line bg-[#faf8f5] text-[10.5px] font-medium text-muted">
                <tr>
                  <th className="w-[15%] px-3 py-2">When</th>
                  <th className="w-[22%] px-2.5 py-2">To</th>
                  <th className="w-[14%] px-2.5 py-2">Outlet</th>
                  <th className="w-[15%] px-2.5 py-2">Type</th>
                  <th className="w-[8%] px-2 py-2">Status</th>
                  <th className="w-[26%] px-3 py-2">Subject / Error</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/65 text-[12px]">
                {loading ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-12 text-center text-muted">
                      {page * pageSize > data.hotLimit
                        ? 'Fetching older logs from Google Sheet…'
                        : 'Loading logs…'}
                    </td>
                  </tr>
                ) : rows.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-12 text-center text-muted">
                      {source === 'sheet' && !sheetConfigured
                        ? 'Google Sheet archive not connected yet. Add GOOGLE_SHEETS_LOGS_URL & GOOGLE_SHEETS_LOGS_SECRET to browse rows beyond 100.'
                        : 'No emails found on this page.'}
                    </td>
                  </tr>
                ) : (
                  rows.map((m) => (
                    <tr key={m.id} className="h-9 bg-white hover:bg-paper/40">
                      <td
                        className="truncate px-3 py-1.5 text-[11.5px] text-muted"
                        title={formatDateTimeIST(m.createdAt)}
                      >
                        {formatDateTimeIST(m.createdAt)}
                      </td>
                      <td className="truncate px-2.5 py-1.5 font-medium text-ink" title={m.toAddress}>
                        {m.toAddress}
                      </td>
                      <td className="truncate px-2.5 py-1.5 text-muted" title={m.restaurantName ?? 'Agency'}>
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
                      <td className="truncate px-2.5 py-1.5 font-mono text-[10.5px] text-muted" title={m.kind}>
                        {m.kind}
                      </td>
                      <td className="truncate px-2 py-1.5">
                        <span
                          className={cn(
                            'text-[11px] font-medium',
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
                      <td
                        className="truncate px-3 py-1.5 text-muted"
                        title={m.error ?? m.subject ?? ''}
                      >
                        {m.error ? <span className="text-red">{m.error}</span> : m.subject ?? '—'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Sticky Pagination Footer */}
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-line bg-[#faf8f5] px-3 py-2 text-[11.5px] text-muted">
            <div className="flex items-center gap-2">
              <span className="tabular-nums">
                {rows.length > 0 ? `Showing ${startRow}–${endRow}` : '0 rows'}
              </span>
              {!sheetConfigured && page * pageSize >= data.hotLimit ? (
                <span className="text-amber-700">· Connect Sheet for 101+</span>
              ) : null}
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={loading || page <= 1}
                onClick={() => loadPage(page - 1, pageSize, statusFilter)}
                className="inline-flex h-7 items-center gap-1 rounded-md border border-line bg-white px-2 text-[11.5px] font-medium text-ink transition-colors hover:border-ink/30 disabled:opacity-40"
              >
                <ChevronLeft className="size-3.5" aria-hidden="true" />
                Prev
              </button>
              <span className="px-1.5 font-medium text-ink tabular-nums">Page {page}</span>
              <button
                type="button"
                disabled={loading || !hasMore}
                onClick={() => loadPage(page + 1, pageSize, statusFilter)}
                className="inline-flex h-7 items-center gap-1 rounded-md border border-line bg-white px-2 text-[11.5px] font-medium text-ink transition-colors hover:border-ink/30 disabled:opacity-40"
              >
                Next
                <ChevronRight className="size-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      ) : tab === 'blockers' ? (
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-line bg-white">
          <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto overflow-x-hidden">
            <table className="w-full table-fixed border-collapse text-left">
              <thead className="sticky top-0 z-10 border-b border-line bg-[#faf8f5] text-[10.5px] font-medium text-muted">
                <tr>
                  <th className="w-[26%] px-4 py-2">Outlet</th>
                  <th className="w-[24%] px-3 py-2">Owner</th>
                  <th className="w-[40%] px-3 py-2">Missing steps</th>
                  <th className="w-[10%] px-4 py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/65 text-[12.5px]">
                {data.blockers.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-10 text-center text-muted">
                      Every outlet is fully set up.
                    </td>
                  </tr>
                ) : (
                  data.blockers.map((b) => (
                    <tr key={b.id} className="h-11 hover:bg-paper/45">
                      <td className="truncate px-4 py-2 font-medium text-ink" title={`${b.name} · ${b.city}`}>
                        {b.name} <span className="text-[11px] font-normal text-muted">· {b.city}</span>
                      </td>
                      <td className="truncate px-3 py-2 text-muted" title={b.ownerEmail ?? ''}>
                        {b.ownerEmail ?? '—'}
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex flex-wrap gap-1">
                          {b.missing.map((item) => (
                            <span
                              key={item}
                              className="rounded bg-amber-50 px-1.5 py-0.5 text-[10.5px] font-medium text-amber-800"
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
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-line bg-white">
          <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto overflow-x-hidden">
            <table className="w-full table-fixed border-collapse text-left">
              <thead className="sticky top-0 z-10 border-b border-line bg-[#faf8f5] text-[10.5px] font-medium text-muted">
                <tr>
                  <th className="w-[20%] px-4 py-2">Unlocked at</th>
                  <th className="w-[26%] px-3 py-2">Admin email</th>
                  <th className="w-[20%] px-3 py-2">Expires</th>
                  <th className="w-[34%] px-4 py-2">Device / Browser</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/65 text-[12px]">
                {data.sessions.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-10 text-center text-muted">
                      No sessions recorded yet.
                    </td>
                  </tr>
                ) : (
                  data.sessions.map((s) => (
                    <tr key={s.id} className="h-10 hover:bg-paper/45">
                      <td className="truncate px-4 py-2 text-muted">{formatDateTimeIST(s.createdAt)}</td>
                      <td className="truncate px-3 py-2 font-medium text-ink" title={s.email}>
                        {s.email}
                      </td>
                      <td className="truncate px-3 py-2 text-muted">{formatDateTimeIST(s.expiresAt)}</td>
                      <td className="truncate px-4 py-2 text-muted" title={s.userAgent ?? ''}>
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
