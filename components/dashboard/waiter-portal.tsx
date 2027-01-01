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
    <div className="grid gap-3 pb-20 lg:gap-4 lg:pb-0">
      {/* Compact phone-first toolbar: shift + live counts + bell + new order */}
      <div className="sticky top-12 z-20 flex flex-col gap-2 rounded-xl border border-line bg-white/95 p-2.5 backdrop-blur-md sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:px-3.5 lg:static lg:bg-white">
        <div className="flex items-center justify-between gap-2 sm:justify-start">
          <ShiftBreakBar
            initialShift={initialShift}
            roleLabel="Waiter"
            compact
            onStatusChange={(next) => setShiftStatus(next?.status ?? 'ended')}
          />
          <div className="flex items-center gap-1.5 sm:hidden">
            <button
              type="button"
              onClick={() => {
                const next = !sound
                setSound(next)
                if (next) playChime()
              }}
              aria-label={sound ? 'Mute bell' : 'Turn bell on'}
              className="inline-flex size-8 items-center justify-center rounded-lg border border-line bg-paper text-ink"
            >
              {sound ? <Volume2 className="size-4" /> : <VolumeX className="size-4 text-muted" />}
            </button>
            <button
              type="button"
              onClick={() => setNewOrderOpen(true)}
              className="dg-btn dg-btn-primary h-8 px-2.5 text-[12px]"
            >
              <Plus className="size-3.5" />
              Order
            </button>
          </div>
        </div>

        {/* Tappable priority counters (filter the FIFO queue instantly) */}
        <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto">
          {(
            [
              { key: 'all' as const, label: 'All', count: priorityQueue.length, activeCls: 'border-ink bg-ink text-white', idleCls: 'border-line bg-paper text-ink' },
              { key: 'ready' as const, label: 'Ready', count: readyCount, activeCls: 'border-[#224d28] bg-[#224d28] text-white', idleCls: readyCount > 0 ? 'border-[#b9dfc1] bg-[#edf7ef] text-[#1f6a32]' : 'border-line bg-paper text-muted' },
              { key: 'bill' as const, label: 'Bills', count: billReqCount, activeCls: 'border-red bg-red text-white', idleCls: billReqCount > 0 ? 'border-[#e8cdd0] bg-[#fbf3f4] text-red' : 'border-line bg-paper text-muted' },
              { key: 'ping' as const, label: 'Pings', count: pingCount, activeCls: 'border-red bg-red text-white', idleCls: pingCount > 0 ? 'border-[#e8cdd0] bg-[#fbf3f4] text-red' : 'border-line bg-paper text-muted' },
              { key: 'verify' as const, label: 'Verify', count: verifyCount, activeCls: 'border-[#9a5c1f] bg-[#9a5c1f] text-white', idleCls: verifyCount > 0 ? 'border-[#e6d6c3] bg-[#fbf7f2] text-[#9a5c1f]' : 'border-line bg-paper text-muted' },
            ]
          ).map((chip) => {
            const active = queueFilter === chip.key
            return (
              <button
                key={chip.key}
                type="button"
                onClick={() => {
                  setQueueFilter(chip.key)
                  scrollToSection('waiter-queue')
                }}
                className={cn(
                  'inline-flex h-8 shrink-0 items-center rounded-lg border px-2.5 text-[11.5px] font-medium tabular-nums transition-colors',
                  active ? chip.activeCls : chip.idleCls,
                )}
              >
                <strong className="mr-1 font-semibold">{chip.count}</strong>
                {chip.label}
              </button>
            )
          })}
        </div>

        <div className="hidden items-center gap-2 sm:flex">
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

      {/* 1. URGENT PRIORITY QUEUE (ALWAYS ON TOP — STRICT PRIORITY + FIFO ORDER) */}
      <section id="waiter-queue" className="grid scroll-mt-28 gap-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-1.5 text-[13.5px] font-bold uppercase tracking-[0.04em] text-ink sm:text-[14.5px]">
            <Bell className={cn('size-4', priorityQueue.length > 0 ? 'animate-bounce text-red' : 'text-muted')} />
            Urgent queue ({filteredQueue.length})
          </h2>
          <span className="text-[11px] text-muted">
            {realtimeStatus === 'live' ? (
              <span className="inline-flex items-center gap-1 font-medium text-[#1f6a32]">
                <span className="size-1.5 rounded-full bg-[#1f6a32]" /> Live · FIFO · P1→P4
              </span>
            ) : (
              'FIFO · Ready → Bills → Pings → Verify'
            )}
          </span>
        </div>

        {filteredQueue.length === 0 ? (
          <div className="dg-card px-4 py-6 text-center text-[13px] text-muted">
            {queueFilter === 'all'
              ? 'All caught up! New ready dishes, bills, table pings, and QR orders will appear here first-in, first-out.'
              : 'No items in this priority lane right now.'}
          </div>
        ) : (
          <div className="grid gap-2.5 md:grid-cols-2 xl:grid-cols-3">
            {filteredQueue.map((entry, idx) => {
              const queuePos = `#${idx + 1}`
              if (entry.kind === 'ready') {
                const o = entry.order
                return (
                  <article key={`ready-${o.id}`} className={cn('flex flex-col justify-between rounded-2xl border-2 border-[#2a7a3b] bg-[#f3f8f2] p-3.5 shadow-sm', idx === 0 && 'ring-2 ring-[#2a7a3b]/20')}>
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <span className="rounded bg-[#1b3d20] px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
                            {queuePos}
                          </span>
                          <span className="rounded-full bg-[#224d28] px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.05em] text-white">
                            P1 · Ready
                          </span>
                        </div>
                        <span className="font-mono text-[11px] font-semibold text-[#224d28]">
                          {minsAgo(o.readyAt ?? o.createdAt)}
                        </span>
                      </div>
                      <div className="mt-2 flex items-baseline justify-between gap-2">
                        <p className="font-mono text-[17px] font-bold text-[#1b3d20]">Table {o.tableLabel}</p>
                        <span className="font-mono text-[11px] text-muted">{o.orderNumber}</span>
                      </div>
                      {o.assignedToName ? (
                        <p className="text-[11px] font-semibold text-[#224d28]">Runner: {o.assignedToName}</p>
                      ) : null}
                      <ul className="mt-2 space-y-0.5 text-[13px] text-ink">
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
                      className="dg-btn mt-3 min-h-[42px] w-full bg-[#224d28] py-2 text-[13px] text-white hover:bg-[#193b1e]"
                    >
                      <CheckCircle2 className="size-4" />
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
                    key={`${entry.kind}-${req.id}`}
                    className={cn(
                      'flex flex-col justify-between rounded-2xl border-2 p-3.5 shadow-sm',
                      isBill ? 'border-[#b91c1c] bg-[#fbf0f1]' : 'border-[#d8a5aa] bg-[#fff5f6]',
                      idx === 0 && 'ring-2 ring-red/20',
                    )}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <span className="rounded bg-ink px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
                            {queuePos}
                          </span>
                          <span className="rounded-full bg-red px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.05em] text-white">
                            {isBill ? 'P2 · Bill' : 'P3 · Ping'}
                          </span>
                        </div>
                        <span className="font-mono text-[11px] font-semibold text-red">{minsAgo(req.createdAt)}</span>
                      </div>
                      <p className="mt-2 font-mono text-[17px] font-bold text-ink">Table {req.tableLabel}</p>
                      <p className="mt-0.5 text-[13.5px] font-semibold text-[#7a1620]">
                        {REQUEST_LABELS[req.type] ?? req.type}
                      </p>
                      {req.note ? <p className="mt-0.5 text-[11.5px] text-muted">{req.note}</p> : null}
                    </div>
                    <button
                      type="button"
                      disabled={busyId === req.id}
                      onClick={() => resolveRequest(req.id)}
                      className="dg-btn mt-3 min-h-[42px] w-full border border-line bg-white py-2 text-[13px] font-semibold text-ink hover:border-ink"
                    >
                      {isBill ? 'Bill attended' : 'Done / Attended'}
                    </button>
                  </article>
                )
              }

              const o = entry.order
              return (
                <article key={`verify-${o.id}`} className={cn('flex flex-col justify-between rounded-2xl border-2 border-[#c88d42] bg-[#fbf7f2] p-3.5 shadow-sm', idx === 0 && 'ring-2 ring-[#c88d42]/25')}>
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <span className="rounded bg-[#7a4b1f] px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
                          {queuePos}
                        </span>
                        <span className="rounded-full bg-[#9a5c1f] px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.05em] text-white">
                          P4 · Verify
                        </span>
                      </div>
                      <span className="font-mono text-[11px] font-semibold text-[#7a4b1f]">{minsAgo(o.createdAt)}</span>
                    </div>
                    <div className="mt-2 flex items-baseline justify-between gap-2">
                      <p className="font-mono text-[17px] font-bold text-ink">Table {o.tableLabel}</p>
                      <span className="font-mono text-[14.5px] font-bold text-ink">{formatInr(o.totalInr)}</span>
                    </div>
                    <p className="text-[11.5px] text-muted">
                      {o.guestName || 'Guest'}
                      {o.guestPhone ? ` · ${o.guestPhone}` : ''}
                      {o.assignedToName ? ` · Assigned: ${o.assignedToName}` : ''}
                    </p>
                    <ul className="mt-2 space-y-0.5 text-[13px]">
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
                          <span className="font-mono text-[11.5px] text-muted">{formatInr(item.priceInrSnapshot * item.quantity)}</span>
                        </li>
                      ))}
                    </ul>
                    {o.notes ? (
                      <p className="mt-2 rounded-lg bg-white px-2.5 py-1.5 text-[11.5px] text-[#7a4b1f]">
                        Note: {o.notes}
                      </p>
                    ) : null}
                  </div>
                  <div className="mt-3 flex gap-2">
                    <button
                      type="button"
                      disabled={busyId === o.id}
                      onClick={() => updateStatus(o.id, 'sent_to_kitchen')}
                      className="dg-btn dg-btn-primary min-h-[42px] flex-1 py-2 text-[12.5px]"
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
                      className="dg-btn dg-btn-outline min-h-[42px] bg-white px-3.5 py-2 text-[12.5px]"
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

      {/* 2. RESERVED TABLES & BILLS */}
      {sortedSessions.length > 0 ? (
        <section id="waiter-bills" className="grid scroll-mt-28 gap-2.5">
          <h2 className="text-[14px] font-semibold text-ink">
            Open bills &amp; tables ({sortedSessions.length})
          </h2>
          <div className="grid gap-2.5 md:grid-cols-2 xl:grid-cols-3">
            {sortedSessions.map((sess) => {
              const billReq = sess.status === 'bill_requested'
              return (
                <article
                  key={sess.id}
                  className={cn(
                    'rounded-2xl border p-3.5',
                    billReq
                      ? 'border-[#e0b8bc] bg-[#fbf0f1]'
                      : sess.canMarkPaid
                        ? 'border-[#cde0cc] bg-[#f3f8f2]'
                        : 'border-line bg-white',
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-mono text-[15.5px] font-bold text-ink">Table {sess.tableLabel}</p>
                      <p className="text-[11.5px] text-muted">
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

                  <div className="mt-2.5 flex items-baseline justify-between border-t border-line/70 pt-2 text-[12.5px]">
                    <span className="text-muted">
                      {sess.orderCount} {sess.orderCount === 1 ? 'order' : 'orders'}
                      {sess.incompleteCount > 0 ? ` · ${sess.incompleteCount} open` : ''}
                    </span>
                    <span className="font-mono text-[16px] font-bold text-ink tabular-nums">
                      {formatInr(sess.totalInr)}
                    </span>
                  </div>

                  <div className="mt-2.5 flex gap-2">
                    <Link
                      href={`/dashboard/tables/${sess.id}/bill`}
                      target="_blank"
                      className="dg-btn dg-btn-outline dg-btn-sm min-h-[38px] flex-1 bg-white"
                    >
                      <Printer className="size-3.5" />
                      Bill
                    </Link>
                    {sess.canMarkPaid ? (
                      <button
                        type="button"
                        disabled={busyId === sess.id}
                        onClick={() => markSessionPaid(sess.id)}
                        className="dg-btn dg-btn-primary dg-btn-sm min-h-[38px] flex-1"
                      >
                        Mark Paid
                      </button>
                    ) : (
                      <span
                        title={`Serve ${sess.incompleteCount} remaining order(s) before marking paid.`}
                        className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1 rounded-full border border-line bg-stone/70 px-3 py-1.5 text-[11px] font-semibold text-muted"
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

      {/* 3. Active in Kitchen (FIFO) */}
      <section id="waiter-kitchen" className="dg-card scroll-mt-28 overflow-hidden">
        <div className="border-b border-line px-4 py-3">
          <h2 className="text-[14px] font-semibold">Cooking in kitchen ({activeInKitchen.length})</h2>
        </div>
        {activeInKitchen.length === 0 ? (
          <p className="px-4 py-5 text-[12.5px] text-muted">Nothing cooking right now.</p>
        ) : (
          <ul className="divide-y divide-[#efeae3]">
            {activeInKitchen.map((order) => (
              <li key={order.id} className="flex items-center justify-between gap-2 px-4 py-2.5">
                <div className="min-w-0">
                  <p className="truncate text-[13px] font-semibold">
                    Table {order.tableLabel} · <span className="font-mono text-[11.5px] text-muted">{order.orderNumber}</span>
                  </p>
                  <p className="text-[11.5px] text-muted">
                    {order.items.reduce((s, i) => s + i.quantity, 0)} items · {minsAgo(order.createdAt)}
                    {order.assignedToName ? ` · ${order.assignedToName}` : ''}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span className="dg-chip bg-paper text-[10.5px] capitalize">{order.status.replace(/_/g, ' ')}</span>
                  <Link href={`/dashboard/orders/${order.id}/print`} target="_blank" className="text-muted hover:text-ink" title="Print KOT">
                    <Printer className="size-4" />
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* 4. Live Table Floor Map — ALWAYS AT THE BOTTOM */}
      <div id="waiter-floor" className="scroll-mt-28">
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
      </div>

      {/* Mobile Sticky Bottom Quick-Jump Bar */}
      <nav
        aria-label="Waiter quick sections"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-line bg-white/95 px-1.5 py-1.5 backdrop-blur-md lg:hidden"
      >
        <button
          type="button"
          onClick={() => scrollToSection('waiter-queue')}
          className="relative flex flex-col items-center justify-center rounded-lg py-1 text-[10.5px] font-semibold text-ink active:bg-paper"
        >
          <span>Queue</span>
          <span className="text-[10px] font-bold text-red tabular-nums">{priorityQueue.length}</span>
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
