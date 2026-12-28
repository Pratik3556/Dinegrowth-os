'use client'

import Link from 'next/link'
import { formatInr } from '@/lib/format'
import type { ActiveTableSessionView, OrderWithItems } from '@/lib/services/orders'
import { cn } from '@/lib/utils'

type TableItem = { id: string; label: string; zone: string; seats: number }

export function TableFloorMap({
  tables,
  sessions,
  orders,
  onSelectFreeTable,
}: {
  tables: TableItem[]
  sessions: ActiveTableSessionView[]
  orders: OrderWithItems[]
  onSelectFreeTable?: (label: string) => void
}) {
  if (tables.length === 0) return null

  const sessionByLabel = new Map(sessions.map((s) => [s.tableLabel.toLowerCase(), s]))
  const readySet = new Set(
    orders.filter((o) => o.status === 'ready').map((o) => o.tableLabel.toLowerCase()),
  )

  return (
    <section className="rounded-xl border border-line bg-white p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[14px] font-semibold text-ink">Live Floor Map</h2>
        <div className="flex flex-wrap items-center gap-3 text-[11px] text-muted">
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-full border border-line bg-white" /> Available
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-full bg-amber-400" /> Occupied
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-full bg-[#2a7a3b]" /> Food Ready
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-full bg-red" /> Bill Requested
          </span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6">
        {tables.map((t) => {
          const key = t.label.toLowerCase()
          const session = sessionByLabel.get(key)
          const hasReady = readySet.has(key)
          const state: 'free' | 'occupied' | 'ready' | 'bill' = session
            ? session.status === 'bill_requested'
              ? 'bill'
              : hasReady
                ? 'ready'
                : 'occupied'
            : 'free'

          const cardClass = cn(
            'flex flex-col justify-between rounded-xl border p-3 transition-colors',
            state === 'bill'
              ? 'border-red/40 bg-red/[0.06]'
              : state === 'ready'
                ? 'border-[#b9dfc1] bg-[#edf7ef]'
                : state === 'occupied'
                  ? 'border-amber-300 bg-amber-50'
                  : 'border-line bg-white',
          )

          const inner = (
            <>
              <div className="flex items-center justify-between gap-1">
                <span className="text-[13.5px] font-bold text-ink">{t.label}</span>
                <span className="text-[10.5px] text-muted">{t.seats}s</span>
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
                ) : (
                  <p className="text-[11px] text-muted">Available</p>
                )}
              </div>
            </>
          )

          return session ? (
            <Link key={t.id} href={`/dashboard/tables/${session.id}/bill`} className={cardClass}>
              {inner}
            </Link>
          ) : onSelectFreeTable ? (
            <button
              key={t.id}
              type="button"
              onClick={() => onSelectFreeTable(t.label)}
              className={cn(cardClass, 'text-left hover:border-ink/40')}
            >
              {inner}
            </button>
          ) : (
            <div key={t.id} className={cardClass}>
              {inner}
            </div>
          )
        })}
      </div>
    </section>
  )
}
