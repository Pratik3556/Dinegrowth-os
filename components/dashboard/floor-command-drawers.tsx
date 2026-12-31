'use client'

import { useMemo, useState } from 'react'
import {
  Activity,
  Bell,
  Check,
  CheckCircle2,
  ChefHat,
  Clock,
  Minus,
  PackageX,
  Plus,
  Search,
  ShoppingBag,
  Sparkles,
  X,
} from 'lucide-react'
import { Modal } from '@/components/ui/modal'
import { SelectMenu } from '@/components/ui/select-menu'
import type { KitchenStation, ModifierGroup, SelectedModifier } from '@/lib/db/schema'
import type { CanvasServiceRequest, CanvasTable } from '@/components/dashboard/floor-3d-canvas'
import type { OrderWithItems } from '@/lib/services/orders'
import { formatInr } from '@/lib/format'
import { cn } from '@/lib/utils'

export type FloorMenuItem = {
  id: string
  name: string
  priceInr: number
  diet: string
  isAvailable: boolean
  categoryName: string
  modifierGroups?: ModifierGroup[]
  dailyStock: number | null
  stockRemaining: number | null
}

const STATIONS: Array<{ id: 'all' | KitchenStation; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'kitchen', label: 'Kitchen' },
  { id: 'tandoor', label: 'Tandoor' },
  { id: 'bar', label: 'Bar' },
  { id: 'bakery', label: 'Bakery' },
  { id: 'dessert', label: 'Dessert' },
]

const REQUEST_LABELS: Record<string, { label: string; icon: string }> = {
  call_waiter: { label: 'Calling waiter', icon: '🙋' },
  water: { label: 'Needs water', icon: '💧' },
  bill: { label: 'Requested bill', icon: '🧾' },
  assistance: { label: 'Needs assistance', icon: '🛎️' },
}

export const FLOOR_CANCEL_REASONS = [
  { value: 'Guest changed mind', label: 'Guest changed mind' },
  { value: 'Wrong item ordered', label: 'Wrong item ordered' },
  { value: 'Dish out of stock', label: 'Dish out of stock' },
  { value: 'Duplicate order', label: 'Duplicate order' },
  { value: 'Guest requested modification', label: 'Guest requested modification' },
  { value: 'Long wait time', label: 'Long wait time' },
  { value: 'Guest left table', label: 'Guest left table' },
  { value: 'Test / accidental order', label: 'Test / accidental order' },
  { value: 'Other', label: 'Other (specify below)' },
]

export const PAYMENT_METHOD_OPTIONS = [
  { value: 'upi', label: 'UPI' },
  { value: 'cash', label: 'Cash' },
  { value: 'card', label: 'Card' },
  { value: 'other', label: 'Other' },
]

function elapsedMins(iso: string): number {
  return Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60_000))
}

function relTime(iso: string): string {
  const m = elapsedMins(iso)
  if (m === 0) return 'just now'
  if (m < 60) return `${m}m ago`
  return `${Math.floor(m / 60)}h ${m % 60}m ago`
}

export function FloorKitchenDrawer({
  orders,
  stock,
  busyOrderId,
  onClose,
  onUpdateOrder,
  onToggleStock,
  onAdjustStock,
}: {
  orders: OrderWithItems[]
  stock: FloorMenuItem[]
  busyOrderId: string | null
  onClose: () => void
  onUpdateOrder: (orderId: string, body: Record<string, unknown>) => Promise<void>
  onToggleStock: (itemId: string, nextVal: boolean) => Promise<void>
  onAdjustStock: (itemId: string, nextQty: number) => Promise<void>
}) {
  const [tab, setTab] = useState<'tickets' | 'stock'>('tickets')
  const [station, setStation] = useState<'all' | KitchenStation>('all')
  const [stockSearch, setStockSearch] = useState('')

  const filterItems = (o: OrderWithItems) =>
    station === 'all' ? o.items : o.items.filter((i) => i.station === station)

  const queued = orders.filter(
    (o) => (o.status === 'sent_to_kitchen' || o.status === 'approved') && filterItems(o).length > 0,
  )
  const preparing = orders.filter((o) => o.status === 'preparing' && filterItems(o).length > 0)
  const ready = orders.filter((o) => o.status === 'ready' && filterItems(o).length > 0)

  const filteredStock = useMemo(() => {
    const q = stockSearch.trim().toLowerCase()
    return q
      ? stock.filter((s) => s.name.toLowerCase().includes(q) || s.categoryName.toLowerCase().includes(q))
      : stock
  }, [stock, stockSearch])

  const soldOutCount = stock.filter((s) => !s.isAvailable).length

  function TicketBlock({ order, tone }: { order: OrderWithItems; tone: 'queued' | 'prep' | 'ready' }) {
    const mins = elapsedMins(order.verifiedAt ?? order.createdAt)
    const timerClass =
      mins >= 20
        ? 'bg-[#fbf3f4] text-[#9b2c35] border-[#e8cdd0]'
        : mins >= 10
          ? 'bg-[#fbf7f2] text-[#9a5c1f] border-[#e6d6c3]'
          : 'bg-[#f3f8f2] text-[#1f6a32] border-[#cde0cc]'

    const lines = filterItems(order)

    return (
      <div
        className={cn(
          'rounded-xl border bg-paper p-2.5',
          tone === 'ready'
            ? 'border-[#b9dfc1]'
            : tone === 'prep'
              ? 'border-[#e6d6c3]'
              : 'border-line',
        )}
      >
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="font-mono text-[13px] font-bold text-ink">Table {order.tableLabel}</p>
            <p className="font-mono text-[10px] text-muted">{order.orderNumber}</p>
          </div>
          <span className={cn('rounded-full border px-2 py-0.5 font-mono text-[10px] font-bold', timerClass)}>
            {mins}m
          </span>
        </div>

        <ul className="mt-2 space-y-1">
          {lines.map((it) => (
            <li key={it.id} className="text-[11.5px]">
              <label className="flex cursor-pointer items-start gap-1.5">
                <input
                  type="checkbox"
                  checked={it.prepared}
                  onChange={(e) =>
                    void onUpdateOrder(order.id, { toggleItemId: it.id, prepared: e.target.checked })
                  }
                  className="mt-0.5 size-3.5 accent-[#1f6a32]"
                />
                <span className={cn('leading-snug', it.prepared ? 'text-muted line-through' : 'text-ink')}>
                  <strong>{it.quantity}×</strong> {it.nameSnapshot}
                  {it.isJain ? (
                    <span className="ml-1 rounded bg-[#eef6ec] px-1 text-[9.5px] font-semibold text-[#1f6a32]">
                      Jain
                    </span>
                  ) : null}
                </span>
              </label>
              {it.selectedModifiers && it.selectedModifiers.length > 0 ? (
                <p className="pl-5 text-[10px] text-muted">
                  {it.selectedModifiers.map((m) => m.option).join(', ')}
                </p>
              ) : null}
              {it.notes ? <p className="pl-5 text-[10px] italic text-[#9a5c1f]">Note: {it.notes}</p> : null}
            </li>
          ))}
        </ul>

        <div className="mt-2.5 flex gap-1.5">
          {tone === 'queued' ? (
            <button
              type="button"
              disabled={busyOrderId === order.id}
              onClick={() => void onUpdateOrder(order.id, { status: 'preparing' })}
              className="h-7 flex-1 rounded-lg bg-[#d97706] px-2 text-[11px] font-semibold text-white hover:opacity-95 disabled:opacity-50"
            >
              Start preparing
            </button>
          ) : null}
          {tone === 'prep' ? (
            <button
              type="button"
              disabled={busyOrderId === order.id}
              onClick={() => void onUpdateOrder(order.id, { status: 'ready' })}
              className="h-7 flex-1 rounded-lg bg-[#1f6a32] px-2 text-[11px] font-semibold text-white hover:opacity-95 disabled:opacity-50"
            >
              Mark ready
            </button>
          ) : null}
          {tone === 'ready' ? (
            <button
              type="button"
              disabled={busyOrderId === order.id}
              onClick={() => void onUpdateOrder(order.id, { status: 'served' })}
              className="h-7 flex-1 rounded-lg bg-ink px-2 text-[11px] font-semibold text-paper hover:opacity-95 disabled:opacity-50"
            >
              Mark served
            </button>
          ) : null}
        </div>
      </div>
    )
  }

  return (
    <aside className="absolute bottom-3 left-3 top-3 z-20 flex w-[320px] max-w-[calc(100%-24px)] flex-col overflow-hidden rounded-2xl border border-line bg-white/95 shadow-2xl backdrop-blur-md">
      <div className="flex items-center justify-between gap-2 border-b border-line px-3.5 py-2.5">
        <div className="flex items-center gap-2">
          <span className="flex size-7 items-center justify-center rounded-lg bg-red/[0.1] text-red">
            <ChefHat className="size-4" />
          </span>
          <div>
            <h2 className="text-[13.5px] font-semibold text-ink leading-tight">Live Kitchen Pass</h2>
            <p className="text-[10.5px] text-muted">
              {queued.length} queued · {preparing.length} cooking · {ready.length} ready
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex size-7 items-center justify-center rounded-md border border-line text-muted hover:text-ink"
        >
          <X className="size-3.5" />
        </button>
      </div>

      {/* Tabs: Tickets / 86 Stock */}
      <div className="grid grid-cols-2 gap-1 border-b border-line bg-paper p-1.5">
        <button
          type="button"
          onClick={() => setTab('tickets')}
          className={cn(
            'h-7 rounded-lg text-[11.5px] font-semibold transition-colors',
            tab === 'tickets' ? 'bg-white text-ink shadow-xs' : 'text-muted hover:text-ink',
          )}
        >
          Tickets ({queued.length + preparing.length + ready.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('stock')}
          className={cn(
            'h-7 rounded-lg text-[11.5px] font-semibold transition-colors',
            tab === 'stock' ? 'bg-white text-ink shadow-xs' : 'text-muted hover:text-ink',
          )}
        >
          <PackageX className="mr-1 inline size-3" />
          86 Stock {soldOutCount > 0 ? `(${soldOutCount})` : ''}
        </button>
      </div>

      {tab === 'tickets' ? (
        <>
          <div className="no-scrollbar flex gap-1 overflow-x-auto border-b border-line px-3 py-2">
            {STATIONS.map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => setStation(st.id)}
                className={cn(
                  'shrink-0 rounded-full border px-2.5 py-0.5 text-[10.5px] font-semibold transition-colors',
                  station === st.id
                    ? 'border-ink bg-ink text-paper'
                    : 'border-line bg-white text-muted hover:text-ink',
                )}
              >
                {st.label}
              </button>
            ))}
          </div>

          <div className="no-scrollbar flex-1 space-y-3 overflow-y-auto p-3">
            {ready.length > 0 ? (
              <section className="space-y-1.5">
                <p className="text-[10px] font-bold uppercase tracking-[0.08em] text-[#1f6a32]">
                  Ready for pickup ({ready.length})
                </p>
                {ready.map((o) => (
                  <TicketBlock key={o.id} order={o} tone="ready" />
                ))}
              </section>
            ) : null}

            {queued.length > 0 ? (
              <section className="space-y-1.5">
                <p className="text-[10px] font-bold uppercase tracking-[0.08em] text-[#ea580c]">
                  Queued ({queued.length})
                </p>
                {queued.map((o) => (
                  <TicketBlock key={o.id} order={o} tone="queued" />
                ))}
              </section>
            ) : null}

            {preparing.length > 0 ? (
              <section className="space-y-1.5">
                <p className="text-[10px] font-bold uppercase tracking-[0.08em] text-[#9a5c1f]">
                  Preparing ({preparing.length})
                </p>
                {preparing.map((o) => (
                  <TicketBlock key={o.id} order={o} tone="prep" />
                ))}
              </section>
            ) : null}

            {queued.length + preparing.length + ready.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-center text-muted">
                <ChefHat className="mb-2 size-7 opacity-40" />
                <p className="text-[12.5px] font-medium text-ink">Pass is clear</p>
                <p className="mt-0.5 text-[11px]">New kitchen tickets will pop up here live.</p>
              </div>
            ) : null}
          </div>
        </>
      ) : (
        <div className="flex flex-1 flex-col overflow-hidden">
          <div className="border-b border-line p-2.5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted" />
              <input
                value={stockSearch}
                onChange={(e) => setStockSearch(e.target.value)}
                placeholder="Search dish…"
                className="dg-input py-1.5 pl-8 text-[12px]"
              />
            </div>
          </div>
          <div className="no-scrollbar flex-1 divide-y divide-line overflow-y-auto px-3">
            {filteredStock.map((item) => (
              <div key={item.id} className="flex items-center justify-between gap-2 py-2.5">
                <div className="min-w-0">
                  <p className={cn('truncate text-[12px] font-medium', !item.isAvailable ? 'text-muted line-through' : 'text-ink')}>
                    {item.name}
                  </p>
                  <p className="text-[10px] text-muted">{item.categoryName}</p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  {item.stockRemaining !== null ? (
                    <div className="flex items-center rounded-md border border-line bg-paper">
                      <button
                        type="button"
                        onClick={() => void onAdjustStock(item.id, item.stockRemaining! - 1)}
                        className="px-1.5 py-0.5 text-muted hover:text-ink"
                      >
                        <Minus className="size-3" />
                      </button>
                      <span className="min-w-[20px] text-center font-mono text-[10.5px] font-bold text-ink">
                        {item.stockRemaining}
                      </span>
                      <button
                        type="button"
                        onClick={() => void onAdjustStock(item.id, item.stockRemaining! + 1)}
                        className="px-1.5 py-0.5 text-muted hover:text-ink"
                      >
                        <Plus className="size-3" />
                      </button>
                    </div>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => void onToggleStock(item.id, !item.isAvailable)}
                    className={cn(
                      'rounded-full border px-2 py-0.5 text-[10px] font-semibold',
                      item.isAvailable
                        ? 'border-line bg-white text-muted hover:border-red hover:text-red'
                        : 'border-[#cde0cc] bg-[#edf7ef] text-[#1f6a32]',
                    )}
                  >
                    {item.isAvailable ? '86' : 'Restore'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </aside>
  )
}

export function FloorActivityDrawer({
  orders,
  serviceRequests,
  busyId,
  topOffsetClass = 'top-3',
  onClose,
  onApproveOrder,
  onOpenCancel,
  onServeOrder,
  onResolveRequest,
  onSelectTableLabel,
}: {
  orders: OrderWithItems[]
  serviceRequests: CanvasServiceRequest[]
  busyId: string | null
  topOffsetClass?: string
  onClose: () => void
  onApproveOrder: (orderId: string) => Promise<void>
  onOpenCancel: (order: OrderWithItems) => void
  onServeOrder: (orderId: string) => Promise<void>
  onResolveRequest: (requestId: string) => Promise<void>
  onSelectTableLabel: (label: string) => void
}) {
  const pendingOrders = orders.filter((o) => o.status === 'pending_verification')
  const readyOrders = orders.filter((o) => o.status === 'ready')

  // Synthesize chronological live activity feed purely from existing live orders & service pings!
  const feed = useMemo(() => {
    const events: Array<{ id: string; time: string; tableLabel: string; badge: string; tone: string; text: string }> = []
    for (const r of serviceRequests) {
      const meta = REQUEST_LABELS[r.type] ?? { label: r.type, icon: '🔔' }
      events.push({
        id: `req-${r.id}`,
        time: r.createdAt,
        tableLabel: r.tableLabel,
        badge: `${meta.icon} Ping`,
        tone: 'text-[#b42334]',
        text: `${meta.label}${r.note ? ` · ${r.note}` : ''}`,
      })
    }
    for (const o of orders.slice(0, 28)) {
      if (o.servedAt) {
        events.push({
          id: `${o.id}-served`,
          time: o.servedAt,
          tableLabel: o.tableLabel,
          badge: 'Served',
          tone: 'text-[#1f6a32]',
          text: `${o.orderNumber} delivered to Table ${o.tableLabel}`,
        })
      } else if (o.readyAt) {
        events.push({
          id: `${o.id}-ready`,
          time: o.readyAt,
          tableLabel: o.tableLabel,
          badge: 'Ready',
          tone: 'text-[#16a34a]',
          text: `${o.orderNumber} ready at kitchen pass`,
        })
      } else if (o.kitchenStartedAt) {
        events.push({
          id: `${o.id}-prep`,
          time: o.kitchenStartedAt,
          tableLabel: o.tableLabel,
          badge: 'Cooking',
          tone: 'text-[#9a5c1f]',
          text: `${o.orderNumber} started preparing`,
        })
      } else if (o.verifiedAt) {
        events.push({
          id: `${o.id}-ver`,
          time: o.verifiedAt,
          tableLabel: o.tableLabel,
          badge: 'Kitchen',
          tone: 'text-[#ea580c]',
          text: `${o.orderNumber} sent to kitchen (${o.items.length} items)`,
        })
      } else if (o.status === 'cancelled') {
        events.push({
          id: `${o.id}-can`,
          time: o.createdAt,
          tableLabel: o.tableLabel,
          badge: 'Cancelled',
          tone: 'text-[#9b2c35]',
          text: `${o.orderNumber} was cancelled`,
        })
      } else {
        events.push({
          id: `${o.id}-new`,
          time: o.createdAt,
          tableLabel: o.tableLabel,
          badge: 'New QR',
          tone: 'text-[#d97706]',
          text: `${o.orderNumber} waiting confirmation (${formatInr(o.totalInr)})`,
        })
      }
    }
    return events.sort((a, b) => new Date(b.time).getTime() - new Date(a.time).getTime()).slice(0, 30)
  }, [orders, serviceRequests])

  const urgentTotal = serviceRequests.length + pendingOrders.length + readyOrders.length

  return (
    <aside className={cn('absolute bottom-3 right-3 z-20 flex w-[310px] max-w-[calc(100%-24px)] flex-col overflow-hidden rounded-2xl border border-line bg-white/95 shadow-2xl backdrop-blur-md', topOffsetClass)}>
      <div className="flex items-center justify-between gap-2 border-b border-line px-3.5 py-2.5">
        <div className="flex items-center gap-2">
          <span className="flex size-7 items-center justify-center rounded-lg bg-[#fbf7f2] text-[#9a5c1f]">
            <Activity className="size-4" />
          </span>
          <div>
            <h2 className="text-[13.5px] font-semibold text-ink leading-tight">Live Floor Feed</h2>
            <p className="text-[10.5px] text-muted">
              {urgentTotal > 0 ? `${urgentTotal} urgent action${urgentTotal === 1 ? '' : 's'}` : 'All caught up'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex size-7 items-center justify-center rounded-md border border-line text-muted hover:text-ink"
        >
          <X className="size-3.5" />
        </button>
      </div>

      <div className="no-scrollbar flex-1 space-y-3 overflow-y-auto p-3">
        {/* Urgent Ready Pickups */}
        {readyOrders.length > 0 ? (
          <section className="space-y-1.5">
            <p className="text-[10px] font-bold uppercase tracking-[0.08em] text-[#1f6a32]">
              Ready to serve ({readyOrders.length})
            </p>
            {readyOrders.map((o) => (
              <div key={o.id} className="flex items-center justify-between gap-2 rounded-xl border border-[#b9dfc1] bg-[#edf7ef] px-3 py-2">
                <button
                  type="button"
                  onClick={() => onSelectTableLabel(o.tableLabel)}
                  className="text-left"
                >
                  <p className="font-mono text-[12px] font-bold text-[#1f6a32]">Table {o.tableLabel}</p>
                  <p className="text-[10.5px] text-muted">{o.orderNumber} · {o.items.length} items</p>
                </button>
                <button
                  type="button"
                  disabled={busyId === o.id}
                  onClick={() => void onServeOrder(o.id)}
                  className="h-7 rounded-lg bg-[#1f6a32] px-2.5 text-[11px] font-semibold text-white"
                >
                  Served
                </button>
              </div>
            ))}
          </section>
        ) : null}

        {/* Service Pings */}
        {serviceRequests.length > 0 ? (
          <section className="space-y-1.5">
            <p className="text-[10px] font-bold uppercase tracking-[0.08em] text-[#b42334]">
              Guest pings ({serviceRequests.length})
            </p>
            {serviceRequests.map((r) => {
              const meta = REQUEST_LABELS[r.type] ?? { label: r.type, icon: '🔔' }
              return (
                <div key={r.id} className="flex items-center justify-between gap-2 rounded-xl border border-pink-line bg-pink px-3 py-2">
                  <button
                    type="button"
                    onClick={() => onSelectTableLabel(r.tableLabel)}
                    className="text-left"
                  >
                    <p className="font-mono text-[12px] font-bold text-ink">
                      {meta.icon} Table {r.tableLabel}
                    </p>
                    <p className="text-[10.5px] text-muted">
                      {meta.label} · {relTime(r.createdAt)}
                    </p>
                  </button>
                  <button
                    type="button"
                    disabled={busyId === r.id}
                    onClick={() => void onResolveRequest(r.id)}
                    className="h-7 rounded-lg bg-ink px-2.5 text-[11px] font-semibold text-paper"
                  >
                    Done
                  </button>
                </div>
              )
            })}
          </section>
        ) : null}

        {/* Pending QR Verifications */}
        {pendingOrders.length > 0 ? (
          <section className="space-y-1.5">
            <p className="text-[10px] font-bold uppercase tracking-[0.08em] text-[#9a5c1f]">
              Confirm orders ({pendingOrders.length})
            </p>
            {pendingOrders.map((o) => (
              <div key={o.id} className="rounded-xl border border-[#e6d6c3] bg-[#fbf7f2] p-2.5">
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => onSelectTableLabel(o.tableLabel)}
                    className="font-mono text-[12px] font-bold text-ink hover:underline"
                  >
                    Table {o.tableLabel} · {formatInr(o.totalInr)}
                  </button>
                  <span className="text-[10px] text-muted">{relTime(o.createdAt)}</span>
                </div>
                <p className="mt-1 text-[10.5px] text-muted">
                  {o.items.map((i) => `${i.quantity}× ${i.nameSnapshot}`).join(', ')}
                </p>
                <div className="mt-2 grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    disabled={busyId === o.id}
                    onClick={() => void onApproveOrder(o.id)}
                    className="h-7 rounded-lg bg-[#1f6a32] text-[10.5px] font-semibold text-white"
                  >
                    Approve → Kitchen
                  </button>
                  <button
                    type="button"
                    disabled={busyId === o.id}
                    onClick={() => onOpenCancel(o)}
                    className="h-7 rounded-lg border border-line bg-white text-[10.5px] font-semibold text-red hover:border-red"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ))}
          </section>
        ) : null}

        {/* Live Chronological Activity Feed */}
        <section className="space-y-1.5 pt-1">
          <p className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-[0.08em] text-muted">
            <Clock className="size-3" /> Recent activity
          </p>
          {feed.length === 0 ? (
            <p className="rounded-xl border border-line bg-paper p-3 text-center text-[11.5px] text-muted">
              Floor activity will stream here as orders flow in.
            </p>
          ) : (
            <div className="divide-y divide-line rounded-xl border border-line bg-paper">
              {feed.map((ev) => (
                <button
                  key={ev.id}
                  type="button"
                  onClick={() => onSelectTableLabel(ev.tableLabel)}
                  className="flex w-full items-start justify-between gap-2 px-2.5 py-2 text-left transition-colors hover:bg-white/70"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className={cn('text-[10px] font-bold uppercase', ev.tone)}>{ev.badge}</span>
                      <span className="font-mono text-[10px] text-muted">T:{ev.tableLabel}</span>
                    </div>
                    <p className="truncate text-[11px] text-ink">{ev.text}</p>
                  </div>
                  <span className="shrink-0 text-[9.5px] text-muted">{relTime(ev.time)}</span>
                </button>
              ))}
            </div>
          )}
        </section>
      </div>
    </aside>
  )
}

export function FloorOrderModal({
  tables,
  defaultTableLabel,
  menuItems,
  onClose,
  onCreated,
}: {
  tables: CanvasTable[]
  defaultTableLabel: string
  menuItems: FloorMenuItem[]
  onClose: () => void
  onCreated: () => Promise<void>
}) {
  const [tableLabel, setTableLabel] = useState(defaultTableLabel)
  const [guestName, setGuestName] = useState('')
  const [orderNote, setOrderNote] = useState('')
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('All')
  const [cart, setCart] = useState<Record<string, { qty: number; isJain: boolean; mods: SelectedModifier[] }>>({})
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  // Sync default table when reopened for a specific table
  const currentTable = tableLabel || defaultTableLabel || tables[0]?.label || ''

  const categories = useMemo(
    () => ['All', ...Array.from(new Set(menuItems.map((m) => m.categoryName)))],
    [menuItems],
  )

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase()
    return menuItems.filter((m) => {
      if (category !== 'All' && m.categoryName !== category) return false
      if (!q) return true
      return m.name.toLowerCase().includes(q) || m.categoryName.toLowerCase().includes(q)
    })
  }, [menuItems, search, category])

  const cartEntries = Object.entries(cart).filter(([, v]) => v.qty > 0)
  const itemById = useMemo(() => new Map(menuItems.map((m) => [m.id, m])), [menuItems])

  const subtotalInr = cartEntries.reduce((sum, [id, entry]) => {
    const item = itemById.get(id)
    if (!item) return sum
    const modSum = entry.mods.reduce((s, m) => s + m.priceInr, 0)
    return sum + (item.priceInr + modSum) * entry.qty
  }, 0)

  function bumpQty(id: string, delta: number) {
    setCart((prev) => {
      const cur = prev[id] ?? { qty: 0, isJain: false, mods: [] }
      const nextQty = Math.max(0, cur.qty + delta)
      if (nextQty === 0) {
        const copy = { ...prev }
        delete copy[id]
        return copy
      }
      return { ...prev, [id]: { ...cur, qty: nextQty } }
    })
  }

  function toggleJain(id: string) {
    setCart((prev) => {
      const cur = prev[id]
      if (!cur) return prev
      return { ...prev, [id]: { ...cur, isJain: !cur.isJain } }
    })
  }

  function toggleMod(itemId: string, group: ModifierGroup, opt: { name: string; priceInr: number }) {
    setCart((prev) => {
      const cur = prev[itemId] ?? { qty: 1, isJain: false, mods: [] }
      const exists = cur.mods.some((m) => m.group === group.name && m.option === opt.name)
      const nextMods = group.multi
        ? exists
          ? cur.mods.filter((m) => !(m.group === group.name && m.option === opt.name))
          : [...cur.mods, { group: group.name, option: opt.name, priceInr: opt.priceInr }]
        : exists
          ? cur.mods.filter((m) => m.group !== group.name)
          : [...cur.mods.filter((m) => m.group !== group.name), { group: group.name, option: opt.name, priceInr: opt.priceInr }]
      return { ...prev, [itemId]: { ...cur, qty: Math.max(1, cur.qty), mods: nextMods } }
    })
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!currentTable.trim()) {
      setError('Please pick a table.')
      return
    }
    if (cartEntries.length === 0) {
      setError('Add at least one dish to the order.')
      return
    }
    setSubmitting(true)
    setError('')
    try {
      const idempotencyKey =
        typeof crypto !== 'undefined' && 'randomUUID' in crypto
          ? crypto.randomUUID()
          : `flr-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'Idempotency-Key': idempotencyKey,
        },
        body: JSON.stringify({
          tableLabel: currentTable.trim(),
          guestName: guestName.trim() || undefined,
          notes: orderNote.trim() || undefined,
          items: cartEntries.map(([menuItemId, entry]) => ({
            menuItemId,
            quantity: entry.qty,
            isJain: entry.isJain,
            selectedModifiers: entry.mods,
          })),
        }),
      })
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string }
      if (!res.ok || !json.ok) {
        setError(json.error ?? 'Could not place order.')
        return
      }
      setCart({})
      setGuestName('')
      setOrderNote('')
      setSearch('')
      await onCreated()
      onClose()
    } catch {
      setError('Network error while sending order.')
    } finally {
      setSubmitting(false)
    }
  }

  const tableOptions = tables.map((t) => ({
    value: t.label,
    label: `Table ${t.label} (${t.zone} · ${t.seats}s)`,
  }))

  return (
    <Modal
      onClose={onClose}
      title="New Floor Order"
      subtitle="Sent straight to the kitchen pass and tracked live on the 3D floor."
      widthClass="max-w-2xl"
    >
      <form onSubmit={submit} className="grid gap-3.5">
        <div className="grid gap-2.5 sm:grid-cols-2">
          <div className="grid gap-1">
            <span className="text-[11.5px] font-semibold text-ink">Table *</span>
            <SelectMenu
              key={currentTable}
              defaultValue={currentTable}
              onChange={setTableLabel}
              options={tableOptions}
              placeholder="Choose table…"
              className="w-full"
            />
          </div>
          <label className="grid gap-1">
            <span className="text-[11.5px] font-semibold text-ink">Guest name (optional)</span>
            <input
              className="dg-input"
              value={guestName}
              onChange={(e) => setGuestName(e.target.value)}
              placeholder="e.g. Rohan"
            />
          </label>
        </div>

        {/* Search + Category Pills */}
        <div className="grid gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search dishes or categories…"
              className="dg-input pl-9"
            />
          </div>
          <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={cn(
                  'shrink-0 rounded-full border px-3 py-1 text-[11px] font-semibold transition-colors',
                  category === cat
                    ? 'border-ink bg-ink text-paper'
                    : 'border-line bg-white text-muted hover:text-ink',
                )}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {/* Menu List */}
        <div className="no-scrollbar max-h-[280px] divide-y divide-line overflow-y-auto rounded-xl border border-line bg-paper">
          {filteredItems.map((item) => {
            const entry = cart[item.id]
            const qty = entry?.qty ?? 0
            return (
              <div key={item.id} className="px-3 py-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={cn(
                          'inline-block size-2 rounded-full',
                          item.diet === 'non_veg' ? 'bg-[#b42334]' : 'bg-[#1f6a32]',
                        )}
                      />
                      <p className={cn('truncate text-[12.5px] font-medium', !item.isAvailable ? 'text-muted line-through' : 'text-ink')}>
                        {item.name}
                      </p>
                      {!item.isAvailable ? (
                        <span className="rounded bg-red/[0.08] px-1.5 py-0.5 text-[9.5px] font-semibold text-red">
                          Sold out
                        </span>
                      ) : null}
                    </div>
                    <p className="text-[11px] font-mono text-muted">{formatInr(item.priceInr)} · {item.categoryName}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {qty > 0 ? (
                      <>
                        <button
                          type="button"
                          onClick={() => toggleJain(item.id)}
                          className={cn(
                            'rounded-md border px-1.5 py-1 text-[10px] font-semibold',
                            entry?.isJain ? 'border-[#1f6a32] bg-[#edf7ef] text-[#1f6a32]' : 'border-line bg-white text-muted',
                          )}
                        >
                          Jain
                        </button>
                        <div className="flex items-center rounded-lg border border-line bg-white">
                          <button type="button" onClick={() => bumpQty(item.id, -1)} className="px-2 py-1 text-ink">
                            <Minus className="size-3" />
                          </button>
                          <span className="min-w-[22px] text-center font-mono text-[12px] font-bold text-ink">{qty}</span>
                          <button type="button" onClick={() => bumpQty(item.id, 1)} className="px-2 py-1 text-ink">
                            <Plus className="size-3" />
                          </button>
                        </div>
                      </>
                    ) : (
                      <button
                        type="button"
                        disabled={!item.isAvailable}
                        onClick={() => bumpQty(item.id, 1)}
                        className="h-7 rounded-lg border border-line bg-white px-3 text-[11px] font-semibold text-ink hover:border-ink disabled:opacity-40"
                      >
                        + Add
                      </button>
                    )}
                  </div>
                </div>

                {qty > 0 && item.modifierGroups && item.modifierGroups.length > 0 ? (
                  <div className="mt-2 flex flex-wrap gap-1.5 pl-3">
                    {item.modifierGroups.map((grp) =>
                      grp.options.map((opt) => {
                        const selected = entry?.mods.some((m) => m.group === grp.name && m.option === opt.name)
                        return (
                          <button
                            key={`${grp.name}-${opt.name}`}
                            type="button"
                            onClick={() => toggleMod(item.id, grp, opt)}
                            className={cn(
                              'rounded-full border px-2 py-0.5 text-[10px] font-medium transition-colors',
                              selected
                                ? 'border-ink bg-ink text-paper'
                                : 'border-line bg-white text-muted hover:text-ink',
                            )}
                          >
                            {opt.name} {opt.priceInr > 0 ? `+₹${opt.priceInr}` : ''}
                          </button>
                        )
                      }),
                    )}
                  </div>
                ) : null}
              </div>
            )
          })}
          {filteredItems.length === 0 ? (
            <p className="py-8 text-center text-[12px] text-muted">No matching dishes found.</p>
          ) : null}
        </div>

        <input
          className="dg-input text-[12px]"
          value={orderNote}
          onChange={(e) => setOrderNote(e.target.value)}
          placeholder="Special kitchen instructions (less spicy, allergy, etc.)…"
        />

        {error ? <p className="text-[12px] font-medium text-red">{error}</p> : null}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
          <div className="flex items-center gap-2 text-[12.5px]">
            <ShoppingBag className="size-4 text-red" />
            <span className="font-semibold text-ink">
              {cartEntries.reduce((s, [, v]) => s + v.qty, 0)} items
            </span>
            <span className="font-mono font-bold text-ink">{formatInr(subtotalInr)}</span>
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className="dg-btn dg-btn-outline dg-btn-sm">
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || cartEntries.length === 0}
              className="dg-btn dg-btn-primary dg-btn-sm disabled:opacity-50"
            >
              <Check className="size-3.5" />
              {submitting ? 'Sending…' : `Send to Table ${currentTable}`}
            </button>
          </div>
        </div>
      </form>
    </Modal>
  )
}

export function FloorCancelOrderModal({
  order,
  canVoidPostPrep,
  onClose,
  onConfirm,
}: {
  order: OrderWithItems | null
  canVoidPostPrep: boolean
  onClose: () => void
  onConfirm: (orderId: string, reason: string, markAsWaste: boolean) => Promise<{ ok: boolean; error?: string }>
}) {
  const [reason, setReason] = useState('')
  const [otherNote, setOtherNote] = useState('')
  const [waste, setWaste] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  const isPostPrep = order ? order.status === 'preparing' || order.status === 'ready' || order.status === 'served' : false
  const finalReason = reason === 'Other' ? otherNote.trim() : reason.trim()

  async function handleConfirm() {
    if (!order) return
    if (!finalReason) {
      setErr('Please choose a cancellation reason.')
      return
    }
    setBusy(true)
    setErr('')
    const res = await onConfirm(order.id, finalReason, waste)
    setBusy(false)
    if (!res.ok) {
      setErr(res.error ?? 'Could not cancel order.')
      return
    }
    setReason('')
    setOtherNote('')
    setWaste(false)
    onClose()
  }

  if (!order) return null

  return (
    <Modal
      onClose={onClose}
      title={`Cancel order ${order.orderNumber}?`}
      subtitle={`Table ${order.tableLabel} · ${formatInr(order.totalInr)}. The guest menu will update immediately.`}
      widthClass="max-w-md"
    >
      <div className="grid gap-3">
        <div className="grid gap-1.5">
          <span className="text-[12px] font-semibold text-ink">Cancellation reason *</span>
          <SelectMenu
            defaultValue={reason}
            onChange={(val) => {
              setReason(val)
              setErr('')
            }}
            options={FLOOR_CANCEL_REASONS}
            placeholder="Choose a reason…"
            className="w-full"
          />
        </div>

        {reason === 'Other' ? (
          <input
            autoFocus
            value={otherNote}
            onChange={(e) => {
              setOtherNote(e.target.value)
              setErr('')
            }}
            placeholder="Describe the reason…"
            className="dg-input text-[12.5px]"
          />
        ) : null}

        {isPostPrep && canVoidPostPrep ? (
          <label className="flex items-start gap-2 rounded-lg border border-[#e6d6c3] bg-[#fbf7f2] p-2.5 text-[11.5px] text-ink">
            <input
              type="checkbox"
              checked={waste}
              onChange={(e) => setWaste(e.target.checked)}
              className="mt-0.5 size-4 accent-[#9b2c35]"
            />
            <span>
              <strong>Record as kitchen waste</strong> — do not restore stock for dishes already prepared.
            </span>
          </label>
        ) : null}

        {err ? <p className="text-[12px] font-medium text-red">{err}</p> : null}

        <div className="flex justify-end gap-2 border-t border-line pt-3">
          <button type="button" onClick={onClose} className="dg-btn dg-btn-outline dg-btn-sm">
            Keep order
          </button>
          <button
            type="button"
            disabled={busy || !finalReason}
            onClick={() => void handleConfirm()}
            className="dg-btn dg-btn-sm bg-[#9b2c35] text-white disabled:opacity-45"
          >
            {busy ? 'Cancelling…' : 'Confirm cancel'}
          </button>
        </div>
      </div>
    </Modal>
  )
}

export function playFloorBell() {
  try {
    const AudioCtx =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    if (!AudioCtx) return
    const ctx = new AudioCtx()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(620, ctx.currentTime)
    osc.frequency.exponentialRampToValueAtTime(860, ctx.currentTime + 0.14)
    gain.gain.setValueAtTime(0.09, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.34)
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start()
    osc.stop(ctx.currentTime + 0.36)
  } catch {
    /* ignore blocked audio */
  }
}

export function FloorInfoModal({
  tablePin,
  occupiedTables,
  totalTables,
  occupiedSeats,
  totalSeats,
  floorRevenue,
  staffCountOnline,
  queuedCount,
  preparingCount,
  readyCount,
  verifyCount,
  pingCount,
  soldOutCount,
  soundOn,
  shiftStatus,
  shiftBusy,
  menuUrl,
  dineHubUrl,
  onClose,
  onToggleSound,
  onShiftAction,
  onOpenKitchen,
  onOpenActivity,
  onOpenOrder,
  onResetCamera,
}: {
  tablePin?: { pin: string; minutesRemaining: number }
  occupiedTables: number
  totalTables: number
  occupiedSeats: number
  totalSeats: number
  floorRevenue: number
  staffCountOnline: number
  queuedCount: number
  preparingCount: number
  readyCount: number
  verifyCount: number
  pingCount: number
  soldOutCount: number
  soundOn: boolean
  shiftStatus: 'active' | 'on_break' | 'ended'
  shiftBusy: boolean
  menuUrl: string
  dineHubUrl: string
  onClose: () => void
  onToggleSound: () => void
  onShiftAction: (action: 'clock_in' | 'start_break' | 'end_break') => void
  onOpenKitchen: () => void
  onOpenActivity: () => void
  onOpenOrder: () => void
  onResetCamera: () => void
}) {
  const [copied, setCopied] = useState<string | null>(null)

  function copy(key: string, val: string) {
    void navigator.clipboard.writeText(val)
    setCopied(key)
    setTimeout(() => setCopied(null), 1500)
  }

  return (
    <Modal
      onClose={onClose}
      title="Floor Info & Controls"
      subtitle="Everything you need live — without leaving fullscreen."
      widthClass="max-w-lg"
    >
      <div className="grid gap-3.5">
        {/* Live 4-Digit Table Dining PIN */}
        {tablePin ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-paper px-4 py-3">
            <div>
              <p className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted">
                Table Dining PIN · Refreshes in {tablePin.minutesRemaining}m
              </p>
              <p className="mt-0.5 font-sans text-[28px] font-semibold leading-none tracking-[0.14em] text-ink tabular-nums">
                {tablePin.pin}
              </p>
            </div>
            <button
              type="button"
              onClick={() => copy('pin', tablePin.pin)}
              className="dg-btn dg-btn-outline dg-btn-sm bg-white"
            >
              {copied === 'pin' ? <Check className="size-3.5 text-[#1f6a32]" /> : null}
              {copied === 'pin' ? 'Copied' : 'Copy PIN'}
            </button>
          </div>
        ) : null}

        {/* Live Numbers Grid */}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          <div className="rounded-xl border border-line bg-paper p-2.5">
            <p className="text-[10px] uppercase text-muted">Tables Occupied</p>
            <p className="font-mono text-[16px] font-bold text-ink">
              {occupiedTables}/{totalTables}
            </p>
          </div>
          <div className="rounded-xl border border-line bg-paper p-2.5">
            <p className="text-[10px] uppercase text-muted">Open Bills</p>
            <p className="font-mono text-[16px] font-bold text-ink">{formatInr(floorRevenue)}</p>
          </div>
          <div className="rounded-xl border border-line bg-paper p-2.5">
            <p className="text-[10px] uppercase text-muted">Seated Guests</p>
            <p className="font-mono text-[16px] font-bold text-ink">
              {occupiedSeats}/{totalSeats}
            </p>
          </div>
          <div className="rounded-xl border border-line bg-paper p-2.5">
            <p className="text-[10px] uppercase text-muted">Kitchen Queue</p>
            <p className="font-mono text-[13.5px] font-bold text-ink">
              {queuedCount}Q · {preparingCount}P · {readyCount}R
            </p>
          </div>
          <div className="rounded-xl border border-line bg-paper p-2.5">
            <p className="text-[10px] uppercase text-muted">Urgent Alerts</p>
            <p className={cn('font-mono text-[16px] font-bold', verifyCount + pingCount > 0 ? 'text-red' : 'text-[#1f6a32]')}>
              {verifyCount + pingCount}
            </p>
          </div>
          <div className="rounded-xl border border-line bg-paper p-2.5">
            <p className="text-[10px] uppercase text-muted">Staff On Duty</p>
            <p className="font-mono text-[16px] font-bold text-[#1f6a32]">
              {staffCountOnline}
              {soldOutCount > 0 ? (
                <span className="ml-1.5 text-[10px] font-semibold text-red">({soldOutCount} 86&apos;d)</span>
              ) : null}
            </p>
          </div>
        </div>

        {/* One-Tap Command Actions */}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          <button
            type="button"
            onClick={() => {
              onClose()
              onOpenOrder()
            }}
            className="dg-btn dg-btn-primary dg-btn-sm"
          >
            + New Order
          </button>
          <button
            type="button"
            onClick={() => {
              onClose()
              onOpenKitchen()
            }}
            className="dg-btn dg-btn-outline dg-btn-sm"
          >
            Kitchen Pass ({queuedCount + preparingCount + readyCount})
          </button>
          <button
            type="button"
            onClick={() => {
              onClose()
              onOpenActivity()
            }}
            className="dg-btn dg-btn-outline dg-btn-sm"
          >
            Activity Feed ({verifyCount + pingCount + readyCount})
          </button>
          <button type="button" onClick={onToggleSound} className="dg-btn dg-btn-outline dg-btn-sm">
            {soundOn ? 'Bell: On' : 'Bell: Muted'}
          </button>
          {shiftStatus === 'active' ? (
            <button
              type="button"
              disabled={shiftBusy}
              onClick={() => onShiftAction('start_break')}
              className="dg-btn dg-btn-outline dg-btn-sm"
            >
              Take Break
            </button>
          ) : shiftStatus === 'on_break' ? (
            <button
              type="button"
              disabled={shiftBusy}
              onClick={() => onShiftAction('end_break')}
              className="dg-btn dg-btn-outline dg-btn-sm"
            >
              Resume Shift
            </button>
          ) : (
            <button
              type="button"
              disabled={shiftBusy}
              onClick={() => onShiftAction('clock_in')}
              className="dg-btn dg-btn-outline dg-btn-sm"
            >
              Clock In
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              onResetCamera()
              onClose()
            }}
            className="dg-btn dg-btn-outline dg-btn-sm"
          >
            Reset 3D View
          </button>
        </div>

        {/* Quick Share Links */}
        <div className="grid gap-1.5 rounded-xl border border-line bg-paper p-3">
          <p className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted">Quick Links</p>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => copy('menu', menuUrl)}
              className="rounded-lg border border-line bg-white px-2.5 py-1 text-[11px] font-semibold text-ink hover:border-ink"
            >
              {copied === 'menu' ? 'Copied Menu!' : 'Copy Public Menu'}
            </button>
            <button
              type="button"
              onClick={() => copy('dine', dineHubUrl)}
              className="rounded-lg border border-line bg-white px-2.5 py-1 text-[11px] font-semibold text-ink hover:border-ink"
            >
              {copied === 'dine' ? 'Copied Dining Hub!' : 'Copy Dining Hub'}
            </button>
          </div>
        </div>

        {/* Map Legend */}
        <div className="rounded-xl border border-line bg-paper p-3 text-[11px]">
          <p className="mb-2 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted">Floor Legend</p>
          <div className="grid grid-cols-2 gap-1.5 text-ink sm:grid-cols-3">
            <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-full border border-line bg-white" /> Available</span>
            <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-red" /> Seated</span>
            <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-[#d97706]" /> Needs Confirm</span>
            <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-[#16a34a]" /> Food Ready</span>
            <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-[#d12c42]" /> Bill Requested</span>
            <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-[#1f4d80]" /> QR: Review</span>
          </div>
          <p className="mt-2 text-[10.5px] text-muted">
            Click empty floor to close any side panel · Click Kitchen Pass for tickets &amp; 86 stock · Click any table for orders, QR code &amp; bill.
          </p>
        </div>
      </div>
    </Modal>
  )
}

export function FloorControlsModal({
  zones,
  activeZoneName,
  tableCountsByZone,
  tablePin,
  kitchenActiveCount,
  urgentFeedCount,
  skyMode,
  timeMode,
  soundOn,
  shiftStatus,
  editMode,
  canEditLayout,
  isFullscreen,
  onClose,
  onSelectZone,
  onAddZone,
  onDeleteZone,
  onOpenKitchen,
  onOpenActivity,
  onOpenOrder,
  onAddTable,
  onToggleDecor,
  onCycleSky,
  onCamera,
  onToggleSound,
  onShiftAction,
  onOpenInfo,
  onToggleFullscreen,
}: {
  zones: Array<{ id: string; name: string }>
  activeZoneName: string
  tableCountsByZone: Record<string, number>
  tablePin?: { pin: string; minutesRemaining: number }
  kitchenActiveCount: number
  urgentFeedCount: number
  skyMode: string
  timeMode: string
  soundOn: boolean
  shiftStatus: 'active' | 'on_break' | 'ended'
  editMode: boolean
  canEditLayout: boolean
  isFullscreen: boolean
  onClose: () => void
  onSelectZone: (name: string) => void
  onAddZone: () => void
  onDeleteZone: (id: string) => void
  onOpenKitchen: () => void
  onOpenActivity: () => void
  onOpenOrder: () => void
  onAddTable: () => void
  onToggleDecor: () => void
  onCycleSky: () => void
  onCamera: (kind: 'orbit' | 'top') => void
  onToggleSound: () => void
  onShiftAction: (action: 'clock_in' | 'start_break' | 'end_break') => void
  onOpenInfo: () => void
  onToggleFullscreen: () => void
}) {
  const [copiedPin, setCopiedPin] = useState(false)

  function copyPin() {
    if (!tablePin) return
    void navigator.clipboard.writeText(tablePin.pin)
    setCopiedPin(true)
    setTimeout(() => setCopiedPin(false), 1400)
  }

  return (
    <Modal
      onClose={onClose}
      title="Floor Controls"
      subtitle="Switch zones, open portals, customize layout, or use single-key shortcuts."
      widthClass="max-w-lg"
    >
      <div className="grid gap-4">
        {/* Compact PIN Strip */}
        {tablePin ? (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-line bg-paper px-3.5 py-2.5">
            <div className="flex items-center gap-2.5">
              <span className="text-[11px] font-medium uppercase tracking-[0.06em] text-muted">
                Table PIN
              </span>
              <span className="font-sans text-[19px] font-semibold tracking-[0.14em] text-ink tabular-nums">
                {tablePin.pin}
              </span>
              <span className="rounded bg-white px-1.5 py-0.5 text-[10px] text-muted tabular-nums">
                {tablePin.minutesRemaining}m left
              </span>
            </div>
            <button
              type="button"
              onClick={copyPin}
              className="rounded-md border border-line bg-white px-2.5 py-1 text-[11px] font-semibold text-ink hover:border-ink/40"
            >
              {copiedPin ? 'Copied' : 'Copy'}
            </button>
          </div>
        ) : null}

        {/* Zones */}
        <div className="grid gap-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">Zones</span>
            {canEditLayout ? (
              <button
                type="button"
                onClick={() => {
                  onClose()
                  onAddZone()
                }}
                className="text-[11.5px] font-semibold text-red hover:underline"
              >
                + New Zone
              </button>
            ) : null}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {zones.map((z) => {
              const active = z.name === activeZoneName
              const count = tableCountsByZone[z.name.toLowerCase()] ?? 0
              return (
                <div key={z.id} className="inline-flex items-center">
                  <button
                    type="button"
                    onClick={() => {
                      onSelectZone(z.name)
                      onClose()
                    }}
                    className={cn(
                      'h-8 border px-3 text-[12px] font-medium transition-colors',
                      canEditLayout && zones.length > 1 && count === 0 ? 'rounded-l-lg border-r-0' : 'rounded-lg',
                      active
                        ? 'border-ink bg-ink text-paper'
                        : 'border-line bg-white text-ink hover:border-ink/40',
                    )}
                  >
                    {z.name} <span className="ml-1 opacity-65 tabular-nums">{count}</span>
                  </button>
                  {canEditLayout && zones.length > 1 && count === 0 ? (
                    <button
                      type="button"
                      onClick={() => onDeleteZone(z.id)}
                      title={`Delete empty zone ${z.name}`}
                      className="h-8 rounded-r-lg border border-line bg-white px-2 text-[11px] text-muted hover:text-red"
                    >
                      ×
                    </button>
                  ) : null}
                </div>
              )
            })}
          </div>
        </div>

        {/* Live Actions */}
        <div className="grid gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">Live Operations</span>
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
            <button
              type="button"
              onClick={() => {
                onClose()
                onOpenOrder()
              }}
              className="flex h-9 items-center justify-between rounded-lg bg-red px-3 text-[12px] font-semibold text-white hover:opacity-95"
            >
              <span>+ Order</span>
              <kbd className="rounded bg-white/20 px-1 text-[10px]">O</kbd>
            </button>
            <button
              type="button"
              onClick={() => {
                onClose()
                onOpenKitchen()
              }}
              className="flex h-9 items-center justify-between rounded-lg border border-line bg-white px-3 text-[12px] font-medium text-ink hover:border-ink/40"
            >
              <span>Kitchen ({kitchenActiveCount})</span>
              <kbd className="rounded bg-paper px-1 text-[10px] text-muted">K</kbd>
            </button>
            <button
              type="button"
              onClick={() => {
                onClose()
                onOpenActivity()
              }}
              className="flex h-9 items-center justify-between rounded-lg border border-line bg-white px-3 text-[12px] font-medium text-ink hover:border-ink/40"
            >
              <span>Activity ({urgentFeedCount})</span>
              <kbd className="rounded bg-paper px-1 text-[10px] text-muted">A</kbd>
            </button>
            <button
              type="button"
              onClick={() => {
                onClose()
                onOpenInfo()
              }}
              className="flex h-9 items-center justify-between rounded-lg border border-line bg-white px-3 text-[12px] font-medium text-ink hover:border-ink/40"
            >
              <span>Info &amp; Stats</span>
              <kbd className="rounded bg-paper px-1 text-[10px] text-muted">I</kbd>
            </button>
            <button
              type="button"
              onClick={() => {
                onToggleSound()
              }}
              className="flex h-9 items-center justify-between rounded-lg border border-line bg-white px-3 text-[12px] font-medium text-ink hover:border-ink/40"
            >
              <span>{soundOn ? 'Bell: On' : 'Bell: Off'}</span>
              <kbd className="rounded bg-paper px-1 text-[10px] text-muted">M</kbd>
            </button>
            <button
              type="button"
              onClick={() => {
                onClose()
                onToggleFullscreen()
              }}
              className="flex h-9 items-center justify-between rounded-lg border border-line bg-white px-3 text-[12px] font-medium text-ink hover:border-ink/40"
            >
              <span>{isFullscreen ? 'Exit Full' : 'Fullscreen'}</span>
              <kbd className="rounded bg-paper px-1 text-[10px] text-muted">F</kbd>
            </button>
          </div>
        </div>

        {/* View & Layout */}
        <div className="grid gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">Room &amp; Camera</span>
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
            {canEditLayout ? (
              <button
                type="button"
                onClick={() => {
                  onClose()
                  onAddTable()
                }}
                className="h-9 rounded-lg border border-line bg-white px-3 text-[12px] font-medium text-ink hover:border-ink/40"
              >
                + Add Table
              </button>
            ) : null}
            {canEditLayout ? (
              <button
                type="button"
                onClick={() => {
                  onClose()
                  onToggleDecor()
                }}
                className={cn(
                  'flex h-9 items-center justify-between rounded-lg border px-3 text-[12px] font-medium',
                  editMode ? 'border-ink bg-ink text-paper' : 'border-line bg-white text-ink hover:border-ink/40',
                )}
              >
                <span>{editMode ? 'Exit Decor' : 'Decor'}</span>
                <kbd className="rounded bg-paper/70 px-1 text-[10px] text-muted">D</kbd>
              </button>
            ) : null}
            <button
              type="button"
              onClick={onCycleSky}
              className="h-9 rounded-lg border border-line bg-white px-3 text-[12px] font-medium capitalize text-ink hover:border-ink/40"
            >
              Sky: {timeMode === 'auto' ? `IST (${skyMode})` : timeMode}
            </button>
            <button
              type="button"
              onClick={() => {
                onCamera('orbit')
                onClose()
              }}
              className="h-9 rounded-lg border border-line bg-white px-3 text-[12px] font-medium text-ink hover:border-ink/40"
            >
              3D Orbit View
            </button>
            <button
              type="button"
              onClick={() => {
                onCamera('top')
                onClose()
              }}
              className="flex h-9 items-center justify-between rounded-lg border border-line bg-white px-3 text-[12px] font-medium text-ink hover:border-ink/40"
            >
              <span>Top View</span>
              <kbd className="rounded bg-paper px-1 text-[10px] text-muted">T</kbd>
            </button>
            {shiftStatus === 'active' ? (
              <button
                type="button"
                onClick={() => onShiftAction('start_break')}
                className="h-9 rounded-lg border border-line bg-white px-3 text-[12px] font-medium text-ink hover:border-ink/40"
              >
                Take Break
              </button>
            ) : shiftStatus === 'on_break' ? (
              <button
                type="button"
                onClick={() => onShiftAction('end_break')}
                className="h-9 rounded-lg border border-ink bg-ink px-3 text-[12px] font-semibold text-paper"
              >
                Resume Shift
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onShiftAction('clock_in')}
                className="h-9 rounded-lg border border-line bg-white px-3 text-[12px] font-medium text-ink hover:border-ink/40"
              >
                Clock In
              </button>
            )}
          </div>
        </div>

        {/* Direct Links */}
        <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3 text-[11.5px]">
          <a href="/dashboard/waiter" className="rounded-md border border-line bg-paper px-2.5 py-1 font-medium text-ink hover:border-ink/40">
            Waiter Queue
          </a>
          <a href="/dashboard/kitchen" className="rounded-md border border-line bg-paper px-2.5 py-1 font-medium text-ink hover:border-ink/40">
            Kitchen KDS
          </a>
          <a href="/dashboard/exceptions" className="rounded-md border border-line bg-paper px-2.5 py-1 font-medium text-ink hover:border-ink/40">
            Order History
          </a>
          <a href="/dashboard/qr" className="rounded-md border border-line bg-paper px-2.5 py-1 font-medium text-ink hover:border-ink/40">
            QR Studio
          </a>
          <span className="ml-auto text-[10.5px] text-muted">Press <kbd className="rounded border border-line px-1">C</kbd> anytime</span>
        </div>
      </div>
    </Modal>
  )
}

export { Bell, CheckCircle2, Sparkles }
