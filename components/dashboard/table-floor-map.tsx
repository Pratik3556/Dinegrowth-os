'use client'

import { useState } from 'react'
import Link from 'next/link'
import { RotateCcw, Star } from 'lucide-react'
import { formatInr } from '@/lib/format'
import { toast } from '@/components/ui/toast'
import type { ActiveTableSessionView, OrderWithItems } from '@/lib/services/orders'
import { cn } from '@/lib/utils'

type TableItem = {
  id: string
  label: string
  zone: string
  seats: number
  qrMode?: 'ordering' | 'payment' | 'review'
  qrSource?: 'active_session' | 'bill_attended' | 'post_payment_window' | 'manual_override' | 'default'
  qrReviewSecondsLeft?: number
}

function formatSecsLeft(secs?: number): string {
  if (!secs || secs <= 0) return ''
  const m = Math.floor(secs / 60)
  const s = secs % 60
  return m > 0 ? `${m}m ${String(s).padStart(2, '0')}s` : `${s}s`
}

export function TableFloorMap({
  tables,
  sessions,
  orders,
  compact = false,
  onSelectFreeTable,
  onQrModeChanged,
}: {
  tables: TableItem[]
  sessions: ActiveTableSessionView[]
  orders: OrderWithItems[]
  compact?: boolean
  onSelectFreeTable?: (label: string) => void
  onQrModeChanged?: () => void
}) {
  const [busyLabel, setBusyLabel] = useState<string | null>(null)

  if (tables.length === 0) return null

  const sessionByLabel = new Map(sessions.map((s) => [s.tableLabel.toLowerCase(), s]))
  const readySet = new Set(
    orders.filter((o) => o.status === 'ready').map((o) => o.tableLabel.toLowerCase()),
  )

  async function switchQrMode(label: string, mode: 'review' | 'ordering') {
    setBusyLabel(label)
    try {
      const res = await fetch('/api/tables/qr-mode', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ tableLabel: label, mode }),
      })
      if (!res.ok) {
        const d = (await res.json().catch(() => ({}))) as { error?: string }
        toast.error(d.error ?? 'Could not update table QR mode.')
        return
      }
      toast.success(
        mode === 'review'
          ? `Table ${label} QR switched to Review.`
          : `Table ${label} QR reset to Ordering.`,
      )
      onQrModeChanged?.()
    } catch {
      toast.error('Network error.')
    } finally {
      setBusyLabel(null)
    }
  }

  return (
    <section className={cn('rounded-xl border border-line bg-white', compact ? 'p-3' : 'p-3.5')}>
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[13px] font-semibold text-ink">Floor Map ({tables.length})</h2>
        <div className="flex flex-wrap items-center gap-2 text-[10px] text-muted">
          <span className="inline-flex items-center gap-1">
            <span className="size-2 rounded-full border border-line bg-white" /> Free
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="size-2 rounded-full bg-amber-400" /> Busy
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="size-2 rounded-full bg-[#2a7a3b]" /> Ready
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="size-2 rounded-full bg-red" /> Bill
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="size-2 rounded-full bg-[#1f4d80]" /> Review
          </span>
        </div>
      </div>

      <div
        className={cn(
          'grid gap-2',
          compact
            ? 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3'
            : 'grid-cols-2 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6',
        )}
      >
        {tables.map((t) => {
          const key = t.label.toLowerCase()
          const session = sessionByLabel.get(key)
          const hasReady = readySet.has(key)
          const inReview = !session && t.qrMode === 'review'
          const state: 'free' | 'occupied' | 'ready' | 'bill' | 'review' = session
            ? session.status === 'bill_requested'
              ? 'bill'
              : hasReady
                ? 'ready'
                : 'occupied'
            : inReview
              ? 'review'
              : 'free'

          const cardClass = cn(
            'flex flex-col justify-between rounded-xl border p-3 transition-colors',
            state === 'bill'
              ? 'border-red/40 bg-red/[0.06]'
              : state === 'ready'
                ? 'border-[#b9dfc1] bg-[#edf7ef]'
                : state === 'occupied'
                  ? 'border-amber-300 bg-amber-50'
                  : state === 'review'
                    ? 'border-[#b7cde8] bg-[#eef4fb]'
                    : 'border-line bg-white',
          )

          const inner = (
            <>
              <div className="flex items-center justify-between gap-1">
                <span className="text-[13.5px] font-bold text-ink">{t.label}</span>
                <span className="text-[10.5px] text-muted">{t.seats} seats</span>
              </div>
              <div className="mt-2">
                {session ? (
                  <>
                    <p className="text-[12px] font-semibold tabular-nums text-ink">
                      {formatInr(session.totalInr)}
                    </p>
                    <p
                      className={cn(
                        'truncate text-[10.5px] font-medium',
                        state === 'bill'
                          ? 'text-red'
                          : state === 'ready'
                            ? 'text-[#1f6a32]'
                            : 'text-amber-800',
                      )}
                    >
                      {state === 'bill'
                        ? 'Bill requested'
                        : state === 'ready'
                          ? 'Food ready!'
                          : session.guestName || 'Occupied'}
                    </p>
                  </>
                ) : inReview ? (
                  <p className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-[#1f4d80]">
                    <Star className="size-3" />
                    Review QR
                    {t.qrSource === 'post_payment_window' && t.qrReviewSecondsLeft
                      ? ` · ${formatSecsLeft(t.qrReviewSecondsLeft)}`
                      : ''}
                  </p>
                ) : (
                  <p className="text-[11px] text-muted">Available</p>
                )}
              </div>
            </>
          )

          if (session) {
            return (
              <Link key={t.id} href={`/dashboard/tables/${session.id}/bill`} className={cardClass}>
                {inner}
              </Link>
            )
          }

          return (
            <div key={t.id} className={cardClass}>
              {onSelectFreeTable ? (
                <button
                  type="button"
                  onClick={() => onSelectFreeTable(t.label)}
                  className="text-left"
                >
                  {inner}
                </button>
              ) : (
                inner
              )}
              {inReview ? (
                <button
                  type="button"
                  disabled={busyLabel === t.label}
                  onClick={() => void switchQrMode(t.label, 'ordering')}
                  className="mt-2 inline-flex h-7 w-full items-center justify-center gap-1 rounded-md border border-[#b7cde8] bg-white px-2 text-[10.5px] font-semibold text-[#1f4d80] hover:border-[#1f4d80] disabled:opacity-50"
                >
                  <RotateCcw className="size-2.5" />
                  {busyLabel === t.label ? 'Resetting…' : 'Reset QR'}
                </button>
              ) : (
                <button
                  type="button"
                  disabled={busyLabel === t.label}
                  onClick={() => void switchQrMode(t.label, 'review')}
                  className="mt-2 inline-flex h-7 w-full items-center justify-center gap-1 rounded-md border border-line bg-paper/60 px-2 text-[10.5px] font-medium text-muted hover:border-ink/30 hover:text-ink disabled:opacity-50"
                >
                  <Star className="size-2.5" />
                  {busyLabel === t.label ? 'Updating…' : 'Review QR'}
                </button>
              )}
            </div>
          )
        })}
      </div>
    </section>
  )
}
