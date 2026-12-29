'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import {
  Box,
  Check,
  CheckCircle2,
  Circle,
  Copy,
  ExternalLink,
  Layers,
  LayoutGrid,
  Move,
  Plus,
  Printer,
  QrCode,
  ReceiptText,
  Save,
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

export type FloorThemeTokens = {
  primary: string
  paper: string
  surface: string
  ink: string
  muted: string
  line: string
}

type TableState = 'available' | 'occupied' | 'ready' | 'bill' | 'verify'

function defaultCoords(index: number, total: number): { x: number; y: number } {
  const cols = Math.max(2, Math.min(5, Math.ceil(Math.sqrt(total * 1.35))))
  const rows = Math.max(1, Math.ceil(total / cols))
  const col = index % cols
  const row = Math.floor(index / cols)
  const xPad = 155
  const yPad = 175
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
  { key: 'pending_verification', label: 'New' },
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

function chairPositions(shape: SpatialTable['shape'], seats: number): Array<{ x: number; y: number; rot: number }> {
  const count = Math.max(2, Math.min(8, seats))
  const out: Array<{ x: number; y: number; rot: number }> = []
  if (shape === 'round') {
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 - Math.PI / 2
      out.push({ x: Math.cos(ang) * 54, y: Math.sin(ang) * 54, rot: (ang * 180) / Math.PI + 90 })
    }
    return out
  }
  if (shape === 'booth') {
    // Bench seat at top + chairs along bottom
    out.push({ x: -24, y: -42, rot: 0 }, { x: 0, y: -42, rot: 0 }, { x: 24, y: -42, rot: 0 })
    out.push({ x: -22, y: 42, rot: 0 }, { x: 22, y: 42, rot: 0 })
    return out
  }
  if (shape === 'rect') {
    const perSide = Math.max(2, Math.ceil(count / 2))
    for (let i = 0; i < perSide; i++) {
      const off = perSide === 1 ? 0 : -40 + (i / (perSide - 1)) * 80
      out.push({ x: off, y: -41, rot: 0 })
      out.push({ x: off, y: 41, rot: 0 })
    }
    return out.slice(0, count)
  }
  // square
  out.push({ x: 0, y: -47, rot: 0 }, { x: 0, y: 47, rot: 0 })
  if (count >= 3) out.push({ x: -53, y: 0, rot: 90 })
  if (count >= 4) out.push({ x: 53, y: 0, rot: 90 })
  return out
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
  theme,
}: {
  restaurantSlug: string
  appUrl: string
  initialVersion: number
  initialTables: SpatialTable[]
  initialSessions: ActiveTableSessionView[]
  initialOrders: OrderWithItems[]
  canEditLayout?: boolean
  staffCountOnline?: number
  theme?: FloorThemeTokens
}) {
  const brand = theme ?? {
    primary: '#800e16',
    paper: '#f8f6f2',
    surface: '#ffffff',
    ink: '#241514',
    muted: '#6f605b',
    line: '#e6dfd7',
  }

  const stateMeta: Record<TableState, { label: string; color: string; soft: string; pulse?: boolean }> = {
    available: { label: 'Available', color: '#2b7a4b', soft: 'rgba(43,122,75,0.10)' },
    occupied: { label: 'Seated', color: brand.primary, soft: `${brand.primary}18` },
    verify: { label: 'Needs confirm', color: '#b4691e', soft: 'rgba(180,105,30,0.14)', pulse: true },
    ready: { label: 'Food ready', color: '#1b8a4b', soft: 'rgba(27,138,75,0.16)', pulse: true },
    bill: { label: 'Bill requested', color: '#b42334', soft: 'rgba(180,35,52,0.16)', pulse: true },
  }

  const canvasRef = useRef<HTMLDivElement | null>(null)
  const versionRef = useRef(initialVersion)

  const [tables, setTables] = useState<SpatialTable[]>(() =>
    initialTables.map((t, i) => {
      const def = defaultCoords(i, initialTables.length)
      return { ...t, layoutX: t.layoutX ?? def.x, layoutY: t.layoutY ?? def.y, shape: t.shape || 'square' }
    }),
  )
  const [sessions, setSessions] = useState<ActiveTableSessionView[]>(initialSessions)
  const [orders, setOrders] = useState<OrderWithItems[]>(initialOrders)
  const [zoneFilter, setZoneFilter] = useState<string>('all')
  const [selectedId, setSelectedId] = useState<string | null>(initialTables[0]?.id ?? null)
  const [view3d, setView3d] = useState(true)
  const [zoom, setZoom] = useState(1)
  const [editMode, setEditMode] = useState(false)
  const [savingLayout, setSavingLayout] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [busyPayId, setBusyPayId] = useState<string | null>(null)

  const [showAddTable, setShowAddTable] = useState(false)
  const [addMode, setAddMode] = useState<'single' | 'batch'>('single')
  const [newLabel, setNewLabel] = useState('')
  const [newPrefix, setNewPrefix] = useState('T')
  const [newStart, setNewStart] = useState(1)
  const [newEnd, setNewEnd] = useState(6)
  const [newZone, setNewZone] = useState('Main Dining')
  const [newSeats, setNewSeats] = useState(4)
  const [newShape, setNewShape] = useState<SpatialTable['shape']>('square')
  const [addingTable, setAddingTable] = useState(false)
  const [addError, setAddError] = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)

  const [dragState, setDragState] = useState<{
    id: string
    startX: number
    startY: number
    origX: number
    origY: number
  } | null>(null)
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
  }, [editMode])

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

  const liveState = useOrdersRealtime({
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

  // Smooth drag-and-drop in 2D Edit Mode
  useEffect(() => {
    if (!dragState) return
    function onMove(e: PointerEvent) {
      if (!dragState || !canvasRef.current) return
      const rect = canvasRef.current.getBoundingClientRect()
      const dx = ((e.clientX - dragState.startX) / Math.max(1, rect.width)) * 1000
      const dy = ((e.clientY - dragState.startY) / Math.max(1, rect.height)) * 1000
      const nextX = Math.max(70, Math.min(930, Math.round((dragState.origX + dx) / 20) * 20))
      const nextY = Math.max(90, Math.min(910, Math.round((dragState.origY + dy) / 20) * 20))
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

  const zones = useMemo(() => Array.from(new Set(tables.map((t) => t.zone))).sort(), [tables])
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

  const visibleTables = zoneFilter === 'all' ? tables : tables.filter((t) => t.zone === zoneFilter)
  const selectedTable = tables.find((t) => t.id === selectedId) ?? visibleTables[0] ?? null
  const selectedSession = selectedTable ? sessionByLabel.get(selectedTable.label.toLowerCase()) ?? null : null
  const selectedOrders = selectedTable
    ? orders.filter((o) => o.tableLabel.toLowerCase() === selectedTable.label.toLowerCase() && o.status !== 'cancelled')
    : []
  const selectedState = selectedTable ? getTableState(selectedTable) : 'available'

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

  function flash(text: string) {
    setNotice(text)
    setTimeout(() => setNotice(null), 3200)
  }

  function autoArrange() {
    setTables((prev) =>
      prev.map((t, i) => {
        const def = defaultCoords(i, prev.length)
        return { ...t, layoutX: def.x, layoutY: def.y }
      }),
    )
    flash('Tables arranged neatly — click Save Layout to keep it.')
  }

  async function saveLayout() {
    setSavingLayout(true)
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
        flash(d.error ?? 'Could not save layout.')
        return
      }
      setEditMode(false)
      setView3d(true)
      flash('Floor layout saved.')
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
        flash(d.error ?? 'Please serve all orders before marking paid.')
        return
      }
      await refreshData()
    } finally {
      setBusyPayId(null)
    }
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
          return { ...t, layoutX: t.layoutX ?? def.x, layoutY: t.layoutY ?? def.y, shape: t.shape || 'square' }
        }),
      ])
      if (createdList[0]) setSelectedId(createdList[0].id)
      setNewLabel('')
      setShowAddTable(false)
      flash(
        createdList.length > 1
          ? `Added ${createdList.length} tables. QR codes are ready in QR Studio.`
          : `Added Table ${createdList[0]?.label ?? ''}. QR code is ready in QR Studio.`,
      )
    } finally {
      setAddingTable(false)
    }
  }

  async function handleDeleteTable(table: SpatialTable) {
    if (!window.confirm(`Delete Table ${table.label} and its QR code?`)) return
    setDeletingId(table.id)
    try {
      const res = await fetch('/api/tables', {
        method: 'DELETE',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id: table.id }),
      })
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string }
      if (!res.ok || !json.ok) {
        flash(json.error ?? 'Could not delete table.')
        return
      }
      setTables((prev) => prev.filter((t) => t.id !== table.id))
      if (selectedId === table.id) setSelectedId(null)
      flash(`Removed Table ${table.label}.`)
    } finally {
      setDeletingId(null)
    }
  }

  function copyQr(table: SpatialTable) {
    void navigator.clipboard.writeText(`${appUrl}/r/${restaurantSlug}/dine-${table.qrCode}`)
    setCopiedId(table.id)
    setTimeout(() => setCopiedId(null), 1600)
  }

  const isTilted = view3d && !editMode
  const ringCirc = 2 * Math.PI * 16

  const addTableModal = showAddTable ? (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1e100f]/45 p-4 backdrop-blur-[2px]">
      <form
        onSubmit={handleAddTable}
        className="w-full max-w-md rounded-2xl border border-line bg-white p-5 text-ink shadow-2xl"
      >
        <div className="flex items-start justify-between gap-2 border-b border-line pb-3">
          <div>
            <h2 className="text-[16px] font-semibold">Add Tables</h2>
            <p className="mt-0.5 text-[12px] text-muted">
              Each table gets its own printable QR code automatically.
            </p>
          </div>
          <button type="button" onClick={() => setShowAddTable(false)} className="text-muted hover:text-ink">
            <X className="size-4" />
          </button>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-1 rounded-lg border border-line bg-paper p-0.5">
          {(['single', 'batch'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setAddMode(m)}
              className={cn(
                'h-8 rounded-md text-[12px] font-medium transition-colors',
                addMode === m ? 'bg-white text-ink shadow-xs' : 'text-muted hover:text-ink',
              )}
            >
              {m === 'single' ? 'Single Table' : 'Quick Range'}
            </button>
          ))}
        </div>

        <div className="mt-4 grid gap-3">
          {addMode === 'single' ? (
            <label className="grid gap-1">
              <span className="text-[12px] font-medium">Table Label *</span>
              <input required autoFocus value={newLabel} onChange={(e) => setNewLabel(e.target.value)} placeholder="e.g. T1, A4, VIP-1" className="dg-input font-mono" />
            </label>
          ) : (
            <div className="grid grid-cols-3 gap-2">
              <label className="grid gap-1">
                <span className="text-[12px] font-medium">Prefix</span>
                <input value={newPrefix} onChange={(e) => setNewPrefix(e.target.value)} className="dg-input font-mono" />
              </label>
              <label className="grid gap-1">
                <span className="text-[12px] font-medium">From</span>
                <input type="number" min={1} max={500} value={newStart} onChange={(e) => setNewStart(Number(e.target.value) || 1)} className="dg-input font-mono" />
              </label>
              <label className="grid gap-1">
                <span className="text-[12px] font-medium">To</span>
                <input type="number" min={1} max={500} value={newEnd} onChange={(e) => setNewEnd(Number(e.target.value) || 1)} className="dg-input font-mono" />
              </label>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2.5">
            <label className="grid gap-1">
              <span className="text-[12px] font-medium">Zone</span>
              <input value={newZone} onChange={(e) => setNewZone(e.target.value)} placeholder="Main Dining" className="dg-input" />
            </label>
            <label className="grid gap-1">
              <span className="text-[12px] font-medium">Seats</span>
              <input type="number" min={1} max={24} value={newSeats} onChange={(e) => setNewSeats(Math.max(1, Math.min(24, Number(e.target.value) || 4)))} className="dg-input font-mono" />
            </label>
          </div>

          <div className="grid gap-1">
            <span className="text-[12px] font-medium">Table Shape</span>
            <div className="grid grid-cols-4 gap-1.5">
              {(['square', 'round', 'rect', 'booth'] as const).map((shape) => (
                <button
                  key={shape}
                  type="button"
                  onClick={() => setNewShape(shape)}
                  className={cn(
                    'h-8 rounded-lg border text-[11.5px] font-medium capitalize',
                    newShape === shape ? 'text-white' : 'border-line bg-white text-muted hover:text-ink',
                  )}
                  style={newShape === shape ? { backgroundColor: brand.primary, borderColor: brand.primary } : undefined}
                >
                  {shape}
                </button>
              ))}
            </div>
          </div>

          {addError ? <p className="text-[12px] font-medium text-red">{addError}</p> : null}
        </div>

        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={() => setShowAddTable(false)} className="dg-btn dg-btn-outline dg-btn-sm">
            Cancel
          </button>
          <button
            type="submit"
            disabled={addingTable}
            className="dg-btn dg-btn-sm text-white"
            style={{ backgroundColor: brand.primary }}
          >
            {addingTable ? 'Creating…' : addMode === 'batch' ? 'Create Range' : 'Create Table'}
          </button>
        </div>
      </form>
    </div>
  ) : null

  if (tables.length === 0) {
    return (
      <>
        <div
          className="rounded-2xl border p-12 text-center"
          style={{ backgroundColor: brand.surface, borderColor: brand.line }}
        >
          <div
            className="mx-auto flex size-14 items-center justify-center rounded-2xl shadow-sm"
            style={{ backgroundColor: `${brand.primary}14`, color: brand.primary }}
          >
            <Box className="size-7" />
          </div>
          <h2 className="mt-4 text-[18px] font-semibold" style={{ color: brand.ink }}>
            Build your 3D dining room
          </h2>
          <p className="mx-auto mt-1 max-w-md text-[13px]" style={{ color: brand.muted }}>
            Add your first tables (or a quick range like T1–T12) to arrange your 3D floor plan and generate table QR codes.
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            {canEditLayout ? (
              <button
                type="button"
                onClick={() => {
                  setAddError(null)
                  setShowAddTable(true)
                }}
                className="dg-btn dg-btn-sm text-white"
                style={{ backgroundColor: brand.primary }}
              >
                <Plus className="size-4" />
                Add Tables
              </button>
            ) : null}
            <Link href="/dashboard/qr" className="dg-btn dg-btn-outline dg-btn-sm">
              Open QR Studio
            </Link>
          </div>
        </div>
        {addTableModal}
      </>
    )
  }

  return (
    <div
      className="flex flex-col overflow-hidden rounded-2xl border shadow-[0_12px_40px_rgba(36,21,20,0.06)]"
      style={{ backgroundColor: brand.surface, borderColor: brand.line }}
    >
      {/* Top Controls Bar (harmonized with outlet's brand theme!) */}
      <div
        className="flex flex-wrap items-center justify-between gap-2.5 border-b px-4 py-2.5"
        style={{ borderColor: brand.line, backgroundColor: brand.paper }}
      >
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#cde0cc] bg-[#f3f8f2] px-2.5 py-0.5 text-[11px] font-semibold text-[#1f6a32]">
            <span className={cn('size-1.5 rounded-full bg-[#1f6a32]', liveState === 'live' && 'animate-pulse')} />
            Live
          </span>

          {/* Zone filter pills */}
          <div className="flex flex-wrap items-center gap-1">
            <button
              type="button"
              onClick={() => setZoneFilter('all')}
              className={cn(
                'h-7 rounded-full border px-2.5 text-[11.5px] font-medium transition-colors',
                zoneFilter === 'all' ? 'text-white' : 'bg-white text-muted hover:text-ink',
              )}
              style={
                zoneFilter === 'all'
                  ? { backgroundColor: brand.ink, borderColor: brand.ink }
                  : { borderColor: brand.line }
              }
            >
              All ({tables.length})
            </button>
            {zones.map((z) => (
              <button
                key={z}
                type="button"
                onClick={() => setZoneFilter(z)}
                className={cn(
                  'h-7 rounded-full border px-2.5 text-[11.5px] font-medium transition-colors',
                  zoneFilter === z ? 'text-white' : 'bg-white text-muted hover:text-ink',
                )}
                style={
                  zoneFilter === z
                    ? { backgroundColor: brand.ink, borderColor: brand.ink }
                    : { borderColor: brand.line }
                }
              >
                {z}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* 3D Isometric / 2D Top Switch */}
          {!editMode ? (
            <div className="inline-flex items-center rounded-full border bg-white p-0.5" style={{ borderColor: brand.line }}>
              <button
                type="button"
                onClick={() => setView3d(true)}
                className={cn(
                  'inline-flex h-6.5 items-center gap-1 rounded-full px-2.5 text-[11px] font-semibold transition-colors',
                  view3d ? 'text-white' : 'text-muted hover:text-ink',
                )}
                style={view3d ? { backgroundColor: brand.primary } : undefined}
              >
                <Box className="size-3" /> 3D
              </button>
              <button
                type="button"
                onClick={() => setView3d(false)}
                className={cn(
                  'inline-flex h-6.5 items-center gap-1 rounded-full px-2.5 text-[11px] font-semibold transition-colors',
                  !view3d ? 'text-white' : 'text-muted hover:text-ink',
                )}
                style={!view3d ? { backgroundColor: brand.primary } : undefined}
              >
                <Layers className="size-3" /> 2D
              </button>
            </div>
          ) : null}

          {/* Zoom controls */}
          {!editMode ? (
            <div className="hidden items-center gap-0.5 rounded-full border bg-white p-0.5 sm:inline-flex" style={{ borderColor: brand.line }}>
              {[0.85, 1, 1.15].map((z) => (
                <button
                  key={z}
                  type="button"
                  onClick={() => setZoom(z)}
                  className={cn(
                    'h-6.5 rounded-full px-2 text-[10.5px] font-semibold tabular-nums transition-colors',
                    zoom === z ? 'bg-stone text-ink' : 'text-muted hover:text-ink',
                  )}
                >
                  {Math.round(z * 100)}%
                </button>
              ))}
            </div>
          ) : null}

          {editMode ? (
            <>
              <button type="button" onClick={autoArrange} className="dg-btn dg-btn-outline dg-btn-sm bg-white">
                <LayoutGrid className="size-3.5" />
                Auto-grid
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditMode(false)
                  setView3d(true)
                }}
                className="dg-btn dg-btn-outline dg-btn-sm bg-white"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={savingLayout}
                onClick={saveLayout}
                className="dg-btn dg-btn-sm text-white"
                style={{ backgroundColor: brand.primary }}
              >
                <Save className="size-3.5" />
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
                className="inline-flex h-7.5 items-center gap-1 rounded-full px-3 text-[11.5px] font-semibold text-white transition-opacity hover:opacity-90"
                style={{ backgroundColor: brand.primary }}
              >
                <Plus className="size-3.5" />
                Add Table
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditMode(true)
                  setView3d(false)
                }}
                className="inline-flex h-7.5 items-center gap-1.5 rounded-full border bg-white px-3 text-[11.5px] font-medium text-ink transition-colors hover:border-ink/40"
                style={{ borderColor: brand.line }}
              >
                <Move className="size-3.5" />
                Edit Layout
              </button>
            </>
          ) : null}
        </div>
      </div>

      {notice ? (
        <div
          className="flex items-center justify-between border-b px-4 py-2 text-[12px] font-medium"
          style={{ borderColor: brand.line, backgroundColor: `${brand.primary}10`, color: brand.ink }}
        >
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)}>
            <X className="size-3.5" />
          </button>
        </div>
      ) : null}

      {/* Main Split: 3D Architectural Stage + Right Brand Inspector */}
      <div className="grid min-h-[540px] lg:grid-cols-[1fr_316px]">
        {/* 3D Architectural Stage */}
        <div
          className="relative flex min-h-[480px] items-center justify-center overflow-hidden p-4 select-none sm:p-8"
          style={{
            background: `radial-gradient(circle at 30% 15%, ${brand.surface} 0%, ${brand.paper} 62%, ${brand.line} 100%)`,
          }}
        >
          {/* Floating subtle legend */}
          <div
            className="absolute bottom-3.5 left-4 z-20 hidden flex-wrap items-center gap-3 rounded-full border bg-white/90 px-3 py-1.5 text-[10.5px] font-medium shadow-xs backdrop-blur-sm sm:flex"
            style={{ borderColor: brand.line, color: brand.muted }}
          >
            {(['available', 'occupied', 'verify', 'ready', 'bill'] as TableState[]).map((k) => (
              <span key={k} className="inline-flex items-center gap-1.5">
                <span
                  className={cn('size-2 rounded-full', stateMeta[k].pulse && 'animate-pulse')}
                  style={{ backgroundColor: stateMeta[k].color }}
                />
                {stateMeta[k].label}
              </span>
            ))}
          </div>

          {editMode ? (
            <div className="absolute left-4 top-3.5 z-20 rounded-full border bg-white/95 px-3 py-1 text-[11px] font-semibold shadow-xs" style={{ borderColor: brand.primary, color: brand.primary }}>
              Drag tables anywhere · Click to reshape · Save when ready
            </div>
          ) : null}

          {/* 3D Isometric Perspective Floor Slab */}
          <div
            ref={canvasRef}
            className="relative h-[430px] w-full max-w-[780px] transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]"
            style={{
              transformStyle: 'preserve-3d',
              transform: isTilted
                ? `perspective(1500px) rotateX(46deg) rotateZ(-16deg) scale(${zoom * 0.92})`
                : `perspective(1500px) rotateX(0deg) rotateZ(0deg) scale(${zoom})`,
            }}
          >
            {/* Floor slab base + extruded 3D plinth thickness */}
            <div
              className="absolute inset-0 rounded-[26px] border-2"
              style={{
                backgroundColor: brand.surface,
                borderColor: brand.line,
                backgroundImage: `linear-gradient(to right, ${brand.line}55 1px, transparent 1px), linear-gradient(to bottom, ${brand.line}55 1px, transparent 1px)`,
                backgroundSize: '42px 42px',
                boxShadow: isTilted
                  ? `16px 26px 0 -2px ${brand.line}, 24px 36px 48px rgba(36,21,20,0.16), inset 0 0 80px ${brand.paper}`
                  : `0 10px 30px rgba(36,21,20,0.06), inset 0 0 40px ${brand.paper}`,
                transition: 'box-shadow 0.7s ease',
              }}
            >
              {/* Subtle brand lighting corner accent */}
              <div
                className="pointer-events-none absolute inset-0 rounded-[24px]"
                style={{
                  background: `radial-gradient(480px 300px at 15% 10%, ${brand.primary}0d, transparent 70%)`,
                }}
              />

              {/* Entrance mat marker */}
              <div
                className="pointer-events-none absolute bottom-2.5 left-1/2 -translate-x-1/2 rounded-full border px-4 py-0.5 text-[9.5px] font-bold uppercase tracking-[0.22em]"
                style={{
                  borderColor: brand.line,
                  backgroundColor: brand.paper,
                  color: brand.muted,
                }}
              >
                Entrance
              </div>
            </div>

            {/* 3D Extruded Tables */}
            {visibleTables.map((t) => {
              const state = getTableState(t)
              const meta = stateMeta[state]
              const sess = sessionByLabel.get(t.label.toLowerCase())
              const isSelected = selectedTable?.id === t.id
              const isDragging = dragState?.id === t.id

              const w = t.shape === 'rect' ? 116 : t.shape === 'booth' ? 104 : t.shape === 'round' ? 78 : 82
              const h = t.shape === 'rect' ? 62 : t.shape === 'booth' ? 64 : t.shape === 'round' ? 78 : 74
              const radius =
                t.shape === 'round'
                  ? '999px'
                  : t.shape === 'booth'
                    ? '24px 24px 10px 10px'
                    : '16px'
              const chairs = chairPositions(t.shape, t.seats)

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
                  className={cn(
                    'group absolute transition-transform duration-300 ease-out',
                    editMode ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer',
                    isDragging && 'z-30',
                  )}
                  style={{
                    left: `${(t.layoutX ?? 500) / 10}%`,
                    top: `${(t.layoutY ?? 500) / 10}%`,
                    width: `${w}px`,
                    height: `${h}px`,
                    transformStyle: 'preserve-3d',
                    transform: isDragging
                      ? 'translate(-50%, -50%) translateZ(26px) scale(1.06)'
                      : isSelected
                        ? 'translate(-50%, -50%) translateZ(18px)'
                        : 'translate(-50%, -50%) translateZ(8px)',
                  }}
                >
                  {/* Soft cast shadow on the floor slab */}
                  <div
                    className="pointer-events-none absolute inset-0"
                    style={{
                      borderRadius: radius,
                      background: 'rgba(36,21,20,0.16)',
                      filter: 'blur(9px)',
                      transform: isTilted
                        ? 'translateZ(-10px) translate(8px, 12px) scale(0.98)'
                        : 'translateY(6px) scale(0.96)',
                    }}
                  />

                  {/* Expanding live pulse ripple ring for Food Ready / Bill Requested / Pending */}
                  {meta.pulse && !editMode ? (
                    <span
                      className="pointer-events-none absolute -inset-2 animate-ping opacity-35"
                      style={{
                        borderRadius: radius,
                        border: `2px solid ${meta.color}`,
                        animationDuration: '2.2s',
                      }}
                    />
                  ) : null}

                  {/* Architectural 3D Chairs */}
                  {chairs.map((ch, idx) => (
                    <span
                      key={idx}
                      aria-hidden="true"
                      className="pointer-events-none absolute left-1/2 top-1/2 rounded-[5px] border transition-colors"
                      style={{
                        width: '20px',
                        height: '12px',
                        marginLeft: '-10px',
                        marginTop: '-6px',
                        transform: `translate(${ch.x}px, ${ch.y}px) rotate(${ch.rot}deg)`,
                        backgroundColor: sess ? meta.soft : brand.paper,
                        borderColor: sess ? `${meta.color}66` : brand.line,
                        boxShadow: isTilted ? `2px 3px 0 ${brand.line}` : 'none',
                      }}
                    />
                  ))}

                  {/* Extruded Tabletop Slab */}
                  <div
                    className={cn(
                      'relative flex h-full w-full flex-col items-center justify-center border-2 transition-all duration-200',
                      !editMode && 'group-hover:-translate-y-0.5',
                    )}
                    style={{
                      borderRadius: radius,
                      background: sess
                        ? `linear-gradient(145deg, #ffffff 0%, ${meta.soft} 100%)`
                        : `linear-gradient(145deg, #ffffff 0%, ${brand.paper} 100%)`,
                      borderColor: isSelected ? brand.primary : sess ? meta.color : brand.line,
                      boxShadow: isTilted
                        ? `5px 7px 0 -1px ${isSelected ? brand.primary : sess ? `${meta.color}99` : brand.line}, 0 8px 18px rgba(36,21,20,0.08)`
                        : isSelected
                          ? `0 0 0 3px ${brand.primary}25`
                          : '0 2px 6px rgba(36,21,20,0.05)',
                    }}
                  >
                    <span className="font-mono text-[13px] font-bold tracking-tight" style={{ color: brand.ink }}>
                      {t.label}
                    </span>
                    {!isTilted ? (
                      sess ? (
                        <span className="font-mono text-[10.5px] font-semibold tabular-nums" style={{ color: meta.color }}>
                          {formatInr(sess.totalInr)}
                        </span>
                      ) : (
                        <span className="text-[9.5px]" style={{ color: brand.muted }}>
                          {t.seats} seats
                        </span>
                      )
                    ) : null}
                  </div>

                  {/* Upright Billboard Floating 3D Pin (always faces camera crisply in 3D!) */}
                  {isTilted && (sess || isSelected) ? (
                    <div
                      className="pointer-events-none absolute left-1/2 top-1/2 z-20 flex -translate-x-1/2 flex-col items-center"
                      style={{
                        transform: 'translate(-50%, -115%) rotateZ(16deg) rotateX(-46deg)',
                        transformOrigin: 'bottom center',
                      }}
                    >
                      <div
                        className="flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[10.5px] font-bold text-white shadow-lg"
                        style={{ backgroundColor: sess ? meta.color : brand.ink }}
                      >
                        {sess ? (
                          <>
                            <span className="font-mono tabular-nums">{formatInr(sess.totalInr)}</span>
                            <span className="opacity-70">·</span>
                            <span className="font-mono text-[9.5px] opacity-90">
                              {state === 'bill' ? 'BILL' : state === 'ready' ? 'READY' : state === 'verify' ? 'NEW' : formatDwell(sess.openedAt)}
                            </span>
                          </>
                        ) : (
                          <span>{t.label} · {t.seats}p</span>
                        )}
                      </div>
                      <span
                        className="h-3 w-[1.5px]"
                        style={{ backgroundColor: sess ? meta.color : brand.ink, opacity: 0.6 }}
                      />
                    </div>
                  ) : null}
                </div>
              )
            })}
          </div>
        </div>

        {/* Right Brand-Matched Inspector Drawer */}
        <aside
          className="flex flex-col border-t bg-white lg:border-l lg:border-t-0"
          style={{ borderColor: brand.line }}
        >
          {selectedTable ? (
            <div className="flex flex-1 flex-col gap-4 p-4">
              <div className="flex items-start justify-between gap-2 border-b pb-3" style={{ borderColor: brand.line }}>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="font-mono text-[19px] font-bold" style={{ color: brand.ink }}>
                      Table {selectedTable.label}
                    </h2>
                    <span
                      className="rounded-full px-2 py-0.5 text-[10px] font-semibold"
                      style={{
                        backgroundColor: stateMeta[selectedState].soft,
                        color: stateMeta[selectedState].color,
                      }}
                    >
                      {stateMeta[selectedState].label}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11.5px]" style={{ color: brand.muted }}>
                    {selectedTable.zone} · {selectedTable.seats} seats · {selectedTable.shape}
                  </p>
                </div>

                <div className="flex items-center gap-1">
                  <Link
                    href={`/dashboard/qr?table=${encodeURIComponent(selectedTable.qrCode)}`}
                    title="Design table QR"
                    className="inline-flex size-8 items-center justify-center rounded-lg border bg-paper/60 text-muted hover:text-ink"
                    style={{ borderColor: brand.line }}
                  >
                    <QrCode className="size-3.5" />
                  </Link>
                  <button
                    type="button"
                    onClick={() => copyQr(selectedTable)}
                    title="Copy table link"
                    className="inline-flex size-8 items-center justify-center rounded-lg border bg-paper/60 text-muted hover:text-ink"
                    style={{ borderColor: brand.line }}
                  >
                    {copiedId === selectedTable.id ? (
                      <Check className="size-3.5 text-[#1f6a32]" />
                    ) : (
                      <Copy className="size-3.5" />
                    )}
                  </button>
                  {canEditLayout ? (
                    <button
                      type="button"
                      disabled={deletingId === selectedTable.id}
                      onClick={() => handleDeleteTable(selectedTable)}
                      title="Delete table"
                      className="inline-flex size-8 items-center justify-center rounded-lg border bg-paper/60 text-muted hover:text-red disabled:opacity-40"
                      style={{ borderColor: brand.line }}
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  ) : null}
                </div>
              </div>

              {editMode ? (
                <div
                  className="grid gap-3 rounded-xl border p-3"
                  style={{ borderColor: `${brand.primary}40`, backgroundColor: `${brand.primary}08` }}
                >
                  <p className="text-[11px] font-semibold uppercase tracking-[0.07em]" style={{ color: brand.primary }}>
                    Table Style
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
                          selectedTable.shape === shape ? 'text-white' : 'bg-white text-muted hover:text-ink',
                        )}
                        style={
                          selectedTable.shape === shape
                            ? { backgroundColor: brand.primary, borderColor: brand.primary }
                            : { borderColor: brand.line }
                        }
                      >
                        {shape}
                      </button>
                    ))}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="grid gap-1">
                      <span className="text-[10.5px] font-medium text-muted">Zone</span>
                      <input
                        value={selectedTable.zone}
                        onChange={(e) =>
                          setTables((prev) =>
                            prev.map((t) =>
                              t.id === selectedTable.id ? { ...t, zone: e.target.value } : t,
                            ),
                          )
                        }
                        className="dg-input py-1.5 text-[12px]"
                      />
                    </label>
                    <label className="grid gap-1">
                      <span className="text-[10.5px] font-medium text-muted">Seats</span>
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
                        className="dg-input py-1.5 font-mono text-[12px]"
                      />
                    </label>
                  </div>
                </div>
              ) : null}

              {selectedSession ? (
                <>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="rounded-xl border p-2.5" style={{ borderColor: brand.line, backgroundColor: brand.paper }}>
                      <p className="text-[10px] font-medium uppercase tracking-[0.06em] text-muted">Bill Total</p>
                      <p className="mt-0.5 font-mono text-[18px] font-bold tabular-nums" style={{ color: brand.ink }}>
                        {formatInr(selectedSession.totalInr)}
                      </p>
                    </div>
                    <div className="rounded-xl border p-2.5" style={{ borderColor: brand.line, backgroundColor: brand.paper }}>
                      <p className="text-[10px] font-medium uppercase tracking-[0.06em] text-muted">Time Seated</p>
                      <p className="mt-0.5 font-mono text-[18px] font-bold tabular-nums" style={{ color: brand.primary }}>
                        {formatDwell(selectedSession.openedAt)}
                      </p>
                    </div>
                  </div>

                  <div className="rounded-xl border px-3 py-2 text-[12px]" style={{ borderColor: brand.line }}>
                    <p className="font-semibold" style={{ color: brand.ink }}>
                      {selectedSession.guestName || 'Walk-in Guest'}
                    </p>
                    {selectedSession.guestPhone ? (
                      <p className="font-mono text-[11px] text-muted">{selectedSession.guestPhone}</p>
                    ) : null}
                  </div>

                  <div className="no-scrollbar flex-1 space-y-2.5 overflow-y-auto">
                    <p className="text-[10.5px] font-semibold uppercase tracking-[0.07em] text-muted">
                      Orders ({selectedOrders.length})
                    </p>
                    {selectedOrders.map((ord) => {
                      const idx = pipelineIdx(ord.status)
                      return (
                        <div key={ord.id} className="rounded-xl border p-3" style={{ borderColor: brand.line, backgroundColor: brand.paper }}>
                          <div className="flex items-center justify-between gap-2 text-[11.5px]">
                            <span className="font-mono font-semibold text-ink">{ord.orderNumber}</span>
                            <span className="font-mono text-muted">{formatInr(ord.totalInr)}</span>
                          </div>
                          <div className="mt-2 flex items-center gap-1">
                            {ORDER_PIPELINE.map((st, sIdx) => (
                              <span
                                key={st.key}
                                title={st.label}
                                className="h-1 flex-1 rounded-full"
                                style={{ backgroundColor: sIdx <= idx ? brand.primary : brand.line }}
                              />
                            ))}
                          </div>
                          <ul className="mt-2 space-y-1 text-[11.5px]">
                            {ord.items.map((it) => (
                              <li key={it.id} className="flex items-start gap-1.5 text-ink">
                                {it.prepared ? (
                                  <CheckCircle2 className="mt-0.5 size-3 shrink-0 text-[#1f6a32]" />
                                ) : (
                                  <Circle className="mt-0.5 size-3 shrink-0 text-muted/40" />
                                )}
                                <span className="min-w-0 flex-1">
                                  <strong className="font-mono">{it.quantity}×</strong> {it.nameSnapshot}
                                  {it.selectedModifiers?.length ? (
                                    <span className="block text-[10px] text-muted">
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

                  <div className="grid gap-2 border-t pt-3" style={{ borderColor: brand.line }}>
                    <div className="grid grid-cols-2 gap-2">
                      <Link href={`/dashboard/tables/${selectedSession.id}/bill`} className="dg-btn dg-btn-outline dg-btn-sm">
                        <ReceiptText className="size-3.5" />
                        Bill &amp; Split
                      </Link>
                      {selectedOrders[0] ? (
                        <Link href={`/dashboard/orders/${selectedOrders[0].id}/print`} target="_blank" className="dg-btn dg-btn-outline dg-btn-sm">
                          <Printer className="size-3.5" />
                          Print Bill
                        </Link>
                      ) : null}
                    </div>
                    {selectedSession.canMarkPaid ? (
                      <button
                        type="button"
                        disabled={busyPayId === selectedSession.id}
                        onClick={() => markTablePaid(selectedSession.id)}
                        className="dg-btn dg-btn-sm w-full bg-[#1f6a32] text-white hover:bg-[#195729]"
                      >
                        <CheckCircle2 className="size-4" />
                        {busyPayId === selectedSession.id ? 'Closing…' : `Mark Paid (${formatInr(selectedSession.totalInr)})`}
                      </button>
                    ) : (
                      <p className="rounded-lg bg-paper px-3 py-1.5 text-center text-[11px] text-muted">
                        Serve remaining {selectedSession.incompleteCount} order(s) to close bill
                      </p>
                    )}
                  </div>
                </>
              ) : (
                <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
                  <div
                    className="flex size-12 items-center justify-center rounded-2xl"
                    style={{ backgroundColor: `${brand.primary}12`, color: brand.primary }}
                  >
                    <Users className="size-5" />
                  </div>
                  <div>
                    <p className="text-[13.5px] font-semibold" style={{ color: brand.ink }}>Ready for guests</p>
                    <p className="mt-0.5 text-[11.5px] text-muted">
                      {selectedTable.seats} seats open in {selectedTable.zone}.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                    <a
                      href={`${appUrl}/r/${restaurantSlug}/dine-${selectedTable.qrCode}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="dg-btn dg-btn-outline dg-btn-sm"
                    >
                      Open Menu <ExternalLink className="size-3" />
                    </a>
                    <Link
                      href="/dashboard/waiter"
                      className="dg-btn dg-btn-sm text-white"
                      style={{ backgroundColor: brand.primary }}
                    >
                      Take Order
                    </Link>
                  </div>
                </div>
              )}
            </div>
          ) : null}
        </aside>
      </div>

      {/* Bottom Summary Strip */}
      <div
        className="flex flex-wrap items-center justify-between gap-3 border-t px-4 py-2.5"
        style={{ borderColor: brand.line, backgroundColor: brand.paper }}
      >
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-2.5">
            <svg width="36" height="36" viewBox="0 0 40 40" className="-rotate-90">
              <circle cx="20" cy="20" r="16" fill="none" stroke={brand.line} strokeWidth="3.5" />
              <circle
                cx="20"
                cy="20"
                r="16"
                fill="none"
                stroke={brand.primary}
                strokeWidth="3.5"
                strokeLinecap="round"
                strokeDasharray={ringCirc}
                strokeDashoffset={ringCirc * (1 - occupancyPct / 100)}
              />
            </svg>
            <div>
              <p className="font-mono text-[13.5px] font-bold leading-none tabular-nums" style={{ color: brand.ink }}>
                {occupancyPct}%
              </p>
              <p className="mt-0.5 text-[10px] text-muted">
                {occupiedTables}/{tables.length} seated
              </p>
            </div>
          </div>

          <div className="h-6 w-px" style={{ backgroundColor: brand.line }} />

          <div>
            <p className="text-[10px] uppercase tracking-[0.06em] text-muted">Open Bills</p>
            <p className="font-mono text-[13.5px] font-bold tabular-nums" style={{ color: brand.ink }}>
              {formatInr(floorRevenue)}
            </p>
          </div>
          <div>
            <p className="text-[10px] uppercase tracking-[0.06em] text-muted">Guests Seated</p>
            <p className="font-mono text-[13.5px] font-bold tabular-nums" style={{ color: brand.ink }}>
              {occupiedSeats}/{totalSeats}
            </p>
          </div>
          <div>
            <p className="text-[10px] uppercase tracking-[0.06em] text-muted">Staff On Duty</p>
            <p className="font-mono text-[13.5px] font-bold tabular-nums text-[#1f6a32]">
              {staffCountOnline}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
          {readyAlerts > 0 ? (
            <span className="rounded-full bg-[#edf7ef] px-2.5 py-0.5 text-[#1f6a32]">
              {readyAlerts} Food ready
            </span>
          ) : null}
          {billAlerts > 0 ? (
            <span className="rounded-full bg-[#fbf0f1] px-2.5 py-0.5 text-red">
              {billAlerts} Bill requested
            </span>
          ) : null}
          {verifyAlerts > 0 ? (
            <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-amber-800">
              {verifyAlerts} Needs confirm
            </span>
          ) : null}
          {readyAlerts === 0 && billAlerts === 0 && verifyAlerts === 0 ? (
            <span className="text-muted">All tables running smoothly</span>
          ) : null}
        </div>
      </div>

      {addTableModal}
    </div>
  )
}
