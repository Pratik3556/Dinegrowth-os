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
import { SHIFT_CHANGED_EVENT } from '@/components/dashboard/shift-header-control'
import { TableFloorMap } from '@/components/dashboard/table-floor-map'
import { useOrdersRealtime } from '@/lib/hooks/use-orders-realtime'
import { Modal } from '@/components/ui/modal'
import { SelectMenu } from '@/components/ui/select-menu'
import { toast } from '@/components/ui/toast'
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
  | { kind: 'bill'; rank: 2; timeMs: number; request: ServiceReq }
  | { kind: 'ping'; rank: 3; timeMs: number; request: ServiceReq }
  | { kind: 'verify'; rank: 4; timeMs: number; order: OrderWithItems }

type QueueFilter = 'all' | 'ready' | 'bill' | 'ping' | 'verify'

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
  const [queueFilter, setQueueFilter] = useState<QueueFilter>('all')
  const [busyId, setBusyId] = useState<string | null>(null)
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

  // Stay synced when user punches in, takes a break, or ends shift from the top header bar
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
        toast.error(msg)
        return { ok: false, error: msg }
      }
      void refreshAll(false)
      return { ok: true }
    } catch {
      setOrders(prevOrders)
      setSessions(prevSessions)
      const msg = 'Connection issue — reverted.'
      toast.error(msg)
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
        toast.error(d.error ?? 'Cannot mark paid yet — all orders must be served first.')
        return
      }
      toast.success('Bill marked paid — QR set to 5m Review mode.')
      void refreshAll(false)
    } catch {
      setSessions(prevSessions)
      toast.error('Connection issue — bill was not closed.')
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
        toast.error('Could not dismiss alert — reverted.')
        return
      }
      void refreshAll(false)
    } catch {
      setRequests(prevRequests)
      toast.error('Connection issue — alert restored.')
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

  // Strictly sorted urgent-first priority queue with FIFO ordering (oldest waiting always first inside each tier!)
  const priorityQueue = useMemo<PriorityItem[]>(() => {
    const items: PriorityItem[] = []
    for (const o of orders) {
      if (o.status === 'ready') {
        items.push({ kind: 'ready', rank: 1, timeMs: new Date(o.readyAt ?? o.createdAt).getTime(), order: o })
      } else if (o.status === 'pending_verification') {
        items.push({ kind: 'verify', rank: 4, timeMs: new Date(o.createdAt).getTime(), order: o })
      }
    }
    for (const req of requests) {
      if (req.type === 'bill') {
        items.push({ kind: 'bill', rank: 2, timeMs: new Date(req.createdAt).getTime(), request: req })
      } else {
        items.push({ kind: 'ping', rank: 3, timeMs: new Date(req.createdAt).getTime(), request: req })
      }
    }
    items.sort((a, b) => (a.rank !== b.rank ? a.rank - b.rank : a.timeMs - b.timeMs))
    return items
  }, [orders, requests])

  const filteredQueue = useMemo(
    () => (queueFilter === 'all' ? priorityQueue : priorityQueue.filter((item) => item.kind === queueFilter)),
    [priorityQueue, queueFilter],
  )

  const activeInKitchen = useMemo(
    () =>
      orders
        .filter((o) => o.status === 'sent_to_kitchen' || o.status === 'preparing')
        .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()),
    [orders],
  )
  const readyCount = useMemo(() => orders.filter((o) => o.status === 'ready').length, [orders])
  const billReqCount = useMemo(() => requests.filter((r) => r.type === 'bill').length, [requests])
  const pingCount = useMemo(() => requests.filter((r) => r.type !== 'bill').length, [requests])
  const verifyCount = useMemo(() => orders.filter((o) => o.status === 'pending_verification').length, [orders])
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

  function scrollToSection(sectionId: string) {
    document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <div className="grid gap-2.5 pb-20 lg:gap-3 lg:pb-0">
      {/* Razor-thin utility toolbar: shift controls now live cleanly in the top header bar */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-[11.5px] text-muted">
          {realtimeStatus === 'live' ? (
            <span className="inline-flex items-center gap-1 font-medium text-[#1f6a32]">
              <span className="size-1.5 rounded-full bg-[#1f6a32]" /> Live · FIFO · P1→P4
            </span>
          ) : (
            <span>FIFO · P1→P4</span>
          )}
          {shiftStatus === 'on_break' ? (
            <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10.5px] font-semibold text-amber-800">
              Alerts paused (break)
            </span>
          ) : null}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              const next = !sound
              setSound(next)
              if (next) playChime()
            }}
            aria-label={sound ? 'Mute bell' : 'Turn bell on'}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-paper px-2.5 text-[12px] font-medium text-ink hover:border-ink/40"
          >
            {sound ? <Volume2 className="size-3.5" /> : <VolumeX className="size-3.5 text-muted" />}
            <span className="hidden sm:inline">{sound ? 'Bell on' : 'Muted'}</span>
          </button>
          <button
            type="button"
            onClick={() => setNewOrderOpen(true)}
            className="inline-flex h-8 items-center gap-1 rounded-lg bg-red px-3 text-[12px] font-semibold text-white hover:opacity-90"
          >
            <Plus className="size-3.5" />
            <span>New order</span>
          </button>
        </div>
      </div>

      {/* Mobile: Priority Queue TOP -> Kitchen -> Bills -> Floor Map BOTTOM
          Desktop: 12-col split command view: Queue + Kitchen LEFT | Bills + Floor Map RIGHT */}
      <div className="grid gap-3 lg:grid-cols-12 lg:items-start">
        <div className="grid gap-3 lg:col-span-7 xl:col-span-8">
          <section id="waiter-queue" className="overflow-hidden rounded-xl border border-line bg-white scroll-mt-16">
            <div className="flex flex-col gap-2 border-b border-line px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center justify-between gap-2">
                <h2 className="flex items-center gap-1.5 text-[13px] font-bold uppercase tracking-[0.04em] text-ink">
                  <Bell className={cn('size-3.5', priorityQueue.length > 0 ? 'text-red' : 'text-muted')} />
                  Priority Queue ({filteredQueue.length})
                </h2>
                <span className="text-[10.5px] font-medium text-muted sm:hidden">FIFO · P1→P4</span>
              </div>

              <div className="no-scrollbar flex items-center gap-1 overflow-x-auto">
                {(
                  [
                    { key: 'all' as const, label: 'All', count: priorityQueue.length, activeCls: 'bg-ink text-white' },
                    { key: 'ready' as const, label: 'Ready', count: readyCount, activeCls: 'bg-[#224d28] text-white' },
                    { key: 'bill' as const, label: 'Bills', count: billReqCount, activeCls: 'bg-red text-white' },
                    { key: 'ping' as const, label: 'Pings', count: pingCount, activeCls: 'bg-red text-white' },
                    { key: 'verify' as const, label: 'Verify', count: verifyCount, activeCls: 'bg-[#9a5c1f] text-white' },
                  ]
                ).map((chip) => {
                  const active = queueFilter === chip.key
                  return (
                    <button
                      key={chip.key}
                      type="button"
                      onClick={() => setQueueFilter(chip.key)}
                      className={cn(
                        'inline-flex h-7 shrink-0 items-center rounded-md px-2 text-[11px] font-semibold tabular-nums transition-colors',
                        active ? chip.activeCls : 'bg-paper text-muted hover:text-ink',
                      )}
                    >
                      {chip.label}
                      {chip.count > 0 ? <span className="ml-1 opacity-90">{chip.count}</span> : null}
                    </button>
                  )
                })}
              </div>
            </div>

            {filteredQueue.length === 0 ? (
              <div className="px-4 py-8 text-center text-[13px] text-muted">
                {queueFilter === 'all'
                  ? 'All caught up — ready dishes, bills, pings, and QR orders will stack here in FIFO order.'
                  : 'No items in this lane right now.'}
              </div>
            ) : (
              <div className="grid divide-y divide-line md:grid-cols-2 md:gap-2.5 md:divide-y-0 md:p-3">
                {filteredQueue.map((entry, idx) => {
                  const queuePos = '#' + (idx + 1)

                  if (entry.kind === 'ready') {
                    const o = entry.order
                    return (
                      <article
                        key={'ready-' + o.id}
                        className={cn(
                          'flex flex-col justify-between border-l-4 border-l-[#2a7a3b] bg-[#f3f8f2]/70 p-3 md:rounded-xl md:border md:border-[#b9dfc1] md:border-l-4 md:border-l-[#2a7a3b]',
                          idx === 0 && 'md:ring-2 md:ring-[#2a7a3b]/20',
                        )}
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex min-w-0 items-center gap-1.5">
                              <span className="rounded bg-[#1b3d20] px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
                                {queuePos}
                              </span>
                              <span className="font-mono text-[15px] font-bold text-ink">
                                T{o.tableLabel.replace(/^t/i, '')}
                              </span>
                              <span className="rounded bg-[#224d28] px-1.5 py-0.5 text-[9.5px] font-bold uppercase text-white">
                                Ready
                              </span>
                            </div>
                            <span className="shrink-0 font-mono text-[11px] font-semibold text-[#224d28]">
                              {minsAgo(o.readyAt ?? o.createdAt)}
                            </span>
                          </div>
                          <p className="mt-1.5 text-[12.5px] leading-snug text-ink">
                            {o.items
                              .map((i) => i.quantity + '× ' + i.nameSnapshot + (i.isJain ? ' (Jain)' : ''))
                              .join(', ')}
                          </p>
                          {o.assignedToName ? (
                            <p className="mt-0.5 text-[11px] text-[#224d28]">Runner: {o.assignedToName}</p>
                          ) : null}
                        </div>
                        <button
                          type="button"
                          disabled={busyId === o.id}
                          onClick={() => updateStatus(o.id, 'served')}
                          className="mt-2.5 inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-lg bg-[#224d28] px-3 text-[12.5px] font-semibold text-white hover:bg-[#193b1e]"
                        >
                          <CheckCircle2 className="size-3.5" />
                          Mark served
                        </button>
                      </article>
                    )
                  }

                  if (entry.kind === 'bill' || entry.kind === 'ping') {
                    const req = entry.request
                    const isBill = entry.kind === 'bill'
                    return (
                      <article
                        key={entry.kind + '-' + req.id}
                        className={cn(
                          'flex flex-col justify-between border-l-4 p-3 md:rounded-xl md:border md:border-l-4',
                          isBill
                            ? 'border-l-red bg-[#fbf0f1]/80 md:border-[#e0b8bc] md:border-l-red'
                            : 'border-l-[#d85a68] bg-[#fff5f6]/80 md:border-[#ebd0d3] md:border-l-[#d85a68]',
                          idx === 0 && 'md:ring-2 md:ring-red/15',
                        )}
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex min-w-0 items-center gap-1.5">
                              <span className="rounded bg-ink px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
                                {queuePos}
                              </span>
                              <span className="font-mono text-[15px] font-bold text-ink">
                                T{req.tableLabel.replace(/^t/i, '')}
                              </span>
                              <span className="rounded bg-red px-1.5 py-0.5 text-[9.5px] font-bold uppercase text-white">
                                {isBill ? 'Bill' : 'Ping'}
                              </span>
                            </div>
                            <span className="shrink-0 font-mono text-[11px] font-semibold text-red">
                              {minsAgo(req.createdAt)}
                            </span>
                          </div>
                          <p className="mt-1.5 text-[12.5px] font-semibold text-[#7a1620]">
                            {REQUEST_LABELS[req.type] ?? req.type}
                          </p>
                          {req.note ? <p className="mt-0.5 text-[11.5px] text-muted">{req.note}</p> : null}
                        </div>
                        <button
                          type="button"
                          disabled={busyId === req.id}
                          onClick={() => resolveRequest(req.id)}
                          className="mt-2.5 inline-flex min-h-[38px] w-full items-center justify-center rounded-lg border border-line bg-white px-3 text-[12.5px] font-semibold text-ink hover:border-ink"
                        >
                          {isBill ? 'Bill attended' : 'Mark done'}
                        </button>
                      </article>
                    )
                  }

                  const o = entry.order
                  return (
                    <article
                      key={'verify-' + o.id}
                      className={cn(
                        'flex flex-col justify-between border-l-4 border-l-[#c88d42] bg-[#fbf7f2]/85 p-3 md:rounded-xl md:border md:border-[#e6d6c3] md:border-l-4 md:border-l-[#c88d42]',
                        idx === 0 && 'md:ring-2 md:ring-[#c88d42]/20',
                      )}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-1.5">
                            <span className="rounded bg-[#7a4b1f] px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
                              {queuePos}
                            </span>
                            <span className="font-mono text-[15px] font-bold text-ink">
                              T{o.tableLabel.replace(/^t/i, '')}
                            </span>
                            <span className="rounded bg-[#9a5c1f] px-1.5 py-0.5 text-[9.5px] font-bold uppercase text-white">
                              Verify
                            </span>
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            <span className="font-mono text-[12.5px] font-bold text-ink">
                              {formatInr(o.totalInr)}
                            </span>
                            <span className="font-mono text-[11px] font-semibold text-[#7a4b1f]">
                              {minsAgo(o.createdAt)}
                            </span>
                          </div>
                        </div>
                        <p className="mt-1.5 text-[12.5px] leading-snug text-ink">
                          {o.items
                            .map((i) => i.quantity + '× ' + i.nameSnapshot + (i.isJain ? ' (Jain)' : ''))
                            .join(', ')}
                        </p>
                        {o.notes ? (
                          <p className="mt-1 text-[11.5px] font-medium text-[#7a4b1f]">Note: {o.notes}</p>
                        ) : null}
                      </div>
                      <div className="mt-2.5 flex gap-1.5">
                        <button
                          type="button"
                          disabled={busyId === o.id}
                          onClick={() => updateStatus(o.id, 'sent_to_kitchen')}
                          className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1 rounded-lg bg-red px-3 text-[12px] font-semibold text-white hover:opacity-90"
                        >
                          <ClipboardCheck className="size-3.5" />
                          Approve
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
                          className="inline-flex min-h-[38px] items-center justify-center rounded-lg border border-line bg-white px-3 text-[12px] font-medium text-ink hover:border-ink"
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

          <section id="waiter-kitchen" className="overflow-hidden rounded-xl border border-line bg-white scroll-mt-16">
            <div className="flex items-center justify-between border-b border-line px-3.5 py-2.5">
              <h2 className="text-[13px] font-semibold text-ink">
                In Kitchen ({activeInKitchen.length})
              </h2>
              <span className="text-[11px] text-muted">Oldest ticket first</span>
            </div>
            {activeInKitchen.length === 0 ? (
              <p className="px-3.5 py-4 text-[12.5px] text-muted">Nothing cooking right now.</p>
            ) : (
              <ul className="divide-y divide-line">
                {activeInKitchen.map((order) => (
                  <li key={order.id} className="flex items-center justify-between gap-2 px-3.5 py-2">
                    <div className="min-w-0">
                      <p className="truncate text-[12.5px] font-semibold text-ink">
                        T{order.tableLabel.replace(/^t/i, '')} ·{' '}
                        <span className="font-mono text-[11px] font-normal text-muted">
                          {order.orderNumber}
                        </span>{' '}
                        <span className="text-[11.5px] font-normal text-muted">
                          ({order.items.reduce((s, i) => s + i.quantity, 0)} items · {minsAgo(order.createdAt)})
                        </span>
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="rounded bg-paper px-2 py-0.5 text-[10.5px] font-medium capitalize text-muted">
                        {order.status.replace(/_/g, ' ')}
                      </span>
                      <Link
                        href={'/dashboard/orders/' + order.id + '/print'}
                        target="_blank"
                        className="text-muted hover:text-ink"
                        title="Print KOT"
                      >
                        <Printer className="size-3.5" />
                      </Link>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <div className="grid gap-3 lg:col-span-5 xl:col-span-4">
          <section id="waiter-bills" className="overflow-hidden rounded-xl border border-line bg-white scroll-mt-16">
            <div className="flex items-center justify-between border-b border-line px-3.5 py-2.5">
              <h2 className="text-[13px] font-semibold text-ink">
                Open Bills ({sortedSessions.length})
              </h2>
              <span className="text-[11px] text-muted">Bill requests first</span>
            </div>
            {sortedSessions.length === 0 ? (
              <p className="px-3.5 py-4 text-[12.5px] text-muted">No open tables right now.</p>
            ) : (
              <ul className="divide-y divide-line">
                {sortedSessions.map((sess) => {
                  const billReq = sess.status === 'bill_requested'
                  return (
                    <li
                      key={sess.id}
                      className={cn(
                        'grid gap-2 px-3.5 py-2.5',
                        billReq ? 'bg-[#fbf0f1]/70' : sess.canMarkPaid ? 'bg-[#f3f8f2]/70' : 'bg-white',
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="flex items-center gap-1.5 text-[13px] font-bold text-ink">
                            <span className="font-mono">T{sess.tableLabel.replace(/^t/i, '')}</span>
                            <span
                              className={cn(
                                'rounded px-1.5 py-0.5 text-[9.5px] font-semibold',
                                billReq
                                  ? 'bg-red text-white'
                                  : sess.canMarkPaid
                                    ? 'bg-[#224d28] text-white'
                                    : 'bg-paper text-muted',
                              )}
                            >
                              {billReq ? 'Bill' : sess.canMarkPaid ? 'Ready' : sess.incompleteCount + ' open'}
                            </span>
                          </p>
                          <p className="truncate text-[11px] text-muted">
                            {sess.guestName || 'Guest'} · {sess.orderCount}{' '}
                            {sess.orderCount === 1 ? 'order' : 'orders'}
                          </p>
                        </div>
                        <span className="shrink-0 font-mono text-[15px] font-bold text-ink tabular-nums">
                          {formatInr(sess.totalInr)}
                        </span>
                      </div>
                      <div className="flex gap-1.5">
                        <Link
                          href={'/dashboard/tables/' + sess.id + '/bill'}
                          target="_blank"
                          className="inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-lg border border-line bg-white text-[11.5px] font-semibold text-ink hover:border-ink"
                        >
                          <Printer className="size-3" />
                          Bill
                        </Link>
                        {sess.canMarkPaid ? (
                          <button
                            type="button"
                            disabled={busyId === sess.id}
                            onClick={() => markSessionPaid(sess.id)}
                            className="inline-flex h-8 flex-1 items-center justify-center rounded-lg bg-red text-[11.5px] font-semibold text-white hover:opacity-90"
                          >
                            Mark Paid
                          </button>
                        ) : (
                          <span className="inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-lg border border-line bg-paper text-[10.5px] font-medium text-muted">
                            <Lock className="size-3" />
                            Serve first
                          </span>
                        )}
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
          </section>

          <div id="waiter-floor" className="scroll-mt-16">
            <TableFloorMap
              tables={tables}
              sessions={sessions}
              orders={orders}
              compact
              onSelectFreeTable={(label) => {
                setTableInput(label)
                setNewOrderOpen(true)
              }}
              onQrModeChanged={() => void refreshAll(false)}
            />
          </div>
        </div>
      </div>

      <nav
        aria-label="Waiter quick sections"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-line bg-white/95 px-1.5 py-1.5 backdrop-blur-md lg:hidden"
      >
        <button
          type="button"
          onClick={() => scrollToSection('waiter-queue')}
          className="flex flex-col items-center justify-center rounded-lg py-1 text-[10.5px] font-semibold text-ink active:bg-paper"
        >
          <span>Queue</span>
          <span className={cn('text-[10px] font-bold tabular-nums', priorityQueue.length > 0 ? 'text-red' : 'text-muted')}>
            {priorityQueue.length}
          </span>
        </button>
        <button
          type="button"
          onClick={() => scrollToSection('waiter-bills')}
          className="flex flex-col items-center justify-center rounded-lg py-1 text-[10.5px] font-semibold text-ink active:bg-paper"
        >
          <span>Bills</span>
          <span className="text-[10px] text-muted tabular-nums">{sortedSessions.length}</span>
        </button>
        <button
          type="button"
          onClick={() => setNewOrderOpen(true)}
          className="mx-1 flex items-center justify-center rounded-xl bg-red py-1.5 text-[11px] font-bold text-white shadow-sm active:opacity-90"
        >
          + Order
        </button>
        <button
          type="button"
          onClick={() => scrollToSection('waiter-kitchen')}
          className="flex flex-col items-center justify-center rounded-lg py-1 text-[10.5px] font-semibold text-ink active:bg-paper"
        >
          <span>Kitchen</span>
          <span className="text-[10px] text-muted tabular-nums">{activeInKitchen.length}</span>
        </button>
        <button
          type="button"
          onClick={() => scrollToSection('waiter-floor')}
          className="flex flex-col items-center justify-center rounded-lg py-1 text-[10.5px] font-semibold text-ink active:bg-paper"
        >
          <span>Floor</span>
          <span className="text-[10px] text-muted tabular-nums">{tables.length}</span>
        </button>
      </nav>

      {/* Walk-in New Order Modal (mobile slide-up sheet / desktop centered) */}
      {newOrderOpen ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-[#1e100f]/45 sm:items-center sm:p-4 backdrop-blur-[2px]">
          <form onSubmit={submitWaiterOrder} className="dg-sheet-up dg-card flex max-h-[88dvh] w-full max-w-xl flex-col overflow-hidden rounded-t-[24px] sm:max-h-[90vh] sm:rounded-2xl">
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
