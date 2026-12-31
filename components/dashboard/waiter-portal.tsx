'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import {
  Bell,
  CheckCircle2,
  ClipboardCheck,
  Lock,
  Plus,
  Printer,
  Search,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react'
import { ShiftBreakBar } from '@/components/dashboard/shift-break-bar'
import { TableFloorMap } from '@/components/dashboard/table-floor-map'
import { useOrdersRealtime } from '@/lib/hooks/use-orders-realtime'
import { Modal } from '@/components/ui/modal'
import { SelectMenu } from '@/components/ui/select-menu'
import type { ActiveShiftView } from '@/lib/services/shifts'
import type { ModifierGroup, SelectedModifier } from '@/lib/db/schema'
import { formatInr } from '@/lib/format'
import type { ActiveTableSessionView, OrderWithItems } from '@/lib/services/orders'
import { cn } from '@/lib/utils'

type ServiceReq = {
  id: string
  tableLabel: string
  type: string
  note: string | null
  createdAt: string
}

type TableRow = {
  id: string
  label: string
  zone: string
  seats: number
  qrMode?: 'ordering' | 'payment' | 'review'
  qrSource?: 'active_session' | 'bill_attended' | 'post_payment_window' | 'manual_override' | 'default'
  qrReviewSecondsLeft?: number
}
type QuickMenuItem = {
  id: string
  name: string
  priceInr: number
  diet: string
  isAvailable: boolean
  categoryName: string
  modifierGroups?: ModifierGroup[]
}

let waiterAudioCtx: AudioContext | null = null
function getWaiterAudioCtx(): AudioContext | null {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    if (!AudioCtx) return null
    if (!waiterAudioCtx || waiterAudioCtx.state === 'closed') {
      waiterAudioCtx = new AudioCtx()
    }
    if (waiterAudioCtx.state === 'suspended') {
      waiterAudioCtx.resume().catch(() => {})
    }
    return waiterAudioCtx
  } catch {
    return null
  }
}

function playChime() {
  try {
    const ctx = getWaiterAudioCtx()
    if (!ctx) return
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(660, ctx.currentTime)
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.14)
    gain.gain.setValueAtTime(0.11, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35)
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start()
    osc.stop(ctx.currentTime + 0.36)
  } catch {
    /* audio blocked until interaction */
  }
}

function minsNum(iso: string): number {
  return Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60_000))
}

function minsAgo(iso: string): string {
  const diff = minsNum(iso)
  return diff === 0 ? 'just now' : `${diff}m ago`
}

const REQUEST_LABELS: Record<string, string> = {
  call_waiter: 'Calling waiter',
  water: 'Needs water',
  bill: 'Requested bill',
  assistance: 'Needs assistance',
}

const CANCEL_REASON_OPTIONS = [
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

type PriorityItem =
  | { kind: 'ready'; rank: 1; timeMs: number; order: OrderWithItems }
  | { kind: 'ping'; rank: 2; timeMs: number; request: ServiceReq }
  | { kind: 'verify'; rank: 3; timeMs: number; order: OrderWithItems }

export function WaiterPortal({
  initialVersion,
  initialOrders,
  initialSessions = [],
  initialRequests,
  initialTables,
  menuItems,
  initialShift = null,
  soundDefault = true,
}: {
  initialVersion: number
  initialOrders: OrderWithItems[]
  initialSessions?: ActiveTableSessionView[]
  initialRequests: ServiceReq[]
  initialTables: TableRow[]
  menuItems: QuickMenuItem[]
  initialShift?: ActiveShiftView | null
  soundDefault?: boolean
}) {
  const [orders, setOrders] = useState<OrderWithItems[]>(initialOrders)
  const [sessions, setSessions] = useState<ActiveTableSessionView[]>(initialSessions)
  const [requests, setRequests] = useState<ServiceReq[]>(initialRequests)
  const [tables, setTables] = useState<TableRow[]>(initialTables)
  const [shiftStatus, setShiftStatus] = useState<'active' | 'on_break' | 'ended'>(
    initialShift?.status ?? 'ended',
  )
  const [sound, setSound] = useState(soundDefault)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [actionError, setActionError] = useState('')
  const [cancelTarget, setCancelTarget] = useState<OrderWithItems | null>(null)
  const [cancelReason, setCancelReason] = useState('')
  const [cancelOtherNote, setCancelOtherNote] = useState('')
  const [cancelWaste, setCancelWaste] = useState(false)
  const [cancelError, setCancelError] = useState('')
  const [newOrderOpen, setNewOrderOpen] = useState(false)
  const [tableInput, setTableInput] = useState('')
  const [guestName, setGuestName] = useState('')
  const [orderNote, setOrderNote] = useState('')
  const [menuSearch, setMenuSearch] = useState('')
  const [cart, setCart] = useState<Record<string, number>>({})
  const [cartMods, setCartMods] = useState<Record<string, SelectedModifier[]>>({})
  const [createError, setCreateError] = useState('')
  const [creating, setCreating] = useState(false)

  const versionRef = useRef(initialVersion)

  const refreshAll = useCallback(async (chime = false) => {
    const res = await fetch('/api/orders', { cache: 'no-store' })
    if (!res.ok) return
    const data = (await res.json()) as {
      version: number
      orders: OrderWithItems[]
      activeSessions?: ActiveTableSessionView[]
      serviceRequests: ServiceReq[]
      tables: TableRow[]
    }
    versionRef.current = data.version
    setOrders(data.orders)
    if (data.activeSessions) setSessions(data.activeSessions)
    setRequests(data.serviceRequests)
    setTables(data.tables)
    if (chime && sound && shiftStatus !== 'on_break') playChime()
  }, [sound, shiftStatus])

  // Continuous repeating bell — paused automatically when waiter is on break
  useEffect(() => {
    const hasUrgent =
      orders.some((o) => o.status === 'pending_verification' || o.status === 'ready') || requests.length > 0
    if (!hasUrgent || !sound || shiftStatus === 'on_break') return
    playChime()
    const bellLoop = setInterval(() => {
      playChime()
    }, 4500)
    return () => clearInterval(bellLoop)
  }, [orders, requests, sound, shiftStatus])

  // Instant Neon Realtime WebSocket sync (zero polling while live; calm 30s fallback if disconnected)
  const fallbackCheck = useCallback(async () => {
    try {
      const res = await fetch('/api/orders/version', { cache: 'no-store' })
      if (!res.ok) return
      const { version } = (await res.json()) as { version: number }
      if (version !== versionRef.current) await refreshAll(true)
    } catch {
      /* transient */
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

  async function updateStatus(
    orderId: string,
    status: string,
    reason?: string,
    markAsWaste?: boolean,
  ): Promise<{ ok: boolean; error?: string }> {
    // Optimistic instant update — rolls back cleanly if the server rejects!
    const prevOrders = orders
    const prevSessions = sessions
    setActionError('')
    setOrders((cur) =>
      cur.map((o) =>
        o.id === orderId
          ? {
              ...o,
              status: status as OrderWithItems['status'],
              verifiedAt: status === 'sent_to_kitchen' ? new Date().toISOString() : o.verifiedAt,
              servedAt: status === 'served' ? new Date().toISOString() : o.servedAt,
            }
          : o,
      ),
    )

    try {
      const res = await fetch(`/api/orders/${orderId}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ status, reason, markAsWaste }),
      })
      if (!res.ok) {
        const d = (await res.json().catch(() => ({}))) as { error?: string }
        const msg = d.error ?? 'Action failed — reverted.'
        setOrders(prevOrders)
        setSessions(prevSessions)
        setActionError(msg)
        return { ok: false, error: msg }
      }
      void refreshAll(false)
      return { ok: true }
    } catch {
      setOrders(prevOrders)
      setSessions(prevSessions)
      const msg = 'Connection issue — reverted.'
      setActionError(msg)
      return { ok: false, error: msg }
    }
  }

  async function confirmCancelOrder(e: React.FormEvent) {
    e.preventDefault()
    if (!cancelTarget) return
    const finalReason =
      cancelReason === 'Other' ? cancelOtherNote.trim() : cancelReason.trim()
    if (!cancelReason) {
      setCancelError('Please select a cancellation reason.')
      return
    }
    if (finalReason.length < 3) {
      setCancelError('Please specify a short reason (at least 3 characters).')
      return
    }
    setCancelError('')
    const res = await updateStatus(cancelTarget.id, 'cancelled', finalReason, cancelWaste)
    if (!res.ok) {
      setCancelError(res.error ?? 'Could not cancel order.')
      return
    }
    setCancelTarget(null)
    setCancelReason('')
    setCancelOtherNote('')
    setCancelWaste(false)
  }

  async function markSessionPaid(sessionId: string) {
    const prevSessions = sessions
    setActionError('')
    setSessions((cur) => cur.filter((s) => s.id !== sessionId))
    try {
      const res = await fetch(`/api/orders/${sessionId}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ closeSessionId: sessionId }),
      })
      if (!res.ok) {
        const d = (await res.json().catch(() => ({}))) as { error?: string }
        setSessions(prevSessions)
        setActionError(d.error ?? 'Cannot mark paid yet — all orders must be served first.')
        return
      }
      void refreshAll(false)
    } catch {
      setSessions(prevSessions)
      setActionError('Connection issue — bill was not closed.')
    }
  }

  async function resolveRequest(reqId: string) {
    const prevRequests = requests
    setRequests((cur) => cur.filter((r) => r.id !== reqId))
    try {
      const res = await fetch(`/api/orders/${reqId}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ resolveRequestId: reqId }),
      })
      if (!res.ok) {
        setRequests(prevRequests)
        setActionError('Could not dismiss alert — reverted.')
        return
      }
      void refreshAll(false)
    } catch {
      setRequests(prevRequests)
      setActionError('Connection issue — alert restored.')
    }
  }

  async function submitWaiterOrder(e: React.FormEvent) {
    e.preventDefault()
    setCreateError('')
    const lines = Object.entries(cart)
      .filter(([, q]) => q > 0)
      .map(([menuItemId, quantity]) => ({
        menuItemId,
        quantity,
        selectedModifiers: cartMods[menuItemId] ?? [],
      }))
    if (!tableInput.trim()) return setCreateError('Enter table number.')
    if (lines.length === 0) return setCreateError('Add at least one dish.')

    setCreating(true)
    try {
      const idemKey = `wtr_${tableInput.trim().replace(/\W+/g, '')}_${JSON.stringify(lines).length}_${Math.floor(Date.now() / 10_000)}`
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'idempotency-key': idemKey,
        },
        body: JSON.stringify({
          tableLabel: tableInput.trim(),
          guestName: guestName.trim() || undefined,
          notes: orderNote.trim() || undefined,
          idempotencyKey: idemKey,
          items: lines,
        }),
      })
      const data = (await res.json()) as { ok?: boolean; error?: string }
      if (!res.ok || !data.ok) {
        setCreateError(data.error ?? 'Could not create order.')
        return
      }
      setCart({})
      setCartMods({})
      setTableInput('')
      setGuestName('')
      setOrderNote('')
      setNewOrderOpen(false)
      await refreshAll(false)
    } finally {
      setCreating(false)
    }
  }

  // Strictly sorted urgent-first priority queue (oldest waiting always on top within each rank!)
  const priorityQueue = useMemo<PriorityItem[]>(() => {
    const items: PriorityItem[] = []
    for (const o of orders) {
      if (o.status === 'ready') {
        items.push({ kind: 'ready', rank: 1, timeMs: new Date(o.readyAt ?? o.createdAt).getTime(), order: o })
      } else if (o.status === 'pending_verification') {
        items.push({ kind: 'verify', rank: 3, timeMs: new Date(o.createdAt).getTime(), order: o })
      }
    }
    for (const req of requests) {
      items.push({ kind: 'ping', rank: 2, timeMs: new Date(req.createdAt).getTime(), request: req })
    }
    items.sort((a, b) => (a.rank !== b.rank ? a.rank - b.rank : a.timeMs - b.timeMs))
    return items
  }, [orders, requests])

  const activeInKitchen = orders.filter((o) => o.status === 'sent_to_kitchen' || o.status === 'preparing')
  const readyCount = orders.filter((o) => o.status === 'ready').length
  const verifyCount = orders.filter((o) => o.status === 'pending_verification').length
  const sortedSessions = useMemo(
    () =>
      [...sessions].sort((a, b) => {
        if (a.status === 'bill_requested' && b.status !== 'bill_requested') return -1
        if (b.status === 'bill_requested' && a.status !== 'bill_requested') return 1
        if (a.canMarkPaid && !b.canMarkPaid) return -1
        if (b.canMarkPaid && !a.canMarkPaid) return 1
        return new Date(a.openedAt).getTime() - new Date(b.openedAt).getTime()
      }),
    [sessions],
  )

  return (
    <div className="grid gap-4">
      {actionError ? (
        <div role="alert" className="flex items-center justify-between gap-2 rounded-lg border border-[#e8cdd0] bg-[#fbf3f4] px-3.5 py-2 text-[12.5px] font-medium text-[#7a1620]">
          <span>{actionError}</span>
          <button type="button" onClick={() => setActionError('')} className="text-[11.5px] underline">
            Dismiss
          </button>
        </div>
      ) : null}

      {/* Unified structured toolbar: shift status + counters + bell + new order */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-white px-3.5 py-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <ShiftBreakBar
            initialShift={initialShift}
            roleLabel="Waiter"
            compact
            onStatusChange={(next) => setShiftStatus(next?.status ?? 'ended')}
          />
          <div className="flex flex-wrap items-center gap-1.5">
            <span className={cn('inline-flex h-8 items-center rounded-lg border px-2.5 text-[12px] font-medium tabular-nums', readyCount > 0 ? 'border-[#b9dfc1] bg-[#edf7ef] text-[#1f6a32]' : 'border-line bg-paper text-muted')}>
              <strong className="mr-1 font-semibold">{readyCount}</strong> Ready
            </span>
            <span className={cn('inline-flex h-8 items-center rounded-lg border px-2.5 text-[12px] font-medium tabular-nums', requests.length > 0 ? 'border-[#e8cdd0] bg-[#fbf3f4] text-red' : 'border-line bg-paper text-muted')}>
              <strong className="mr-1 font-semibold">{requests.length}</strong> Pings
            </span>
            <span className={cn('inline-flex h-8 items-center rounded-lg border px-2.5 text-[12px] font-medium tabular-nums', verifyCount > 0 ? 'border-[#e6d6c3] bg-[#fbf7f2] text-[#9a5c1f]' : 'border-line bg-paper text-muted')}>
              <strong className="mr-1 font-semibold">{verifyCount}</strong> Verify
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              const next = !sound
              setSound(next)
              if (next) playChime()
            }}
            className="dg-btn dg-btn-outline dg-btn-sm"
          >
            {sound ? <Volume2 className="size-3.5" /> : <VolumeX className="size-3.5" />}
            {sound ? 'Bell on' : 'Muted'}
          </button>
          <button
            type="button"
            onClick={() => setNewOrderOpen(true)}
            className="dg-btn dg-btn-primary dg-btn-sm"
          >
            <Plus className="size-3.5" />
            New order
          </button>
        </div>
      </div>

      {/* Live Table Floor Map */}
      <TableFloorMap
        tables={tables}
        sessions={sessions}
        orders={orders}
        onSelectFreeTable={(label) => {
          setTableInput(label)
          setNewOrderOpen(true)
        }}
        onQrModeChanged={() => void refreshAll(false)}
      />

      {/* 1. UNIFIED URGENT PRIORITY QUEUE (ALWAYS ON TOP — MOBILE FIRST) */}
      <section className="grid gap-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-[15px] font-bold uppercase tracking-[0.04em] text-ink">
            <Bell className={cn('size-4', priorityQueue.length > 0 ? 'animate-bounce text-red' : 'text-muted')} />
            Urgent priority queue ({priorityQueue.length})
          </h2>
          <span className="text-[11.5px] text-muted">
            {realtimeStatus === 'live' ? (
              <span className="inline-flex items-center gap-1 font-medium text-[#1f6a32]">
                <span className="size-1.5 rounded-full bg-[#1f6a32]" /> Live · Ready → Pings → Verify
              </span>
            ) : (
              'Ready → Pings → Verify'
            )}
          </span>
        </div>

        {priorityQueue.length === 0 ? (
          <div className="dg-card px-5 py-7 text-center text-[13.5px] text-muted">
            All caught up! New ready dishes, table pings, and QR orders will appear here sorted by urgency.
          </div>
        ) : (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {priorityQueue.map((entry) => {
              if (entry.kind === 'ready') {
                const o = entry.order
                return (
                  <article key={`ready-${o.id}`} className="flex flex-col justify-between rounded-2xl border-2 border-[#2a7a3b] bg-[#f3f8f2] p-4 shadow-sm">
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded-full bg-[#224d28] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.06em] text-white">
                          1 · Ready to serve
                        </span>
                        <span className="font-mono text-[11.5px] font-semibold text-[#224d28]">
                          {minsAgo(o.readyAt ?? o.createdAt)}
                        </span>
                      </div>
                      <div className="mt-2.5 flex items-baseline justify-between gap-2">
                        <p className="font-mono text-[18px] font-bold text-[#1b3d20]">Table {o.tableLabel}</p>
                        <span className="font-mono text-[11.5px] text-muted">{o.orderNumber}</span>
                      </div>
                      {o.assignedToName ? (
                        <p className="text-[11.5px] font-semibold text-[#224d28]">Runner: {o.assignedToName}</p>
                      ) : null}
                      <ul className="mt-2.5 space-y-1 text-[13.5px] text-ink">
                        {o.items.map((item) => (
                          <li key={item.id}>
                            <strong className="font-mono">{item.quantity}×</strong> {item.nameSnapshot}
                            {item.isJain ? <span className="ml-1.5 rounded bg-white px-1.5 py-0.5 text-[10px] font-bold text-[#224d28]">JAIN</span> : null}
                            {item.selectedModifiers?.length ? (
                              <span className="block text-[11px] text-muted">
                                + {item.selectedModifiers.map((m) => m.option).join(', ')}
                              </span>
                            ) : null}
                          </li>
                        ))}
                      </ul>
                    </div>
                    <button
                      type="button"
                      disabled={busyId === o.id}
                      onClick={() => updateStatus(o.id, 'served')}
                      className="dg-btn mt-4 w-full bg-[#224d28] py-2.5 text-[13.5px] text-white hover:bg-[#193b1e]"
                    >
                      <CheckCircle2 className="size-4" />
                      Mark served
                    </button>
                  </article>
                )
              }

              if (entry.kind === 'ping') {
                const req = entry.request
                const isBill = req.type === 'bill'
                return (
                  <article
                    key={`ping-${req.id}`}
                    className={cn(
                      'flex flex-col justify-between rounded-2xl border-2 p-4 shadow-sm',
                      isBill ? 'border-[#b91c1c] bg-[#fbf0f1]' : 'border-[#d8a5aa] bg-[#fff5f6]',
                    )}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded-full bg-red px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.06em] text-white">
                          2 · {isBill ? 'Bill request' : 'Table ping'}
                        </span>
                        <span className="font-mono text-[11.5px] font-semibold text-red">{minsAgo(req.createdAt)}</span>
                      </div>
                      <p className="mt-2.5 font-mono text-[18px] font-bold text-ink">Table {req.tableLabel}</p>
                      <p className="mt-1 text-[14px] font-semibold text-[#7a1620]">
                        {REQUEST_LABELS[req.type] ?? req.type}
                      </p>
                      {req.note ? <p className="mt-1 text-[12px] text-muted">{req.note}</p> : null}
                    </div>
                    <button
                      type="button"
                      disabled={busyId === req.id}
                      onClick={() => resolveRequest(req.id)}
                      className="dg-btn mt-4 w-full border border-line bg-white py-2.5 text-[13.5px] font-semibold text-ink hover:border-ink"
                    >
                      Done / Attended
                    </button>
                  </article>
                )
              }

              const o = entry.order
              return (
                <article key={`verify-${o.id}`} className="flex flex-col justify-between rounded-2xl border-2 border-[#c88d42] bg-[#fbf7f2] p-4 shadow-sm">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded-full bg-[#9a5c1f] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.06em] text-white">
                        3 · Verify QR order
                      </span>
                      <span className="font-mono text-[11.5px] font-semibold text-[#7a4b1f]">{minsAgo(o.createdAt)}</span>
                    </div>
                    <div className="mt-2.5 flex items-baseline justify-between gap-2">
                      <p className="font-mono text-[18px] font-bold text-ink">Table {o.tableLabel}</p>
                      <span className="font-mono text-[15px] font-bold text-ink">{formatInr(o.totalInr)}</span>
                    </div>
                    <p className="text-[12px] text-muted">
                      {o.guestName || 'Guest'}
                      {o.guestPhone ? ` · ${o.guestPhone}` : ''}
                      {o.assignedToName ? ` · Assigned: ${o.assignedToName}` : ''}
                    </p>
                    <ul className="mt-2.5 space-y-1 text-[13.5px]">
                      {o.items.map((item) => (
                        <li key={item.id} className="flex justify-between gap-2">
                          <span>
                            <strong className="font-mono">{item.quantity}×</strong> {item.nameSnapshot}
                            {item.isJain ? <span className="ml-1.5 rounded bg-white px-1.5 py-0.5 text-[10px] font-bold text-[#224d28]">JAIN</span> : null}
                            {item.selectedModifiers?.length ? (
                              <span className="block text-[11px] text-muted">
                                + {item.selectedModifiers.map((m) => m.option).join(', ')}
                              </span>
                            ) : null}
                          </span>
                          <span className="font-mono text-[12px] text-muted">{formatInr(item.priceInrSnapshot * item.quantity)}</span>
                        </li>
                      ))}
                    </ul>
                    {o.notes ? (
                      <p className="mt-2 rounded-lg bg-white px-3 py-1.5 text-[12px] text-[#7a4b1f]">
                        Note: {o.notes}
                      </p>
                    ) : null}
                  </div>
                  <div className="mt-4 flex gap-2">
                    <button
                      type="button"
                      disabled={busyId === o.id}
                      onClick={() => updateStatus(o.id, 'sent_to_kitchen')}
                      className="dg-btn dg-btn-primary flex-1 py-2.5 text-[13px]"
                    >
                      <ClipboardCheck className="size-4" />
                      Approve → Kitchen
                    </button>
                    <button
                      type="button"
                      disabled={busyId === o.id}
                      onClick={() => {
                        setCancelTarget(o)
                        setCancelReason('')
                        setCancelOtherNote('')
                        setCancelWaste(false)
                        setCancelError('')
                      }}
                      className="dg-btn dg-btn-outline bg-white px-3.5 py-2.5 text-[13px]"
                    >
                      Cancel
                    </button>
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </section>

      {/* 2. RESERVED TABLES & BILLS (Mark Paid locked until ALL orders are served!) */}
      {sortedSessions.length > 0 ? (
        <section className="grid gap-3">
          <h2 className="text-[15px] font-semibold text-ink">
            Reserved tables &amp; bills ({sortedSessions.length})
          </h2>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {sortedSessions.map((sess) => {
              const billReq = sess.status === 'bill_requested'
              return (
                <article
                  key={sess.id}
                  className={cn(
                    'rounded-2xl border p-4',
                    billReq
                      ? 'border-[#e0b8bc] bg-[#fbf0f1]'
                      : sess.canMarkPaid
                        ? 'border-[#cde0cc] bg-[#f3f8f2]'
                        : 'border-line bg-white',
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-mono text-[16px] font-bold text-ink">Table {sess.tableLabel}</p>
                      <p className="text-[12px] text-muted">
                        {sess.guestName || 'Dine-in guest'}
                        {sess.guestPhone ? ` · ${sess.guestPhone}` : ''}
                      </p>
                    </div>
                    <span
                      className={cn(
                        'dg-chip text-[10.5px]',
                        billReq
                          ? 'border-[#d8a5aa] bg-white font-bold text-red'
                          : sess.canMarkPaid
                            ? 'border-[#cde0cc] bg-white font-semibold text-[#224d28]'
                            : 'bg-paper',
                      )}
                    >
                      {billReq ? 'Bill requested' : sess.canMarkPaid ? 'All served' : 'In progress'}
                    </span>
                  </div>

                  <div className="mt-3 flex items-baseline justify-between border-t border-line/70 pt-2.5 text-[13px]">
                    <span className="text-muted">
                      {sess.orderCount} {sess.orderCount === 1 ? 'order' : 'orders'}
                      {sess.incompleteCount > 0 ? ` · ${sess.incompleteCount} open` : ''}
                    </span>
                    <span className="font-mono text-[17px] font-bold text-ink tabular-nums">
                      {formatInr(sess.totalInr)}
                    </span>
                  </div>

                  <div className="mt-3 flex gap-2">
                    <Link
                      href={`/dashboard/tables/${sess.id}/bill`}
                      target="_blank"
                      className="dg-btn dg-btn-outline dg-btn-sm flex-1 bg-white"
                    >
                      <Printer className="size-3.5" />
                      Bill
                    </Link>
                    {sess.canMarkPaid ? (
                      <button
                        type="button"
                        disabled={busyId === sess.id}
                        onClick={() => markSessionPaid(sess.id)}
                        className="dg-btn dg-btn-primary dg-btn-sm flex-1"
                      >
                        Mark Paid
                      </button>
                    ) : (
                      <span
                        title={`Serve ${sess.incompleteCount} remaining order(s) before marking paid.`}
                        className="inline-flex flex-1 items-center justify-center gap-1 rounded-full border border-line bg-stone/70 px-3 py-1.5 text-[11.5px] font-semibold text-muted"
                      >
                        <Lock className="size-3" />
                        Serve all first
                      </span>
                    )}
                  </div>
                </article>
              )
            })}
          </div>
        </section>
      ) : null}

      {/* 3. Active in Kitchen */}
      <section className="dg-card overflow-hidden">
        <div className="border-b border-line px-5 py-3.5">
          <h2 className="text-[15px] font-semibold">Cooking in kitchen ({activeInKitchen.length})</h2>
        </div>
        {activeInKitchen.length === 0 ? (
          <p className="px-5 py-6 text-[13px] text-muted">Nothing cooking right now.</p>
        ) : (
          <ul className="divide-y divide-[#efeae3]">
            {activeInKitchen.map((order) => (
              <li key={order.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3">
                <div>
                  <p className="text-[13.5px] font-semibold">
                    Table {order.tableLabel} · <span className="font-mono text-[12px] text-muted">{order.orderNumber}</span>
                  </p>
                  <p className="text-[12px] text-muted">
                    {order.items.reduce((s, i) => s + i.quantity, 0)} items · {minsAgo(order.createdAt)}
                    {order.assignedToName ? ` · ${order.assignedToName}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="dg-chip bg-paper capitalize">{order.status.replace(/_/g, ' ')}</span>
                  <Link href={`/dashboard/orders/${order.id}/print`} target="_blank" className="text-muted hover:text-ink" title="Print KOT">
                    <Printer className="size-4" />
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Walk-in New Order Modal */}
      {newOrderOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1e100f]/45 p-4 backdrop-blur-[2px]">
          <form onSubmit={submitWaiterOrder} className="dg-card flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden">
            <div className="flex items-center justify-between border-b border-line px-5 py-4">
              <h2 className="font-display text-[24px]">Punch table order</h2>
              <button type="button" onClick={() => setNewOrderOpen(false)} className="text-muted hover:text-ink">
                <X className="size-5" />
              </button>
            </div>
            <div className="no-scrollbar flex-1 overflow-y-auto p-5 grid gap-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1 block text-[12px] font-semibold">Table number *</span>
                  <input className="dg-input font-mono" value={tableInput} onChange={(e) => setTableInput(e.target.value)} placeholder="T4" required />
                </label>
                <label className="block">
                  <span className="mb-1 block text-[12px] font-semibold">Guest name (optional)</span>
                  <input className="dg-input" value={guestName} onChange={(e) => setGuestName(e.target.value)} placeholder="Walk-in" />
                </label>
              </div>
              <label className="block">
                <span className="mb-1 block text-[12px] font-semibold">Kitchen note</span>
                <input className="dg-input" value={orderNote} onChange={(e) => setOrderNote(e.target.value)} placeholder="Less spicy, serve together…" />
              </label>

              <div className="grid gap-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
                  <input
                    type="search"
                    value={menuSearch}
                    onChange={(e) => setMenuSearch(e.target.value)}
                    placeholder="Search dishes…"
                    className="dg-input py-2 pl-9 text-[13px]"
                    aria-label="Search dishes"
                  />
                </div>
                <p className="text-[12px] font-semibold text-muted">Menu items</p>
                {menuItems
                  .filter((m) => {
                    if (!m.isAvailable) return false
                    const q = menuSearch.trim().toLowerCase()
                    if (!q) return true
                    return m.name.toLowerCase().includes(q) || m.categoryName.toLowerCase().includes(q)
                  })
                  .map((item) => {
                  const qty = cart[item.id] ?? 0
                  const mods = cartMods[item.id] ?? []
                  return (
                    <div key={item.id} className="rounded-xl border border-line px-3 py-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-[13px] font-semibold">{item.name}</p>
                          <p className="text-[11.5px] text-muted">{item.categoryName} · {formatInr(item.priceInr)}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          <button type="button" onClick={() => setCart((c) => ({ ...c, [item.id]: Math.max(0, (c[item.id] ?? 0) - 1) }))} className="size-7 rounded-full border border-line font-bold">−</button>
                          <span className="w-4 text-center font-mono text-[13px]">{qty}</span>
                          <button type="button" onClick={() => setCart((c) => ({ ...c, [item.id]: (c[item.id] ?? 0) + 1 }))} className="size-7 rounded-full border border-line bg-paper font-bold">+</button>
                        </div>
                      </div>
                      {qty > 0 && item.modifierGroups && item.modifierGroups.length > 0 ? (
                        <div className="mt-2 grid gap-1.5 border-t border-line/60 pt-2">
                          {item.modifierGroups.map((grp) => (
                            <div key={grp.name} className="flex flex-wrap items-center gap-1">
                              <span className="mr-1 text-[10.5px] font-semibold text-muted">
                                {grp.name}{grp.required ? '*' : ''}:
                              </span>
                              {grp.options.map((opt) => {
                                const active = mods.some((m) => m.group === grp.name && m.option === opt.name)
                                return (
                                  <button
                                    key={opt.name}
                                    type="button"
                                    onClick={() => {
                                      setCartMods((prev) => {
                                        const cur = prev[item.id] ?? []
                                        if (grp.multi) {
                                          return {
                                            ...prev,
                                            [item.id]: active
                                              ? cur.filter((m) => !(m.group === grp.name && m.option === opt.name))
                                              : [...cur, { group: grp.name, option: opt.name, priceInr: opt.priceInr }],
                                          }
                                        }
                                        const without = cur.filter((m) => m.group !== grp.name)
                                        return {
                                          ...prev,
                                          [item.id]:
                                            active && !grp.required
                                              ? without
                                              : [...without, { group: grp.name, option: opt.name, priceInr: opt.priceInr }],
                                        }
                                      })
                                    }}
                                    className={cn(
                                      'rounded-full border px-2 py-0.5 text-[10.5px] font-medium transition-colors',
                                      active ? 'border-ink bg-ink text-white' : 'border-line bg-white text-ink',
                                    )}
                                  >
                                    {opt.name}
                                    {opt.priceInr > 0 ? ` +₹${opt.priceInr}` : ''}
                                  </button>
                                )
                              })}
                            </div>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  )
                })}
              </div>
              {createError ? <p className="text-[13px] font-medium text-red">{createError}</p> : null}
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-line px-5 py-3.5">
              <button type="button" onClick={() => setNewOrderOpen(false)} className="dg-btn dg-btn-outline dg-btn-sm">Cancel</button>
              <button type="submit" disabled={creating} className="dg-btn dg-btn-primary dg-btn-sm">
                {creating ? 'Sending…' : 'Send to kitchen'}
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {cancelTarget ? (
        <Modal
          title={`Cancel order ${cancelTarget.orderNumber}?`}
          onClose={() => {
            if (busyId !== cancelTarget.id) setCancelTarget(null)
          }}
          widthClass="max-w-md"
        >
          <form onSubmit={confirmCancelOrder} className="grid gap-3.5">
            <p className="text-[12.5px] text-muted">
              Table <strong className="font-mono text-ink">{cancelTarget.tableLabel}</strong> ·{' '}
              <strong className="font-mono text-ink">{formatInr(cancelTarget.totalInr)}</strong> — the
              guest&apos;s live order screen will update immediately with the reason below.
            </p>

            <SelectMenu
              label="Cancellation reason"
              options={CANCEL_REASON_OPTIONS}
              defaultValue={cancelReason}
              placeholder="Choose a reason…"
              onChange={(val) => {
                setCancelReason(val)
                setCancelError('')
              }}
            />

            {cancelReason === 'Other' ? (
              <label className="grid gap-1">
                <span className="text-[12px] font-semibold text-ink">Specify reason (required)</span>
                <input
                  type="text"
                  required
                  minLength={3}
                  maxLength={240}
                  autoFocus
                  value={cancelOtherNote}
                  onChange={(e) => {
                    setCancelOtherNote(e.target.value)
                    setCancelError('')
                  }}
                  placeholder="Enter short reason…"
                  className="dg-input py-2 text-[13px]"
                />
              </label>
            ) : null}

            {['preparing', 'ready', 'served'].includes(cancelTarget.status) ? (
              <label className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-[12px] text-amber-900">
                <input
                  type="checkbox"
                  checked={cancelWaste}
                  onChange={(e) => setCancelWaste(e.target.checked)}
                  className="mt-0.5 accent-red"
                />
                <span>
                  Mark prepared items as waste (do not return to sellable stock).
                </span>
              </label>
            ) : null}

            {cancelError ? (
              <p role="alert" className="text-[12px] font-semibold text-red">
                {cancelError}
              </p>
            ) : null}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={busyId === cancelTarget.id}
                onClick={() => setCancelTarget(null)}
                className="dg-btn dg-btn-outline dg-btn-sm"
              >
                Keep order
              </button>
              <button
                type="submit"
                disabled={
                  busyId === cancelTarget.id ||
                  !cancelReason ||
                  (cancelReason === 'Other' && cancelOtherNote.trim().length < 3)
                }
                className="dg-btn dg-btn-sm bg-[#b42334] text-white hover:bg-[#8f1b28] disabled:opacity-50"
              >
                {busyId === cancelTarget.id ? 'Cancelling…' : 'Confirm cancel'}
              </button>
            </div>
          </form>
        </Modal>
      ) : null}
    </div>
  )
}
