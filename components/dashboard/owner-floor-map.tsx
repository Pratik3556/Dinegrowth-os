'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import {
  Check,
  CheckCircle2,
  Circle,
  Copy,
  ExternalLink,
  LayoutGrid,
  Move,
  Plus,
  Printer,
  QrCode,
  Radio,
  ReceiptText,
  Save,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-react'
import { useOrdersRealtime } from '@/lib/hooks/use-orders-realtime'
import type { ActiveTableSessionView, OrderWithItems } from '@/lib/services/orders'
import { formatInr } from '@/lib/format'
import { cn } from '@/lib/utils'

export type SpatialTable = {
  id: string
  label: string
  zone: string
  seats: number
  qrCode: string
  layoutX: number | null
  layoutY: number | null
  shape: 'square' | 'round' | 'booth' | 'rect'
}

type TableState = 'available' | 'occupied' | 'ready' | 'bill' | 'verify'

const STATE_META: Record<
  TableState,
  { label: string; color: string; glow: string; border: string; bg: string; pulse?: boolean }
> = {
  available: {
    label: 'Available',
    color: '#10b981',
    glow: '0 0 22px rgba(16,185,129,0.20)',
    border: 'rgba(16,185,129,0.42)',
    bg: 'rgba(16,185,129,0.08)',
  },
  occupied: {
    label: 'Seated · Dining',
    color: '#06b6d4',
    glow: '0 0 26px rgba(6,182,212,0.28)',
    border: 'rgba(6,182,212,0.55)',
    bg: 'rgba(6,182,212,0.12)',
  },
  verify: {
    label: 'Order Pending',
    color: '#f59e0b',
    glow: '0 0 28px rgba(245,158,11,0.34)',
    border: 'rgba(245,158,11,0.68)',
    bg: 'rgba(245,158,11,0.15)',
    pulse: true,
  },
  ready: {
    label: 'Food Ready',
    color: '#22c55e',
    glow: '0 0 32px rgba(34,197,94,0.42)',
    border: 'rgba(34,197,94,0.82)',
    bg: 'rgba(34,197,94,0.18)',
    pulse: true,
  },
  bill: {
    label: 'Bill Requested',
    color: '#f43f5e',
    glow: '0 0 34px rgba(244,63,94,0.44)',
    border: 'rgba(244,63,94,0.82)',
    bg: 'rgba(244,63,94,0.18)',
    pulse: true,
  },
}

function defaultCoords(index: number, total: number): { x: number; y: number } {
  const cols = Math.max(2, Math.min(5, Math.ceil(Math.sqrt(total * 1.4))))
  const rows = Math.max(1, Math.ceil(total / cols))
  const col = index % cols
  const row = Math.floor(index / cols)
  const xPad = 140
  const yPad = 155
  const xSpan = 1000 - xPad * 2
  const ySpan = 1000 - yPad * 2
  return {
    x: cols === 1 ? 500 : Math.round(xPad + (col / (cols - 1)) * xSpan),
    y: rows === 1 ? 500 : Math.round(yPad + (row / (rows - 1)) * ySpan),
  }
}

function formatDwell(iso: string): string {
  const mins = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60_000))
  if (mins < 60) return `${mins}m`
  const h = Math.floor(mins / 60)
  return `${h}h ${mins % 60}m`
}

const ORDER_PIPELINE = [
  { key: 'pending_verification', label: 'Verify' },
  { key: 'sent_to_kitchen', label: 'Kitchen' },
  { key: 'preparing', label: 'Cooking' },
  { key: 'ready', label: 'Ready' },
  { key: 'served', label: 'Served' },
]

function pipelineIdx(status: string): number {
  if (status === 'approved') return 1
  if (status === 'completed') return 4
  const idx = ORDER_PIPELINE.findIndex((p) => p.key === status)
  return idx >= 0 ? idx : 0
}

export function OwnerFloorMap({
  restaurantSlug,
  appUrl,
  initialVersion,
  initialTables,
  initialSessions,
  initialOrders,
  canEditLayout = true,
  staffCountOnline = 0,
}: {
  restaurantSlug: string
  appUrl: string
  initialVersion: number
  initialTables: SpatialTable[]
  initialSessions: ActiveTableSessionView[]
  initialOrders: OrderWithItems[]
  canEditLayout?: boolean
  staffCountOnline?: number
}) {
  const canvasRef = useRef<HTMLDivElement | null>(null)
  const versionRef = useRef(initialVersion)

  const [tables, setTables] = useState<SpatialTable[]>(() =>
    initialTables.map((t, i) => {
      const def = defaultCoords(i, initialTables.length)
      return {
        ...t,
        layoutX: t.layoutX ?? def.x,
        layoutY: t.layoutY ?? def.y,
        shape: t.shape || 'square',
      }
    }),
  )
  const [sessions, setSessions] = useState<ActiveTableSessionView[]>(initialSessions)
  const [orders, setOrders] = useState<OrderWithItems[]>(initialOrders)
  const [zoneFilter, setZoneFilter] = useState<string>('all')
  const [selectedId, setSelectedId] = useState<string | null>(initialTables[0]?.id ?? null)
  const [editMode, setEditMode] = useState(false)
  const [savingLayout, setSavingLayout] = useState(false)
  const [layoutMsg, setLayoutMsg] = useState<string | null>(null)
  const [showAddTable, setShowAddTable] = useState(false)
  const [addMode, setAddMode] = useState<'single' | 'batch'>('single')
  const [newLabel, setNewLabel] = useState('')
  const [newPrefix, setNewPrefix] = useState('T')
  const [newStart, setNewStart] = useState(1)
  const [newEnd, setNewEnd] = useState(6)
  const [newZone, setNewZone] = useState('Main Dining')
  const [newSeats, setNewSeats] = useState(4)
  const [newShape, setNewShape] = useState<'square' | 'round' | 'booth' | 'rect'>('square')
  const [addingTable, setAddingTable] = useState(false)
  const [addError, setAddError] = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [busyPayId, setBusyPayId] = useState<string | null>(null)
  const [dragState, setDragState] = useState<{ id: string; startX: number; startY: number; origX: number; origY: number } | null>(null)
  const [, setClockTick] = useState(0)

  const refreshData = useCallback(async () => {
    try {
      const res = await fetch('/api/orders', { cache: 'no-store' })
      if (!res.ok) return
      const data = (await res.json()) as {
        version: number
        orders: OrderWithItems[]
        activeSessions?: ActiveTableSessionView[]
        tables?: SpatialTable[]
      }
      versionRef.current = data.version
      setOrders(data.orders)
      if (data.activeSessions) setSessions(data.activeSessions)
      if (data.tables && !editMode) {
        setTables(
          data.tables.map((t, i) => {
            const def = defaultCoords(i, data.tables!.length)
            return { ...t, layoutX: t.layoutX ?? def.x, layoutY: t.layoutY ?? def.y, shape: t.shape || 'square' }
          }),
        )
      }
    } catch {
      /* ignore transient */
    }
  }, [])

  // Instant Neon Realtime WebSocket sync (zero polling while live; calm 30s fallback if disconnected)
  const fallbackCheck = useCallback(async () => {
    try {
      const res = await fetch('/api/orders/version', { cache: 'no-store' })
      if (!res.ok) return
      const { version } = (await res.json()) as { version: number }
      if (version !== versionRef.current) await refreshData()
    } catch {
      /* ignore */
    }
  }, [refreshData])

  const realtimeStatus = useOrdersRealtime({
    signalEndpoint: '/api/orders/live-signal',
    initialVersion,
    onVersionBump: () => {
      void refreshData()
    },
    onFallbackTick: () => {
      void fallbackCheck()
    },
  })

  useEffect(() => {
    const tick = setInterval(() => setClockTick((t) => t + 1), 30_000)
    return () => clearInterval(tick)
  }, [])

  // Pointer drag handling for Edit Layout studio
  useEffect(() => {
    if (!dragState) return
    function onMove(e: PointerEvent) {
      if (!dragState || !canvasRef.current) return
      const rect = canvasRef.current.getBoundingClientRect()
      const dx = ((e.clientX - dragState.startX) / Math.max(1, rect.width)) * 1000
      const dy = ((e.clientY - dragState.startY) / Math.max(1, rect.height)) * 1000
      // Gentle snap-to-20 architectural grid
      const nextX = Math.max(60, Math.min(940, Math.round((dragState.origX + dx) / 20) * 20))
      const nextY = Math.max(80, Math.min(920, Math.round((dragState.origY + dy) / 20) * 20))
      setTables((prev) =>
        prev.map((t) => (t.id === dragState.id ? { ...t, layoutX: nextX, layoutY: nextY } : t)),
      )
    }
    function onUp() {
      setDragState(null)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    return () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
    }
  }, [dragState])

  const zones = useMemo(
    () => Array.from(new Set(tables.map((t) => t.zone))).sort(),
    [tables],
  )

  const sessionByLabel = useMemo(
    () => new Map(sessions.map((s) => [s.tableLabel.toLowerCase(), s])),
    [sessions],
  )

  function getTableState(table: SpatialTable): TableState {
    const key = table.label.toLowerCase()
    const sess = sessionByLabel.get(key)
    const tblOrders = orders.filter((o) => o.tableLabel.toLowerCase() === key && o.status !== 'cancelled')
    if (sess?.status === 'bill_requested') return 'bill'
    if (tblOrders.some((o) => o.status === 'ready')) return 'ready'
    if (tblOrders.some((o) => o.status === 'pending_verification')) return 'verify'
    if (sess) return 'occupied'
    return 'available'
  }

  const visibleTables = useMemo(
    () => (zoneFilter === 'all' ? tables : tables.filter((t) => t.zone === zoneFilter)),
    [tables, zoneFilter],
  )

  const selectedTable = useMemo(
    () => tables.find((t) => t.id === selectedId) ?? visibleTables[0] ?? null,
    [tables, visibleTables, selectedId],
  )
  const selectedSession = selectedTable
    ? sessionByLabel.get(selectedTable.label.toLowerCase()) ?? null
    : null
  const selectedOrders = selectedTable
    ? orders.filter(
        (o) =>
          o.tableLabel.toLowerCase() === selectedTable.label.toLowerCase() &&
          o.status !== 'cancelled',
      )
    : []
  const selectedState = selectedTable ? getTableState(selectedTable) : 'available'

  // Live floor telemetry KPIs
  const totalSeats = tables.reduce((s, t) => s + t.seats, 0)
  const occupiedTables = tables.filter((t) => sessionByLabel.has(t.label.toLowerCase())).length
  const occupiedSeats = tables
    .filter((t) => sessionByLabel.has(t.label.toLowerCase()))
    .reduce((s, t) => s + t.seats, 0)
  const occupancyPct = tables.length > 0 ? Math.round((occupiedTables / tables.length) * 100) : 0
  const floorRevenue = sessions.reduce((s, x) => s + x.totalInr, 0)
  const readyAlerts = tables.filter((t) => getTableState(t) === 'ready').length
  const billAlerts = tables.filter((t) => getTableState(t) === 'bill').length
  const verifyAlerts = tables.filter((t) => getTableState(t) === 'verify').length

  function autoArrange() {
    setTables((prev) =>
      prev.map((t, i) => {
        const def = defaultCoords(i, prev.length)
        return { ...t, layoutX: def.x, layoutY: def.y }
      }),
    )
    setLayoutMsg('Auto-arranged onto blueprint grid — click Save Layout to persist.')
  }

  async function saveLayout() {
    setSavingLayout(true)
    setLayoutMsg(null)
    try {
      const res = await fetch('/api/tables/layout', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          tables: tables.map((t) => ({
            id: t.id,
            layoutX: t.layoutX ?? 500,
            layoutY: t.layoutY ?? 500,
            shape: t.shape,
            zone: t.zone,
            seats: t.seats,
          })),
        }),
      })
      if (!res.ok) {
        const d = (await res.json().catch(() => ({}))) as { error?: string }
        setLayoutMsg(d.error ?? 'Failed to save layout.')
        return
      }
      setEditMode(false)
      setLayoutMsg('Spatial layout saved.')
      setTimeout(() => setLayoutMsg(null), 2500)
    } finally {
      setSavingLayout(false)
    }
  }

  async function markTablePaid(sessionId: string) {
    setBusyPayId(sessionId)
    try {
      const res = await fetch(`/api/orders/${sessionId}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ closeSessionId: sessionId }),
      })
      if (!res.ok) {
        const d = (await res.json().catch(() => ({}))) as { error?: string }
        setLayoutMsg(d.error ?? 'Serve all orders first before marking paid.')
        return
      }
      await refreshData()
    } finally {
      setBusyPayId(null)
    }
  }

  function copyQr(table: SpatialTable) {
    const url = `${appUrl}/r/${restaurantSlug}/dine-${table.qrCode}`
    void navigator.clipboard.writeText(url)
    setCopiedId(table.id)
    setTimeout(() => setCopiedId(null), 1600)
  }

  async function handleAddTable(e: React.FormEvent) {
    e.preventDefault()
    setAddingTable(true)
    setAddError(null)
    try {
      const payload =
        addMode === 'batch'
          ? { mode: 'batch', prefix: newPrefix, start: newStart, end: newEnd, zone: newZone, seats: newSeats, shape: newShape }
          : { mode: 'single', label: newLabel.trim(), zone: newZone, seats: newSeats, shape: newShape }
      const res = await fetch('/api/tables', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean
        error?: string
        table?: SpatialTable
        tables?: SpatialTable[]
      }
      if (!res.ok || !json.ok) {
        setAddError(json.error ?? 'Could not create table.')
        return
      }
      const createdList = json.tables ?? (json.table ? [json.table] : [])
      setTables((prev) => [
        ...prev,
        ...createdList.map((t, i) => {
          const def = defaultCoords(prev.length + i, prev.length + createdList.length)
          return {
            ...t,
            layoutX: t.layoutX ?? def.x,
            layoutY: t.layoutY ?? def.y,
            shape: t.shape || 'square',
          }
        }),
      ])
      if (createdList[0]) setSelectedId(createdList[0].id)
      setNewLabel('')
      setShowAddTable(false)
      setLayoutMsg(
        createdList.length > 1
          ? `Added ${createdList.length} tables — QR codes are now live in QR Studio.`
          : `Added Table ${createdList[0]?.label ?? ''} — QR code is now live in QR Studio.`,
      )
      setTimeout(() => setLayoutMsg(null), 4000)
    } catch {
      setAddError('Network error.')
    } finally {
      setAddingTable(false)
    }
  }

  async function handleDeleteTable(table: SpatialTable) {
    if (!window.confirm(`Delete Table ${table.label} and its QR code permanently?`)) return
    setDeletingId(table.id)
    setLayoutMsg(null)
    try {
      const res = await fetch('/api/tables', {
        method: 'DELETE',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id: table.id }),
      })
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string }
      if (!res.ok || !json.ok) {
        setLayoutMsg(json.error ?? 'Could not delete table.')
        return
      }
      setTables((prev) => prev.filter((t) => t.id !== table.id))
      if (selectedId === table.id) setSelectedId(null)
      setLayoutMsg(`Deleted Table ${table.label}.`)
      setTimeout(() => setLayoutMsg(null), 2500)
    } finally {
      setDeletingId(null)
    }
  }

  const addTableModal = showAddTable ? (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm">
      <form
        onSubmit={handleAddTable}
        className="w-full max-w-md rounded-2xl border border-white/15 bg-[#111726] p-5 text-white shadow-2xl"
      >
        <div className="flex items-start justify-between gap-2 border-b border-white/10 pb-3">
          <div>
            <h2 className="text-[16px] font-semibold text-white">Add Tables</h2>
            <p className="mt-0.5 text-[11.5px] text-white/55">
              Saves immediately to Neon and auto-creates unique QR codes in QR Studio.
            </p>
          </div>
          <button type="button" onClick={() => setShowAddTable(false)} className="text-white/50 hover:text-white">
            <X className="size-4" />
          </button>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-1 rounded-lg border border-white/10 bg-black/30 p-0.5">
          {(['single', 'batch'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setAddMode(m)}
              className={cn(
                'h-7.5 rounded-md text-[12px] font-medium transition-colors',
                addMode === m ? 'bg-cyan-400 text-[#061217]' : 'text-white/60 hover:text-white',
              )}
            >
              {m === 'single' ? 'Single Table' : 'Quick Range'}
            </button>
          ))}
        </div>

        <div className="mt-4 grid gap-3">
          {addMode === 'single' ? (
            <label className="grid gap-1">
              <span className="text-[11.5px] font-medium text-white/75">Table Label *</span>
              <input
                required
                autoFocus
                value={newLabel}
                onChange={(e) => setNewLabel(e.target.value)}
                placeholder="e.g. T1, A4, VIP-1"
                className="h-9 rounded-lg border border-white/15 bg-black/40 px-3 font-mono text-[13px] text-white outline-none focus:border-cyan-400"
              />
            </label>
          ) : (
            <div className="grid grid-cols-3 gap-2">
              <label className="grid gap-1">
                <span className="text-[11.5px] font-medium text-white/75">Prefix</span>
                <input
                  value={newPrefix}
                  onChange={(e) => setNewPrefix(e.target.value)}
                  className="h-9 rounded-lg border border-white/15 bg-black/40 px-2.5 font-mono text-[13px] text-white outline-none focus:border-cyan-400"
                />
              </label>
              <label className="grid gap-1">
                <span className="text-[11.5px] font-medium text-white/75">From</span>
                <input
                  type="number"
                  min={1}
                  max={500}
                  value={newStart}
                  onChange={(e) => setNewStart(Number(e.target.value) || 1)}
                  className="h-9 rounded-lg border border-white/15 bg-black/40 px-2.5 font-mono text-[13px] text-white outline-none focus:border-cyan-400"
                />
              </label>
              <label className="grid gap-1">
                <span className="text-[11.5px] font-medium text-white/75">To</span>
                <input
                  type="number"
                  min={1}
                  max={500}
                  value={newEnd}
                  onChange={(e) => setNewEnd(Number(e.target.value) || 1)}
                  className="h-9 rounded-lg border border-white/15 bg-black/40 px-2.5 font-mono text-[13px] text-white outline-none focus:border-cyan-400"
                />
              </label>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2.5">
            <label className="grid gap-1">
              <span className="text-[11.5px] font-medium text-white/75">Zone</span>
              <input
                value={newZone}
                onChange={(e) => setNewZone(e.target.value)}
                placeholder="Main Dining"
                className="h-9 rounded-lg border border-white/15 bg-black/40 px-3 text-[12.5px] text-white outline-none focus:border-cyan-400"
              />
            </label>
            <label className="grid gap-1">
              <span className="text-[11.5px] font-medium text-white/75">Seats</span>
              <input
                type="number"
                min={1}
                max={24}
                value={newSeats}
                onChange={(e) => setNewSeats(Math.max(1, Math.min(24, Number(e.target.value) || 4)))}
                className="h-9 rounded-lg border border-white/15 bg-black/40 px-3 font-mono text-[12.5px] text-white outline-none focus:border-cyan-400"
              />
            </label>
          </div>

          <div className="grid gap-1">
            <span className="text-[11.5px] font-medium text-white/75">Shape</span>
            <div className="grid grid-cols-4 gap-1.5">
              {(['square', 'round', 'rect', 'booth'] as const).map((shape) => (
                <button
                  key={shape}
                  type="button"
                  onClick={() => setNewShape(shape)}
                  className={cn(
                    'h-8 rounded-lg border text-[11.5px] font-medium capitalize',
                    newShape === shape
                      ? 'border-cyan-400 bg-cyan-400/20 text-cyan-200'
                      : 'border-white/10 bg-white/[0.03] text-white/60 hover:text-white',
                  )}
                >
                  {shape}
                </button>
              ))}
            </div>
          </div>

          {addError ? (
            <p className="rounded-lg border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-[12px] text-rose-200">
              {addError}
            </p>
          ) : null}
        </div>

        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setShowAddTable(false)}
            className="h-9 rounded-lg border border-white/15 px-3.5 text-[12px] font-medium text-white/70 hover:text-white"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={addingTable}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-cyan-400 px-4 text-[12.5px] font-semibold text-[#061217] hover:bg-cyan-300 disabled:opacity-50"
          >
            <Plus className="size-3.5" />
            {addingTable ? 'Creating…' : addMode === 'batch' ? 'Create Range' : 'Create Table'}
          </button>
        </div>
      </form>
    </div>
  ) : null

  if (tables.length === 0) {
    return (
      <>
        <div className="rounded-2xl border border-white/10 bg-[#090C12] p-10 text-center text-white">
          <Sparkles className="mx-auto size-8 text-cyan-400" />
          <h2 className="mt-3 text-[18px] font-semibold">Spatial Floor Canvas Ready</h2>
          <p className="mx-auto mt-1 max-w-md text-[13px] text-white/60">
            Create your first table (or a full range like T1–T12). Unique QR codes are generated instantly and appear inside QR Studio.
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            {canEditLayout ? (
              <button
                type="button"
                onClick={() => {
                  setAddError(null)
                  setShowAddTable(true)
                }}
                className="inline-flex h-9 items-center gap-1.5 rounded-full bg-cyan-400 px-4 text-[12.5px] font-semibold text-[#061217] hover:bg-cyan-300"
              >
                <Plus className="size-4" />
                Add Tables Now
              </button>
            ) : null}
            <Link
              href="/dashboard/qr"
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/20 px-4 text-[12.5px] font-medium text-white hover:bg-white/10"
            >
              Open QR Studio
            </Link>
          </div>
        </div>
        {addTableModal}
      </>
    )
  }

  const ringCirc = 2 * Math.PI * 16

  return (
    <div
      className="relative flex flex-col overflow-hidden rounded-2xl border border-white/10 text-white shadow-[0_24px_70px_rgba(9,12,18,0.45)]"
      style={{
        background:
          'radial-gradient(900px 480px at 10% 0%, rgba(6,182,212,0.14), transparent 60%), radial-gradient(800px 500px at 95% 100%, rgba(244,63,94,0.12), transparent 60%), #090C12',
      }}
    >
      {/* Top Frosted Command Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-white/[0.08] bg-[#101521]/80 px-4 py-2.5 backdrop-blur-xl">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-400/10 px-2.5 py-0.5 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-emerald-300">
            <Radio className={cn('size-3', realtimeStatus === 'live' && 'animate-pulse')} />
            {realtimeStatus === 'live' ? 'Realtime Live' : realtimeStatus === 'connecting' ? 'Connecting…' : 'Sync Mode'}
          </span>
          <div className="flex flex-wrap items-center gap-1">
            <button
              type="button"
              onClick={() => setZoneFilter('all')}
              className={cn(
                'h-7 rounded-full border px-2.5 text-[11px] font-medium transition-colors',
                zoneFilter === 'all'
                  ? 'border-cyan-400/50 bg-cyan-400/15 text-cyan-200'
                  : 'border-white/10 bg-white/[0.03] text-white/60 hover:text-white',
              )}
            >
              All ({tables.length})
            </button>
            {zones.map((z) => (
              <button
                key={z}
                type="button"
                onClick={() => setZoneFilter(z)}
                className={cn(
                  'h-7 rounded-full border px-2.5 text-[11px] font-medium transition-colors',
                  zoneFilter === z
                    ? 'border-cyan-400/50 bg-cyan-400/15 text-cyan-200'
                    : 'border-white/10 bg-white/[0.03] text-white/60 hover:text-white',
                )}
              >
                {z}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2">
          {editMode ? (
            <>
              <button
                type="button"
                onClick={autoArrange}
                className="inline-flex h-7 items-center gap-1 rounded-full border border-white/15 bg-white/[0.06] px-2.5 text-[11px] font-medium text-white/85 hover:bg-white/10"
              >
                <LayoutGrid className="size-3" />
                Auto-grid
              </button>
              <button
                type="button"
                onClick={() => setEditMode(false)}
                className="inline-flex h-7 items-center rounded-full border border-white/15 px-2.5 text-[11px] font-medium text-white/65 hover:text-white"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={savingLayout}
                onClick={saveLayout}
                className="inline-flex h-7 items-center gap-1 rounded-full bg-cyan-400 px-3 text-[11px] font-semibold text-[#061217] hover:bg-cyan-300 disabled:opacity-50"
              >
                <Save className="size-3" />
                {savingLayout ? 'Saving…' : 'Save Layout'}
              </button>
            </>
          ) : canEditLayout ? (
            <>
              <button
                type="button"
                onClick={() => {
                  setAddError(null)
                  setShowAddTable(true)
                }}
                className="inline-flex h-7 items-center gap-1 rounded-full bg-cyan-400 px-3 text-[11px] font-semibold text-[#061217] hover:bg-cyan-300"
              >
                <Plus className="size-3" />
                Add Table
              </button>
              <button
                type="button"
                onClick={() => setEditMode(true)}
                className="inline-flex h-7 items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.05] px-3 text-[11px] font-medium text-white/85 hover:border-cyan-400/40 hover:text-white"
              >
                <Move className="size-3" />
                Edit Layout
              </button>
            </>
          ) : null}
        </div>
      </div>

      {layoutMsg ? (
        <div className="flex items-center justify-between border-b border-white/[0.08] bg-cyan-500/10 px-4 py-1.5 text-[11.5px] font-medium text-cyan-200">
          <span>{layoutMsg}</span>
          <button type="button" onClick={() => setLayoutMsg(null)}>
            <X className="size-3.5" />
          </button>
        </div>
      ) : null}

      {/* Main Asymmetrical Split: Spatial Canvas + Right Glass Context Drawer */}
      <div className="grid min-h-[540px] lg:grid-cols-[1fr_320px]">
        {/* Interactive Spatial Canvas */}
        <div
          ref={canvasRef}
          className="relative min-h-[460px] w-full overflow-hidden select-none"
          style={{
            backgroundImage:
              'linear-gradient(to right, rgba(255,255,255,0.035) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.035) 1px, transparent 1px)',
            backgroundSize: '36px 36px',
          }}
        >
          {/* Subtle architectural label watermark */}
          <div className="pointer-events-none absolute left-4 top-3 flex items-center gap-2 text-[10px] font-mono uppercase tracking-[0.2em] text-white/25">
            <span>{zoneFilter === 'all' ? 'FLOOR PLAN · BLUEPRINT' : zoneFilter.toUpperCase()}</span>
            {editMode ? <span className="text-cyan-300/80">· DRAG TABLES TO ARRANGE</span> : null}
          </div>

          {/* Ambient legend strip */}
          <div className="pointer-events-none absolute bottom-3 left-4 hidden flex-wrap items-center gap-3 text-[10.5px] text-white/55 sm:flex">
            {(['available', 'occupied', 'verify', 'ready', 'bill'] as TableState[]).map((k) => (
              <span key={k} className="inline-flex items-center gap-1.5">
                <span
                  className={cn('size-2 rounded-full', STATE_META[k].pulse && 'animate-pulse')}
                  style={{ backgroundColor: STATE_META[k].color, boxShadow: `0 0 8px ${STATE_META[k].color}` }}
                />
                {STATE_META[k].label}
              </span>
            ))}
          </div>

          {/* Table Nodes */}
          {visibleTables.map((t) => {
            const state = getTableState(t)
            const meta = STATE_META[state]
            const sess = sessionByLabel.get(t.label.toLowerCase())
            const isSelected = selectedTable?.id === t.id
            const isDragging = dragState?.id === t.id

            const widthPx =
              t.shape === 'rect' ? 128 : t.shape === 'booth' ? 112 : t.shape === 'round' ? 92 : 96
            const heightPx =
              t.shape === 'rect' ? 68 : t.shape === 'booth' ? 70 : t.shape === 'round' ? 92 : 84

            return (
              <div
                key={t.id}
                role="button"
                tabIndex={0}
                onClick={() => setSelectedId(t.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') setSelectedId(t.id)
                }}
                onPointerDown={(e) => {
                  setSelectedId(t.id)
                  if (!editMode) return
                  e.stopPropagation()
                  setDragState({
                    id: t.id,
                    startX: e.clientX,
                    startY: e.clientY,
                    origX: t.layoutX ?? 500,
                    origY: t.layoutY ?? 500,
                  })
                }}
                style={{
                  left: `${(t.layoutX ?? 500) / 10}%`,
                  top: `${(t.layoutY ?? 500) / 10}%`,
                  width: `${widthPx}px`,
                  height: `${heightPx}px`,
                  transform: 'translate(-50%, -50%)',
                  borderColor: isSelected ? '#ffffff' : meta.border,
                  backgroundColor: meta.bg,
                  boxShadow: isSelected
                    ? `${meta.glow}, 0 0 0 2px rgba(255,255,255,0.4)`
                    : meta.glow,
                }}
                className={cn(
                  'absolute flex flex-col items-center justify-center border backdrop-blur-md transition-shadow',
                  t.shape === 'round'
                    ? 'rounded-full'
                    : t.shape === 'booth'
                      ? 'rounded-[28px_28px_12px_12px]'
                      : 'rounded-2xl',
                  editMode ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer hover:brightness-125',
                  isDragging && 'z-20 scale-105',
                  meta.pulse && !editMode && 'ring-1 ring-white/15',
                )}
              >
                {/* Decorative architectural chair ticks */}
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -top-1.5 h-1 w-6 rounded-full bg-white/20"
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -bottom-1.5 h-1 w-6 rounded-full bg-white/20"
                />
                {t.seats >= 4 ? (
                  <>
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute -left-1.5 h-6 w-1 rounded-full bg-white/20"
                    />
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute -right-1.5 h-6 w-1 rounded-full bg-white/20"
                    />
                  </>
                ) : null}

                {/* Dwell time floating pill when occupied */}
                {sess ? (
                  <span
                    className="pointer-events-none absolute -top-3 rounded-full border border-white/15 bg-[#090C12]/90 px-1.5 py-0 font-mono text-[9px] font-semibold"
                    style={{ color: meta.color }}
                  >
                    {state === 'bill'
                      ? 'BILL'
                      : state === 'ready'
                        ? 'READY'
                        : state === 'verify'
                          ? 'NEW'
                          : formatDwell(sess.openedAt)}
                  </span>
                ) : null}

                <span className="font-mono text-[13.5px] font-bold tracking-tight text-white">
                  {t.label}
                </span>
                {sess ? (
                  <span className="font-mono text-[11px] font-semibold tabular-nums text-white/90">
                    {formatInr(sess.totalInr)}
                  </span>
                ) : (
                  <span className="text-[10px] text-white/50">{t.seats} seats</span>
                )}
              </div>
            )
          })}
        </div>

        {/* Right Frosted Glass Context Inspector */}
        <aside className="flex flex-col border-t border-white/[0.08] bg-[#0E131E]/85 backdrop-blur-xl lg:border-l lg:border-t-0">
          {selectedTable ? (
            <div className="flex flex-1 flex-col gap-4 p-4">
              {/* Header */}
              <div className="flex items-start justify-between gap-2 border-b border-white/[0.08] pb-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="font-mono text-[20px] font-bold text-white">
                      Table {selectedTable.label}
                    </h2>
                    <span
                      className="rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.06em]"
                      style={{
                        backgroundColor: STATE_META[selectedState].bg,
                        color: STATE_META[selectedState].color,
                        border: `1px solid ${STATE_META[selectedState].border}`,
                      }}
                    >
                      {STATE_META[selectedState].label}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11.5px] text-white/55">
                    {selectedTable.zone} · {selectedTable.seats} seats · {selectedTable.shape}
                  </p>
                </div>
                  <div className="flex items-center gap-1">
                    <Link
                      href={`/dashboard/qr?table=${encodeURIComponent(selectedTable.qrCode)}`}
                      title="Customize QR Poster"
                      className="inline-flex size-8 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-white/70 hover:text-cyan-300"
                    >
                      <QrCode className="size-3.5" />
                    </Link>
                    <button
                      type="button"
                      onClick={() => copyQr(selectedTable)}
                      title="Copy Table QR URL"
                      className="inline-flex size-8 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-white/70 hover:text-white"
                    >
                      {copiedId === selectedTable.id ? (
                        <Check className="size-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="size-3.5" />
                      )}
                    </button>
                    {canEditLayout ? (
                      <button
                        type="button"
                        disabled={deletingId === selectedTable.id}
                        onClick={() => handleDeleteTable(selectedTable)}
                        title="Delete Table"
                        className="inline-flex size-8 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-white/60 hover:text-rose-400 disabled:opacity-40"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    ) : null}
                  </div>
              </div>

              {/* Edit Layout Property Controls */}
              {editMode ? (
                <div className="grid gap-3 rounded-xl border border-cyan-400/25 bg-cyan-500/[0.06] p-3">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-cyan-300">
                    Table Geometry
                  </p>
                  <div className="grid grid-cols-4 gap-1">
                    {(['square', 'round', 'rect', 'booth'] as const).map((shape) => (
                      <button
                        key={shape}
                        type="button"
                        onClick={() =>
                          setTables((prev) =>
                            prev.map((t) => (t.id === selectedTable.id ? { ...t, shape } : t)),
                          )
                        }
                        className={cn(
                          'h-7 rounded-md border text-[10.5px] font-medium capitalize',
                          selectedTable.shape === shape
                            ? 'border-cyan-400 bg-cyan-400/20 text-cyan-200'
                            : 'border-white/10 bg-white/[0.03] text-white/60 hover:text-white',
                        )}
                      >
                        {shape}
                      </button>
                    ))}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="grid gap-1">
                      <span className="text-[10.5px] text-white/60">Zone</span>
                      <input
                        value={selectedTable.zone}
                        onChange={(e) =>
                          setTables((prev) =>
                            prev.map((t) =>
                              t.id === selectedTable.id ? { ...t, zone: e.target.value } : t,
                            ),
                          )
                        }
                        className="h-8 rounded-lg border border-white/15 bg-black/40 px-2.5 text-[12px] text-white outline-none focus:border-cyan-400"
                      />
                    </label>
                    <label className="grid gap-1">
                      <span className="text-[10.5px] text-white/60">Seats</span>
                      <input
                        type="number"
                        min={1}
                        max={24}
                        value={selectedTable.seats}
                        onChange={(e) =>
                          setTables((prev) =>
                            prev.map((t) =>
                              t.id === selectedTable.id
                                ? { ...t, seats: Math.max(1, Math.min(24, Number(e.target.value) || 2)) }
                                : t,
                            ),
                          )
                        }
                        className="h-8 rounded-lg border border-white/15 bg-black/40 px-2.5 font-mono text-[12px] text-white outline-none focus:border-cyan-400"
                      />
                    </label>
                  </div>
                </div>
              ) : null}

              {/* Live Session Details */}
              {selectedSession ? (
                <>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-2.5">
                      <p className="text-[10px] uppercase tracking-[0.08em] text-white/45">Active Bill</p>
                      <p className="mt-0.5 font-mono text-[18px] font-bold tabular-nums text-white">
                        {formatInr(selectedSession.totalInr)}
                      </p>
                    </div>
                    <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-2.5">
                      <p className="text-[10px] uppercase tracking-[0.08em] text-white/45">Seated</p>
                      <p className="mt-0.5 font-mono text-[18px] font-bold tabular-nums text-cyan-300">
                        {formatDwell(selectedSession.openedAt)}
                      </p>
                    </div>
                  </div>

                  <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-3 text-[12px]">
                    <p className="font-semibold text-white">
                      {selectedSession.guestName || 'Walk-in Guest'}
                    </p>
                    {selectedSession.guestPhone ? (
                      <p className="font-mono text-[11px] text-white/55">{selectedSession.guestPhone}</p>
                    ) : null}
                  </div>

                  {/* Course / Order Progress Timeline */}
                  <div className="no-scrollbar flex-1 space-y-2.5 overflow-y-auto">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.09em] text-white/45">
                      Live Orders ({selectedOrders.length})
                    </p>
                    {selectedOrders.map((ord) => {
                      const idx = pipelineIdx(ord.status)
                      return (
                        <div key={ord.id} className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-3">
                          <div className="flex items-center justify-between gap-2 text-[11.5px]">
                            <span className="font-mono font-semibold text-white">{ord.orderNumber}</span>
                            <span className="font-mono text-white/60">{formatInr(ord.totalInr)}</span>
                          </div>
                          {/* Progress dots */}
                          <div className="mt-2 flex items-center gap-1">
                            {ORDER_PIPELINE.map((st, sIdx) => (
                              <span
                                key={st.key}
                                title={st.label}
                                className={cn(
                                  'h-1 flex-1 rounded-full',
                                  sIdx <= idx ? 'bg-cyan-400' : 'bg-white/10',
                                )}
                              />
                            ))}
                          </div>
                          <ul className="mt-2 space-y-1 text-[11.5px] text-white/75">
                            {ord.items.map((it) => (
                              <li key={it.id} className="flex items-start gap-1.5">
                                {it.prepared ? (
                                  <CheckCircle2 className="mt-0.5 size-3 shrink-0 text-emerald-400" />
                                ) : (
                                  <Circle className="mt-0.5 size-3 shrink-0 text-white/25" />
                                )}
                                <span className="min-w-0 flex-1">
                                  <strong className="font-mono text-white">{it.quantity}×</strong> {it.nameSnapshot}
                                  {it.selectedModifiers?.length ? (
                                    <span className="block text-[10px] text-white/45">
                                      + {it.selectedModifiers.map((m) => m.option).join(', ')}
                                    </span>
                                  ) : null}
                                </span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )
                    })}
                  </div>

                  {/* Quick Actions */}
                  <div className="grid gap-2 border-t border-white/[0.08] pt-3">
                    <div className="grid grid-cols-2 gap-2">
                      <Link
                        href={`/dashboard/tables/${selectedSession.id}/bill`}
                        className="inline-flex h-8.5 items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.06] text-[11.5px] font-semibold text-white hover:bg-white/10"
                      >
                        <ReceiptText className="size-3.5" />
                        Bill &amp; Split
                      </Link>
                      {selectedOrders[0] ? (
                        <Link
                          href={`/dashboard/orders/${selectedOrders[0].id}/print`}
                          target="_blank"
                          className="inline-flex h-8.5 items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.06] text-[11.5px] font-semibold text-white hover:bg-white/10"
                        >
                          <Printer className="size-3.5" />
                          Print KOT
                        </Link>
                      ) : null}
                    </div>
                    {selectedSession.canMarkPaid ? (
                      <button
                        type="button"
                        disabled={busyPayId === selectedSession.id}
                        onClick={() => markTablePaid(selectedSession.id)}
                        className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-emerald-500 text-[12px] font-semibold text-[#061710] hover:bg-emerald-400 disabled:opacity-50"
                      >
                        <CheckCircle2 className="size-4" />
                        {busyPayId === selectedSession.id
                          ? 'Closing…'
                          : `Mark Paid (${formatInr(selectedSession.totalInr)})`}
                      </button>
                    ) : (
                      <div className="rounded-lg border border-white/10 bg-white/[0.03] px-3 py-1.5 text-center text-[11px] text-white/50">
                        {selectedSession.incompleteCount} order(s) still active — serve all to close
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
                  <div className="flex size-12 items-center justify-center rounded-2xl border border-emerald-400/25 bg-emerald-400/10 text-emerald-300">
                    <Users className="size-5" />
                  </div>
                  <div>
                    <p className="text-[13.5px] font-semibold text-white">Ready for Guests</p>
                    <p className="mt-0.5 text-[11.5px] text-white/50">
                      {selectedTable.seats} seats open in {selectedTable.zone}.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                    <a
                      href={`${appUrl}/r/${restaurantSlug}/dine-${selectedTable.qrCode}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.05] px-3 text-[11.5px] font-medium text-white hover:bg-white/10"
                    >
                      Open QR Menu
                      <ExternalLink className="size-3" />
                    </a>
                    <Link
                      href="/dashboard/waiter"
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-cyan-400 px-3 text-[11.5px] font-semibold text-[#061217] hover:bg-cyan-300"
                    >
                      Punch Order
                    </Link>
                  </div>
                </div>
              )}
            </div>
          ) : null}
        </aside>
      </div>

      {/* Bottom Floating Telemetry Dock */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.08] bg-[#0C101A]/90 px-4 py-2.5 backdrop-blur-xl">
        <div className="flex flex-wrap items-center gap-4">
          {/* Radial Occupancy Ring */}
          <div className="flex items-center gap-2.5">
            <svg width="40" height="40" viewBox="0 0 40 40" className="-rotate-90">
              <circle cx="20" cy="20" r="16" fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="3.5" />
              <circle
                cx="20"
                cy="20"
                r="16"
                fill="none"
                stroke="#06b6d4"
                strokeWidth="3.5"
                strokeLinecap="round"
                strokeDasharray={ringCirc}
                strokeDashoffset={ringCirc * (1 - occupancyPct / 100)}
              />
            </svg>
            <div>
              <p className="font-mono text-[14px] font-bold leading-none text-white tabular-nums">
                {occupancyPct}%
              </p>
              <p className="mt-0.5 text-[10px] text-white/50">
                {occupiedTables}/{tables.length} tables
              </p>
            </div>
          </div>

          <div className="h-7 w-px bg-white/10" />

          <div>
            <p className="text-[10px] uppercase tracking-[0.07em] text-white/45">Live Floor Rev</p>
            <p className="font-mono text-[14px] font-bold text-white tabular-nums">
              {formatInr(floorRevenue)}
            </p>
          </div>

          <div>
            <p className="text-[10px] uppercase tracking-[0.07em] text-white/45">Covers Seated</p>
            <p className="font-mono text-[14px] font-bold text-white tabular-nums">
              {occupiedSeats}/{totalSeats}
            </p>
          </div>

          <div>
            <p className="text-[10px] uppercase tracking-[0.07em] text-white/45">Staff Active</p>
            <p className="font-mono text-[14px] font-bold text-emerald-300 tabular-nums">
              {staffCountOnline}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
          {readyAlerts > 0 ? (
            <span className="rounded-full border border-emerald-400/40 bg-emerald-400/15 px-2.5 py-0.5 text-emerald-300">
              {readyAlerts} Ready
            </span>
          ) : null}
          {billAlerts > 0 ? (
            <span className="rounded-full border border-rose-400/40 bg-rose-400/15 px-2.5 py-0.5 text-rose-300">
              {billAlerts} Bill Req
            </span>
          ) : null}
          {verifyAlerts > 0 ? (
            <span className="rounded-full border border-amber-400/40 bg-amber-400/15 px-2.5 py-0.5 text-amber-300">
              {verifyAlerts} Pending Verify
            </span>
          ) : null}
          {readyAlerts === 0 && billAlerts === 0 && verifyAlerts === 0 ? (
            <span className="text-white/40">Floor calm · All clear</span>
          ) : null}
        </div>
      </div>
      {addTableModal}
    </div>
  )
}
