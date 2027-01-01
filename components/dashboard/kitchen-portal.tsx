'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Bell, ChefHat, Maximize2, PackageX, Search, Volume2, VolumeX, X } from 'lucide-react'
import { SHIFT_CHANGED_EVENT } from '@/components/dashboard/shift-header-control'
import { useOrdersRealtime } from '@/lib/hooks/use-orders-realtime'
import { toast } from '@/components/ui/toast'
import type { ActiveShiftView } from '@/lib/services/shifts'
import type { KitchenStation } from '@/lib/db/schema'
import type { OrderWithItems } from '@/lib/services/orders'
import { cn } from '@/lib/utils'

const STATIONS: Array<{ id: 'all' | KitchenStation; label: string }> = [
  { id: 'all', label: 'All stations' },
  { id: 'kitchen', label: 'Kitchen' },
  { id: 'tandoor', label: 'Tandoor' },
  { id: 'bar', label: 'Bar' },
  { id: 'bakery', label: 'Bakery' },
  { id: 'dessert', label: 'Dessert' },
]

type StockItem = {
  id: string
  name: string
  isAvailable: boolean
  categoryName: string
  dailyStock: number | null
  stockRemaining: number | null
}

function elapsedMinutes(iso: string): number {
  return Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60_000))
}

let kitchenAudioCtx: AudioContext | null = null
function getKitchenAudioCtx(): AudioContext | null {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    if (!AudioCtx) return null
    if (!kitchenAudioCtx || kitchenAudioCtx.state === 'closed') {
      kitchenAudioCtx = new AudioCtx()
    }
    if (kitchenAudioCtx.state === 'suspended') {
      kitchenAudioCtx.resume().catch(() => {})
    }
    return kitchenAudioCtx
  } catch {
    return null
  }
}

function playTicketDing() {
  try {
    const ctx = getKitchenAudioCtx()
    if (!ctx) return
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'triangle'
    osc.frequency.setValueAtTime(523.25, ctx.currentTime)
    osc.frequency.setValueAtTime(659.25, ctx.currentTime + 0.12)
    gain.gain.setValueAtTime(0.12, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.4)
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start()
    osc.stop(ctx.currentTime + 0.42)
  } catch {
    /* ignore */
  }
}

export function KitchenPortal({
  initialVersion,
  initialOrders,
  initialStock,
  initialShift = null,
  soundDefault = true,
}: {
  initialVersion: number
  initialOrders: OrderWithItems[]
  initialStock: StockItem[]
  initialShift?: ActiveShiftView | null
  soundDefault?: boolean
}) {
  const [orders, setOrders] = useState<OrderWithItems[]>(initialOrders)
  const [stock, setStock] = useState<StockItem[]>(initialStock)
  const [shiftStatus, setShiftStatus] = useState<'active' | 'on_break' | 'ended'>(
    initialShift?.status ?? 'ended',
  )

  useEffect(() => {
    const onShiftChange = (e: Event) => {
      const detail = (e as CustomEvent<{ shift: ActiveShiftView | null }>).detail
      if (detail && 'shift' in detail) {
        setShiftStatus(detail.shift?.status ?? 'ended')
      }
    }
    window.addEventListener(SHIFT_CHANGED_EVENT, onShiftChange)
    return () => window.removeEventListener(SHIFT_CHANGED_EVENT, onShiftChange)
  }, [])
  const [station, setStation] = useState<'all' | KitchenStation>('all')
  const [sound, setSound] = useState(soundDefault)
  const [stockOpen, setStockOpen] = useState(false)
  const [stockSearch, setStockSearch] = useState('')
  const [busyId, setBusyId] = useState<string | null>(null)
  const [, setTick] = useState(0)
  const versionRef = useRef(initialVersion)

  const refreshAll = useCallback(async (chime = false) => {
    const res = await fetch('/api/orders', { cache: 'no-store' })
    if (!res.ok) return
    const data = (await res.json()) as { version: number; orders: OrderWithItems[] }
    versionRef.current = data.version
    setOrders(data.orders)
    if (chime && sound) playTicketDing()
  }, [sound])

  // Continuous repeating kitchen ticket bell — paused automatically when chef is on break!
  useEffect(() => {
    const hasQueued = orders.some((o) => o.status === 'sent_to_kitchen')
    if (!hasQueued || !sound || shiftStatus === 'on_break') return
    playTicketDing()
    const bellLoop = setInterval(() => {
      playTicketDing()
    }, 4000)
    return () => clearInterval(bellLoop)
  }, [orders, sound, shiftStatus])

  // Instant Neon Realtime WebSocket sync (zero polling while live; calm 30s fallback if disconnected)
  const fallbackCheck = useCallback(async () => {
    try {
      const res = await fetch('/api/orders/version', { cache: 'no-store' })
      if (!res.ok) return
      const { version } = (await res.json()) as { version: number }
      if (version !== versionRef.current) await refreshAll(true)
    } catch {
      /* ignore */
    }
  }, [refreshAll])

  const realtimeStatus = useOrdersRealtime({
    signalEndpoint: '/api/orders/live-signal',
    initialVersion,
    onVersionBump: () => {
      void refreshAll(true)
    },
    onFallbackTick: () => {
      void fallbackCheck()
    },
  })

  useEffect(() => {
    const clock = setInterval(() => setTick((t) => t + 1), 30_000)
    return () => clearInterval(clock)
  }, [])

  async function updateOrder(id: string, body: Record<string, unknown>) {
    const prevOrders = orders
    setOrders((cur) =>
      cur.map((o) => {
        if (o.id !== id) return o
        if (typeof body.status === 'string') {
          return {
            ...o,
            status: body.status as OrderWithItems['status'],
            kitchenStartedAt: body.status === 'preparing' ? new Date().toISOString() : o.kitchenStartedAt,
            readyAt: body.status === 'ready' ? new Date().toISOString() : o.readyAt,
            servedAt: body.status === 'served' ? new Date().toISOString() : o.servedAt,
          }
        }
        if (typeof body.toggleItemId === 'string') {
          return {
            ...o,
            items: o.items.map((it) =>
              it.id === body.toggleItemId ? { ...it, prepared: Boolean(body.prepared) } : it,
            ),
          }
        }
        return o
      }),
    )

    try {
      const res = await fetch(`/api/orders/${id}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      })
      if (!res.ok) {
        setOrders(prevOrders)
        toast.error('Could not update ticket — reverted.')
        return
      }
      void refreshAll(false)
    } catch {
      setOrders(prevOrders)
      toast.error('Connection issue — reverted.')
    }
  }

  async function toggleStock(itemId: string, nextVal: boolean) {
    const prevStock = stock
    setStock((cur) => cur.map((s) => (s.id === itemId ? { ...s, isAvailable: nextVal } : s)))
    try {
      const res = await fetch(`/api/orders/${itemId}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ toggleMenuItemId: itemId, isAvailable: nextVal }),
      })
      if (!res.ok) {
        setStock(prevStock)
        toast.error('Could not update stock — reverted.')
        return
      }
      const data = (await res.json().catch(() => ({}))) as {
        item?: { isAvailable: boolean; dailyStock: number | null; stockRemaining: number | null }
      }
      setStock((cur) =>
        cur.map((s) =>
          s.id === itemId
            ? {
                ...s,
                isAvailable: data.item?.isAvailable ?? nextVal,
                dailyStock: data.item?.dailyStock ?? s.dailyStock,
                stockRemaining: data.item?.stockRemaining ?? s.stockRemaining,
              }
            : s,
        ),
      )
    } catch {
      setStock(prevStock)
    }
  }

  async function adjustStockRemaining(itemId: string, nextQty: number) {
    const clamped = Math.max(0, Math.min(999, Math.round(nextQty)))
    const prevStock = stock
    setStock((cur) =>
      cur.map((s) => (s.id === itemId ? { ...s, stockRemaining: clamped, isAvailable: clamped > 0 } : s)),
    )
    try {
      const res = await fetch(`/api/orders/${itemId}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ toggleMenuItemId: itemId, stockRemaining: clamped }),
      })
      if (!res.ok) {
        setStock(prevStock)
        toast.error('Could not update stock — reverted.')
        return
      }
      const data = (await res.json().catch(() => ({}))) as {
        item?: { isAvailable: boolean; dailyStock: number | null; stockRemaining: number | null }
      }
      setStock((cur) =>
        cur.map((s) =>
          s.id === itemId
            ? {
                ...s,
                isAvailable: data.item?.isAvailable ?? clamped > 0,
                dailyStock: data.item?.dailyStock ?? s.dailyStock,
                stockRemaining: data.item?.stockRemaining ?? clamped,
              }
            : s,
        ),
      )
    } catch {
      setStock(prevStock)
    }
  }

  function filterItems(order: OrderWithItems) {
    return station === 'all' ? order.items : order.items.filter((i) => i.station === station)
  }

  const queued = orders.filter((o) => o.status === 'sent_to_kitchen' && filterItems(o).length > 0)
  const preparing = orders.filter((o) => o.status === 'preparing' && filterItems(o).length > 0)
  const ready = orders.filter((o) => o.status === 'ready' && filterItems(o).length > 0)

  function TicketCard({ order }: { order: OrderWithItems }) {
    const mins = elapsedMinutes(order.verifiedAt ?? order.createdAt)
    const timerTone =
      mins >= 20
        ? 'bg-[#fbf3f4] text-[#9b2c35] border-[#e8cdd0]'
        : mins >= 10
          ? 'bg-[#fbf7f2] text-[#9a5c1f] border-[#e6d6c3]'
          : 'bg-[#f3f8f2] text-[#224d28] border-[#cde0cc]'

    const lines = filterItems(order)

    return (
      <article className="dg-card flex flex-col overflow-hidden">
        <div className="flex items-center justify-between gap-2 border-b border-line bg-paper/70 px-4 py-2.5">
          <div>
            <p className="text-[15px] font-semibold text-ink tabular-nums">Table {order.tableLabel}</p>
            <p className="text-[11px] text-muted tabular-nums">{order.orderNumber}</p>
          </div>
          <span className={cn('rounded-md border px-2 py-0.5 text-[11.5px] font-semibold tabular-nums', timerTone)}>
            {mins}m
          </span>
        </div>

        <ul className="flex-1 divide-y divide-[#efeae3] px-4 py-2">
          {lines.map((item) => (
            <li key={item.id} className="py-2.5">
              <label className="flex cursor-pointer items-start gap-2.5">
                <input
                  type="checkbox"
                  checked={item.prepared}
                  onChange={(e) => updateOrder(order.id, { toggleItemId: item.id, prepared: e.target.checked })}
                  className="mt-1 size-4 accent-[#224d28]"
                />
                <span className={cn('flex-1 text-[14px] leading-snug', item.prepared && 'text-muted line-through')}>
                  <strong className="font-mono text-[15px]">{item.quantity}×</strong> {item.nameSnapshot}
                  {item.isJain ? (
                    <span className="ml-2 rounded bg-[#eef2e9] px-1.5 py-0.5 text-[10px] font-bold uppercase text-[#224d28]">
                      Jain
                    </span>
                  ) : null}
                  {item.selectedModifiers?.length ? (
                    <span className="mt-0.5 block text-[11.5px] font-medium text-muted">
                      + {item.selectedModifiers.map((m) => m.option).join(', ')}
                    </span>
                  ) : null}
                  {item.notes ? (
                    <span className="mt-0.5 block rounded bg-[#fbf7f2] px-2 py-0.5 text-[12px] font-medium text-[#7a4b1f]">
                      {item.notes}
                    </span>
                  ) : null}
                </span>
              </label>
            </li>
          ))}
        </ul>

        {order.notes ? (
          <p className="mx-4 mb-3 rounded-lg border border-[#e6d6c3] bg-[#fbf7f2] px-3 py-1.5 text-[12px] font-medium text-[#6e461d]">
            Ticket note: {order.notes}
          </p>
        ) : null}

        <div className="border-t border-line p-3">
          {order.status === 'sent_to_kitchen' ? (
            <button
              type="button"
              disabled={busyId === order.id}
              onClick={() => updateOrder(order.id, { status: 'preparing' })}
              className="dg-btn dg-btn-primary w-full"
            >
              Start preparing
            </button>
          ) : order.status === 'preparing' ? (
            <button
              type="button"
              disabled={busyId === order.id}
              onClick={() => updateOrder(order.id, { status: 'ready' })}
              className="dg-btn w-full bg-[#224d28] text-white hover:bg-[#18381d]"
            >
              Mark ready for pickup
            </button>
          ) : (
            <div className="flex items-center justify-between text-[12px] font-semibold text-[#224d28]">
              <span>Waiting for waiter pickup</span>
              <button
                type="button"
                disabled={busyId === order.id}
                onClick={() => updateOrder(order.id, { status: 'preparing' })}
                className="underline underline-offset-2"
              >
                Recall
              </button>
            </div>
          )}
        </div>
      </article>
    )
  }

  return (
    <div className="grid gap-4">
      {queued.length > 0 && shiftStatus !== 'on_break' ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#e8cdd0] bg-[#fbf3f4] px-3.5 py-2 text-[12.5px] text-[#7a1620]"
        >
          <span className="flex items-center gap-2 font-semibold">
            <Bell className="size-3.5 text-red" />
            {queued.length} new ticket{queued.length > 1 ? 's' : ''} waiting to start
          </span>
          <button
            type="button"
            onClick={() => {
              if (!sound) setSound(true)
              playTicketDing()
            }}
            className="rounded-md border border-[#e0b8bc] bg-white px-2.5 py-1 text-[11px] font-semibold text-red hover:bg-[#fff7f8]"
          >
            {sound ? 'Ring again' : 'Unmute bell'}
          </button>
        </div>
      ) : null}

      {/* Unified structured toolbar: shift controls now live cleanly in the top header bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-white px-3 py-2">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap gap-1">
            {STATIONS.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setStation(s.id)}
                className={cn(
                  'h-8 rounded-lg border px-2.5 text-[12px] font-medium transition-colors',
                  station === s.id ? 'border-ink bg-ink text-paper' : 'border-line bg-paper text-muted hover:text-ink',
                )}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <button type="button" onClick={() => setStockOpen(true)} className="dg-btn dg-btn-outline dg-btn-sm">
            <PackageX className="size-3.5" />
            Out of stock
          </button>
          {realtimeStatus === 'live' ? (
            <span className="hidden items-center gap-1.5 rounded-lg border border-[#cde0cc] bg-[#f3f8f2] px-2.5 py-1.5 text-[11px] font-medium text-[#1f6a32] sm:inline-flex">
              <span className="size-1.5 rounded-full bg-[#1f6a32]" />
              Live
            </span>
          ) : null}
          <button
            type="button"
            onClick={() => {
              const next = !sound
              setSound(next)
              if (next) playTicketDing()
            }}
            className="dg-btn dg-btn-outline dg-btn-sm"
            title="Toggle kitchen bell"
          >
            {sound ? <Volume2 className="size-3.5" /> : <VolumeX className="size-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => document.documentElement.requestFullscreen?.().catch(() => {})}
            className="dg-btn dg-btn-outline dg-btn-sm"
            title="Fullscreen tablet mode"
          >
            <Maximize2 className="size-3.5" />
          </button>
        </div>
      </div>

      {/* 3-Column KDS Board */}
      <div className="grid gap-5 lg:grid-cols-3">
        <section className="grid content-start gap-3">
          <h2 className="flex items-center gap-2 border-b border-line pb-2 text-[14px] font-bold uppercase tracking-[0.06em]">
            <ChefHat className="size-4 text-red" />
            Queued ({queued.length})
          </h2>
          {queued.length === 0 ? (
            <p className="rounded-xl border border-dashed border-line p-6 text-center text-[13px] text-muted">No queued tickets.</p>
          ) : (
            queued.map((o) => <TicketCard key={o.id} order={o} />)
          )}
        </section>

        <section className="grid content-start gap-3">
          <h2 className="border-b border-line pb-2 text-[14px] font-bold uppercase tracking-[0.06em] text-[#9a5c1f]">
            Preparing ({preparing.length})
          </h2>
          {preparing.length === 0 ? (
            <p className="rounded-xl border border-dashed border-line p-6 text-center text-[13px] text-muted">Nothing cooking yet.</p>
          ) : (
            preparing.map((o) => <TicketCard key={o.id} order={o} />)
          )}
        </section>

        <section className="grid content-start gap-3">
          <h2 className="border-b border-line pb-2 text-[14px] font-bold uppercase tracking-[0.06em] text-[#224d28]">
            Ready ({ready.length})
          </h2>
          {ready.length === 0 ? (
            <p className="rounded-xl border border-dashed border-line p-6 text-center text-[13px] text-muted">No orders waiting pickup.</p>
          ) : (
            ready.map((o) => <TicketCard key={o.id} order={o} />)
          )}
        </section>
      </div>

      {/* Quick 86 Sold-Out Drawer */}
      {stockOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1e100f]/45 p-4 backdrop-blur-[2px]">
          <div className="dg-card flex max-h-[85vh] w-full max-w-md flex-col overflow-hidden">
            <div className="flex items-center justify-between border-b border-line px-5 py-4">
              <div>
                <h2 className="font-display text-[22px]">Quick 86 stock control</h2>
                <p className="text-[12px] text-muted">Sold-out items update on the guest QR menu immediately.</p>
              </div>
              <button type="button" onClick={() => setStockOpen(false)} className="text-muted hover:text-ink">
                <X className="size-5" />
              </button>
            </div>
            <div className="border-b border-line px-5 py-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
                <input
                  type="search"
                  value={stockSearch}
                  onChange={(e) => setStockSearch(e.target.value)}
                  placeholder="Search menu items…"
                  className="dg-input py-2 pl-9 text-[13px]"
                  aria-label="Search stock items"
                />
              </div>
            </div>
            <ul className="no-scrollbar divide-y divide-[#efeae3] overflow-y-auto px-5 py-2">
              {stock
                .filter((i) => {
                  const q = stockSearch.trim().toLowerCase()
                  if (!q) return true
                  return i.name.toLowerCase().includes(q) || i.categoryName.toLowerCase().includes(q)
                })
                .map((item) => (
                <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className="min-w-0 flex-1">
                    <p className={cn('text-[13.5px] font-semibold', !item.isAvailable && 'text-muted line-through')}>
                      {item.name}
                    </p>
                    <p className="text-[11.5px] text-muted">
                      {item.categoryName}
                      {item.dailyStock !== null ? (
                        <span className="ml-1.5 font-mono font-medium text-ink">
                          · {item.stockRemaining ?? 0}/{item.dailyStock} left
                        </span>
                      ) : null}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {item.dailyStock !== null ? (
                      <div className="inline-flex items-center gap-1 rounded-full border border-line bg-paper px-1 py-0.5 text-[11px]">
                        <button
                          type="button"
                          onClick={() => adjustStockRemaining(item.id, (item.stockRemaining ?? 0) - 1)}
                          className="size-5 rounded-full bg-white font-bold text-ink hover:bg-stone"
                          aria-label={`Decrease stock for ${item.name}`}
                        >
                          −
                        </button>
                        <span className="min-w-5 text-center font-mono font-semibold text-ink">
                          {item.stockRemaining ?? 0}
                        </span>
                        <button
                          type="button"
                          onClick={() => adjustStockRemaining(item.id, (item.stockRemaining ?? 0) + 1)}
                          className="size-5 rounded-full bg-white font-bold text-ink hover:bg-stone"
                          aria-label={`Increase stock for ${item.name}`}
                        >
                          +
                        </button>
                      </div>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => toggleStock(item.id, !item.isAvailable)}
                      className={cn(
                        'rounded-full border px-3 py-1 text-[11.5px] font-semibold',
                        item.isAvailable
                          ? 'border-[#cde0cc] bg-[#f3f8f2] text-[#224d28]'
                          : 'border-[#e8cdd0] bg-[#fbf3f4] text-[#9b2c35]',
                      )}
                    >
                      {item.isAvailable ? 'Available' : 'Sold out (86)'}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ) : null}
    </div>
  )
}
