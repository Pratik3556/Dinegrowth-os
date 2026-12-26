'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { Bell, CheckCircle2, ClipboardCheck, Plus, Printer, Volume2, VolumeX, X } from 'lucide-react'
import { ShiftBreakBar } from '@/components/dashboard/shift-break-bar'
import type { ActiveShiftView } from '@/lib/services/shifts'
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

type TableRow = { id: string; label: string; zone: string; seats: number }
type QuickMenuItem = { id: string; name: string; priceInr: number; diet: string; isAvailable: boolean; categoryName: string }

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

function minsAgo(iso: string): string {
  const diff = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60_000))
  return diff === 0 ? 'just now' : `${diff}m ago`
}

const REQUEST_LABELS: Record<string, string> = {
  call_waiter: 'Calling waiter',
  water: 'Needs water',
  bill: 'Requested bill',
  assistance: 'Needs assistance',
}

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
  const [newOrderOpen, setNewOrderOpen] = useState(false)
  const [tableInput, setTableInput] = useState('')
  const [guestName, setGuestName] = useState('')
  const [orderNote, setOrderNote] = useState('')
  const [cart, setCart] = useState<Record<string, number>>({})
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
    if (chime && sound) playChime()
  }, [sound])

  // Continuous repeating bell — paused automatically when waiter is on break!
  useEffect(() => {
    const hasUrgent =
      orders.some((o) => o.status === 'pending_verification') || requests.length > 0
    if (!hasUrgent || !sound || shiftStatus === 'on_break') return
    playChime()
    const bellLoop = setInterval(() => {
      playChime()
    }, 4000)
    return () => clearInterval(bellLoop)
  }, [orders, requests, sound, shiftStatus])

  // Lightweight conditional polling (pauses automatically when tab is hidden)
  useEffect(() => {
    const timer = setInterval(async () => {
      if (document.visibilityState !== 'visible') return
      try {
        const res = await fetch('/api/orders/version', { cache: 'no-store' })
        if (!res.ok) return
        const { version } = (await res.json()) as { version: number }
        if (version !== versionRef.current) {
          await refreshAll(true)
        }
      } catch {
        /* transient */
      }
    }, 6000)
    return () => clearInterval(timer)
  }, [refreshAll])

  async function updateStatus(orderId: string, status: string, reason?: string) {
    setBusyId(orderId)
    try {
      await fetch(`/api/orders/${orderId}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ status, reason }),
      })
      await refreshAll(false)
    } finally {
      setBusyId(null)
    }
  }

  async function markSessionPaid(sessionId: string) {
    setBusyId(sessionId)
    try {
      await fetch(`/api/orders/${sessionId}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ closeSessionId: sessionId }),
      })
      await refreshAll(false)
    } finally {
      setBusyId(null)
    }
  }

  async function resolveRequest(reqId: string) {
    setBusyId(reqId)
    try {
      await fetch('/api/orders/service', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ resolveRequestId: reqId }),
      })
      await refreshAll(false)
    } finally {
      setBusyId(null)
    }
  }

  async function submitWaiterOrder(e: React.FormEvent) {
    e.preventDefault()
    setCreateError('')
    const lines = Object.entries(cart)
      .filter(([, q]) => q > 0)
      .map(([menuItemId, quantity]) => ({ menuItemId, quantity }))
    if (!tableInput.trim()) return setCreateError('Enter table number.')
    if (lines.length === 0) return setCreateError('Add at least one dish.')

    setCreating(true)
    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          tableLabel: tableInput.trim(),
          guestName: guestName.trim() || undefined,
          notes: orderNote.trim() || undefined,
          items: lines,
        }),
      })
      const data = (await res.json()) as { ok?: boolean; error?: string }
      if (!res.ok || !data.ok) {
        setCreateError(data.error ?? 'Could not create order.')
        return
      }
      setCart({})
      setTableInput('')
      setGuestName('')
      setOrderNote('')
      setNewOrderOpen(false)
      await refreshAll(false)
    } finally {
      setCreating(false)
    }
  }

  const pendingVerification = orders.filter((o) => o.status === 'pending_verification')
  const readyToServe = orders.filter((o) => o.status === 'ready')
  const activeInKitchen = orders.filter((o) => o.status === 'sent_to_kitchen' || o.status === 'preparing')
  const served = orders.filter((o) => o.status === 'served')
  const hasUrgentAlert = pendingVerification.length > 0 || requests.length > 0

  return (
    <div className="grid gap-6">
      <ShiftBreakBar
        initialShift={initialShift}
        roleLabel="Waiter"
        onStatusChange={(next) => setShiftStatus(next?.status ?? 'ended')}
      />

      {hasUrgentAlert && shiftStatus !== 'on_break' ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#e0b8bc] bg-[#fbf0f1] px-4 py-3 text-[13px] text-[#7a1620]"
        >
          <span className="flex items-center gap-2 font-semibold">
            <Bell className="size-4 animate-bounce text-red" />
            Bell ringing — {pendingVerification.length > 0 ? `${pendingVerification.length} order${pendingVerification.length > 1 ? 's' : ''} awaiting verification` : ''}
            {pendingVerification.length > 0 && requests.length > 0 ? ' · ' : ''}
            {requests.length > 0 ? `${requests.length} table ping${requests.length > 1 ? 's' : ''}` : ''}
          </span>
          <button
            type="button"
            onClick={() => {
              if (!sound) setSound(true)
              playChime()
            }}
            className="rounded-full border border-[#d8a5aa] bg-white px-3 py-1 text-[11.5px] font-semibold text-red hover:bg-[#fff7f8]"
          >
            {sound ? 'Ring again' : 'Unmute bell'}
          </button>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-[12.5px]">
          <span className="dg-chip bg-white">
            <span className="size-1.5 rounded-full bg-[#b37432]" />
            <span className="font-mono">{pendingVerification.length}</span> awaiting verification
          </span>
          <span className="dg-chip bg-white">
            <span className="size-1.5 rounded-full bg-[#2a7a3b]" />
            <span className="font-mono">{readyToServe.length}</span> ready to serve
          </span>
          <span className="dg-chip bg-white">
            <span className="size-1.5 rounded-full bg-red" />
            <span className="font-mono">{requests.length}</span> table pings
          </span>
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
            title="Toggle sound alert chime"
          >
            {sound ? <Volume2 className="size-4" /> : <VolumeX className="size-4" />}
            {sound ? 'Bell on' : 'Muted'}
          </button>
          <button
            type="button"
            onClick={() => setNewOrderOpen(true)}
            className="dg-btn dg-btn-primary dg-btn-sm"
          >
            <Plus className="size-4" />
            New table order
          </button>
        </div>
      </div>

      {/* Service pings */}
      {requests.length > 0 ? (
        <section className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {requests.map((req) => (
            <div key={req.id} className="flex items-center justify-between gap-3 rounded-xl border border-[#e8cdd0] bg-[#fbf3f4] px-4 py-3">
              <div className="flex items-center gap-2.5">
                <Bell className="size-4 shrink-0 text-red" />
                <div>
                  <p className="text-[13.5px] font-semibold text-ink">
                    Table {req.tableLabel} · {REQUEST_LABELS[req.type] ?? req.type}
                  </p>
                  <p className="text-[11.5px] text-muted">{minsAgo(req.createdAt)}{req.note ? ` · ${req.note}` : ''}</p>
                </div>
              </div>
              <button
                type="button"
                disabled={busyId === req.id}
                onClick={() => resolveRequest(req.id)}
                className="rounded-full border border-line bg-white px-3 py-1 text-[11.5px] font-semibold hover:border-ink"
              >
                Done
              </button>
            </div>
          ))}
        </section>
      ) : null}

      {/* Reserved Tables & Running Bills */}
      {sessions.length > 0 ? (
        <section className="grid gap-3">
          <h2 className="flex items-center gap-2 text-[16px] font-semibold text-ink">
            Reserved tables &amp; bills ({sessions.length})
          </h2>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {sessions.map((sess) => {
              const billReq = sess.status === 'bill_requested'
              return (
                <article
                  key={sess.id}
                  className={cn(
                    'rounded-2xl border p-4',
                    billReq ? 'border-[#e0b8bc] bg-[#fbf0f1]' : 'border-line bg-white',
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-mono text-[15px] font-bold text-ink">Table {sess.tableLabel}</p>
                      <p className="text-[12px] text-muted">
                        {sess.guestName || 'Dine-in guest'}
                        {sess.guestPhone ? ` · ${sess.guestPhone}` : ''}
                      </p>
                    </div>
                    <span
                      className={cn(
                        'dg-chip text-[11px]',
                        billReq ? 'border-[#d8a5aa] bg-white font-bold text-red' : 'bg-paper',
                      )}
                    >
                      {billReq ? 'Bill requested' : 'Reserved'}
                    </span>
                  </div>
                  <div className="mt-3 flex items-baseline justify-between border-t border-line/70 pt-2.5 text-[13px]">
                    <span className="text-muted">
                      {sess.orderCount} {sess.orderCount === 1 ? 'order' : 'orders'}
                    </span>
                    <span className="font-mono text-[16px] font-bold text-ink tabular-nums">
                      {formatInr(sess.totalInr)}
                    </span>
                  </div>
                  <div className="mt-3 flex gap-2">
                    <Link
                      href={`/dashboard/tables/${sess.id}/bill`}
                      target="_blank"
                      className="dg-btn dg-btn-outline dg-btn-sm flex-1"
                    >
                      <Printer className="size-3.5" />
                      Print Bill
                    </Link>
                    <button
                      type="button"
                      disabled={busyId === sess.id}
                      onClick={() => markSessionPaid(sess.id)}
                      className="dg-btn dg-btn-primary dg-btn-sm flex-1"
                    >
                      Mark Paid
                    </button>
                  </div>
                </article>
              )
            })}
          </div>
        </section>
      ) : null}

      {/* 1. Ready for pickup */}
      {readyToServe.length > 0 ? (
        <section className="grid gap-3">
          <h2 className="flex items-center gap-2 text-[15px] font-semibold text-[#224d28]">
            <CheckCircle2 className="size-4" />
            Ready at kitchen pass ({readyToServe.length})
          </h2>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {readyToServe.map((order) => (
              <article key={order.id} className="rounded-2xl border border-[#cde0cc] bg-[#f3f8f2] p-4">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[14px] font-bold text-[#224d28]">Table {order.tableLabel}</span>
                  <span className="font-mono text-[11.5px] text-muted">{order.orderNumber}</span>
                </div>
                <ul className="mt-2.5 space-y-1 text-[13px]">
                  {order.items.map((item) => (
                    <li key={item.id}>
                      <span className="font-mono font-semibold">{item.quantity}×</span> {item.nameSnapshot}
                      {item.isJain ? <span className="ml-1.5 rounded bg-white px-1.5 py-0.5 text-[10px] font-bold text-[#224d28]">JAIN</span> : null}
                    </li>
                  ))}
                </ul>
                <button
                  type="button"
                  disabled={busyId === order.id}
                  onClick={() => updateStatus(order.id, 'served')}
                  className="dg-btn mt-4 w-full bg-[#224d28] text-white hover:bg-[#193b1e] dg-btn-sm"
                >
                  Mark served
                </button>
              </article>
            ))}
          </div>
        </section>
      ) : null}

      {/* 2. Needs Waiter Verification */}
      <section className="grid gap-3">
        <h2 className="flex items-center gap-2 text-[16px] font-semibold text-ink">
          <ClipboardCheck className="size-4 text-red" />
          Awaiting verification ({pendingVerification.length})
        </h2>
        {pendingVerification.length === 0 ? (
          <div className="dg-card px-6 py-8 text-center text-[13.5px] text-muted">
            No incoming QR orders waiting right now. New guest orders appear here instantly with a chime.
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {pendingVerification.map((order) => (
              <article key={order.id} className="dg-card flex flex-col justify-between p-5 ring-1 ring-[#e6d6c3]">
                <div>
                  <div className="flex items-center justify-between gap-2 border-b border-line pb-3">
                    <div>
                      <p className="font-mono text-[15px] font-bold text-ink">Table {order.tableLabel}</p>
                      <p className="text-[11.5px] text-muted">
                        {order.orderNumber} · {minsAgo(order.createdAt)}
                        {order.guestName ? ` · ${order.guestName}` : ''}
                        {order.assignedToName ? ` · Assigned: ${order.assignedToName}` : ''}
                      </p>
                    </div>
                    <span className="font-mono text-[14px] font-semibold text-ink">{formatInr(order.totalInr)}</span>
                  </div>
                  <ul className="mt-3 space-y-1.5 text-[13.5px]">
                    {order.items.map((item) => (
                      <li key={item.id} className="flex items-baseline justify-between gap-2">
                        <span>
                          <strong className="font-mono">{item.quantity}×</strong> {item.nameSnapshot}
                          {item.isJain ? <span className="ml-1.5 rounded bg-green px-1.5 py-0.5 text-[10px] font-bold">JAIN</span> : null}
                          {item.notes ? <span className="block text-[11.5px] text-muted">Note: {item.notes}</span> : null}
                        </span>
                        <span className="font-mono text-[12px] text-muted">{formatInr(item.priceInrSnapshot * item.quantity)}</span>
                      </li>
                    ))}
                  </ul>
                  {order.notes ? (
                    <p className="mt-3 rounded-lg bg-paper px-3 py-2 text-[12px] text-muted">
                      Table note: <span className="text-ink">{order.notes}</span>
                    </p>
                  ) : null}
                </div>
                <div className="mt-4 flex gap-2 border-t border-line pt-3">
                  <button
                    type="button"
                    disabled={busyId === order.id}
                    onClick={() => updateStatus(order.id, 'sent_to_kitchen')}
                    className="dg-btn dg-btn-primary dg-btn-sm flex-1"
                  >
                    Approve → Kitchen
                  </button>
                  <button
                    type="button"
                    disabled={busyId === order.id}
                    onClick={() => updateStatus(order.id, 'cancelled', 'Rejected by waiter')}
                    className="dg-btn dg-btn-outline dg-btn-sm"
                  >
                    Cancel
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* 3. Active in Kitchen + Served Tables */}
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="dg-card overflow-hidden">
          <div className="border-b border-line px-5 py-3.5">
            <h2 className="text-[15px] font-semibold">In kitchen ({activeInKitchen.length})</h2>
          </div>
          {activeInKitchen.length === 0 ? (
            <p className="px-5 py-6 text-[13px] text-muted">Nothing currently cooking.</p>
          ) : (
            <ul className="divide-y divide-[#efeae3]">
              {activeInKitchen.map((order) => (
                <li key={order.id} className="flex items-center justify-between gap-3 px-5 py-3">
                  <div>
                    <p className="text-[13.5px] font-semibold">
                      Table {order.tableLabel} · <span className="font-mono text-[12px] text-muted">{order.orderNumber}</span>
                    </p>
                    <p className="text-[12px] text-muted">
                      {order.items.reduce((s, i) => s + i.quantity, 0)} items · {minsAgo(order.createdAt)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="dg-chip bg-paper capitalize">{order.status.replace(/_/g, ' ')}</span>
                    <Link href={`/dashboard/orders/${order.id}/print`} target="_blank" className="text-muted hover:text-ink" title="Print KOT / Bill">
                      <Printer className="size-4" />
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="dg-card overflow-hidden">
          <div className="border-b border-line px-5 py-3.5">
            <h2 className="text-[15px] font-semibold">Served / Open bills ({served.length})</h2>
          </div>
          {served.length === 0 ? (
            <p className="px-5 py-6 text-[13px] text-muted">No open served tables right now.</p>
          ) : (
            <ul className="divide-y divide-[#efeae3]">
              {served.map((order) => (
                <li key={order.id} className="flex items-center justify-between gap-3 px-5 py-3">
                  <div>
                    <p className="text-[13.5px] font-semibold">
                      Table {order.tableLabel} · <span className="font-mono text-[13px]">{formatInr(order.totalInr)}</span>
                    </p>
                    <p className="font-mono text-[11.5px] text-muted">{order.orderNumber}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Link href={`/dashboard/orders/${order.id}/print`} target="_blank" className="dg-btn dg-btn-outline dg-btn-sm">
                      Bill
                    </Link>
                    <button
                      type="button"
                      disabled={busyId === order.id}
                      onClick={() => updateStatus(order.id, 'completed')}
                      className="dg-btn dg-btn-primary dg-btn-sm"
                    >
                      Close
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Floor overview */}
      {tables.length > 0 ? (
        <section className="dg-card p-5">
          <h2 className="mb-3 text-[15px] font-semibold">Tables overview</h2>
          <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-6 lg:grid-cols-8">
            {tables.map((tbl) => {
              const tblOrders = orders.filter((o) => o.tableLabel === tbl.label)
              const hasVerify = tblOrders.some((o) => o.status === 'pending_verification')
              const hasReady = tblOrders.some((o) => o.status === 'ready')
              const hasOpen = tblOrders.length > 0
              return (
                <button
                  key={tbl.id}
                  type="button"
                  onClick={() => {
                    setTableInput(tbl.label)
                    setNewOrderOpen(true)
                  }}
                  className={cn(
                    'rounded-xl border p-2.5 text-center transition-colors',
                    hasVerify
                      ? 'border-[#b37432] bg-[#fbf7f2]'
                      : hasReady
                        ? 'border-[#2a7a3b] bg-[#f3f8f2]'
                        : hasOpen
                          ? 'border-ink/40 bg-paper'
                          : 'border-line bg-white hover:border-ink/30',
                  )}
                >
                  <p className="font-mono text-[13px] font-semibold">{tbl.label}</p>
                  <p className="text-[10px] text-muted">
                    {hasVerify ? 'Verify' : hasReady ? 'Ready' : hasOpen ? 'Active' : 'Free'}
                  </p>
                </button>
              )
            })}
          </div>
        </section>
      ) : null}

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
            <div className="flex-1 overflow-y-auto p-5 grid gap-4">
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

              <div className="grid gap-1.5">
                <p className="text-[12px] font-semibold text-muted">Menu items</p>
                {menuItems.filter((m) => m.isAvailable).map((item) => {
                  const qty = cart[item.id] ?? 0
                  return (
                    <div key={item.id} className="flex items-center justify-between gap-2 rounded-xl border border-line px-3 py-2">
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
    </div>
  )
}
