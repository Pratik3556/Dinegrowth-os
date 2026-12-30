'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import {
  Check,
  CheckCircle2,
  Circle,
  Compass,
  Copy,
  ExternalLink,
  Layers,
  Loader2,
  Moon,
  Move,
  Plus,
  Printer,
  QrCode,
  ReceiptText,
  RotateCw,
  Save,
  Sparkles,
  Sun,
  Sunset,
  Trash2,
  Trees,
  Users,
  X,
} from 'lucide-react'
import {
  resolveIstSky,
  type CanvasTable,
  type CanvasTableState,
  type TimeOfDayMode,
} from '@/components/dashboard/floor-3d-canvas'
import {
  FLOOR_MATERIALS,
  FLOOR_PROP_CATALOG,
  type FloorMaterial,
  type FloorProp,
  type FloorPropKind,
  type FloorScene,
  type FloorZone,
} from '@/lib/floor-scene'
import { useOrdersRealtime } from '@/lib/hooks/use-orders-realtime'
import type { ActiveTableSessionView, OrderWithItems } from '@/lib/services/orders'
import { formatInr } from '@/lib/format'
import { cn } from '@/lib/utils'

const Floor3DCanvas = dynamic(
  () => import('@/components/dashboard/floor-3d-canvas').then((m) => m.Floor3DCanvas),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[600px] items-center justify-center bg-paper text-[13px] text-muted">
        <Loader2 className="mr-2 size-4 animate-spin" /> Loading 3D dining room…
      </div>
    ),
  },
)

export type FloorThemeTokens = {
  primary: string
  paper: string
  surface: string
  ink: string
  muted: string
  line: string
}

export type SpatialTable = CanvasTable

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

function defaultCoords(index: number, total: number): { x: number; y: number } {
  const cols = Math.max(2, Math.min(5, Math.ceil(Math.sqrt(total * 1.35))))
  const rows = Math.max(1, Math.ceil(total / cols))
  const col = index % cols
  const row = Math.floor(index / cols)
  const xPad = 160
  const yPad = 180
  return {
    x: cols === 1 ? 500 : Math.round(xPad + (col / (cols - 1)) * (1000 - xPad * 2)),
    y: rows === 1 ? 500 : Math.round(yPad + (row / (rows - 1)) * (1000 - yPad * 2)),
  }
}

function formatDwell(iso: string): string {
  const mins = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60_000))
  if (mins < 60) return `${mins}m`
  const h = Math.floor(mins / 60)
  return `${h}h ${mins % 60}m`
}

export function OwnerFloorMap({
  restaurantSlug,
  appUrl,
  initialVersion,
  initialTables,
  initialScene,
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
  initialScene: FloorScene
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

  const versionRef = useRef(initialVersion)

  const [zones, setZones] = useState<FloorZone[]>(initialScene.zones)
  const [activeZoneName, setActiveZoneName] = useState<string>(initialScene.zones[0]?.name ?? 'Main Dining')
  const [props, setProps] = useState<FloorProp[]>(initialScene.props)
  const [tables, setTables] = useState<SpatialTable[]>(() =>
    initialTables.map((t, i) => {
      const def = defaultCoords(i, initialTables.length)
      return { ...t, layoutX: t.layoutX ?? def.x, layoutY: t.layoutY ?? def.y, shape: t.shape || 'square' }
    }),
  )
  const [sessions, setSessions] = useState<ActiveTableSessionView[]>(initialSessions)
  const [orders, setOrders] = useState<OrderWithItems[]>(initialOrders)

  const [editMode, setEditMode] = useState(false)
  const [placingProp, setPlacingProp] = useState<FloorPropKind | null>(null)
  // Start NULL so the 3D Floor Map takes FULL 100% tab width! Side panel appears only when editing or inspecting a clicked table/prop.
  const [selectedEntity, setSelectedEntity] = useState<{ type: 'table' | 'prop'; id: string } | null>(null)
  const [timeMode, setTimeMode] = useState<TimeOfDayMode>('auto')
  const [skyNow, setSkyNow] = useState(() => resolveIstSky('auto'))
  const [cameraCommand, setCameraCommand] = useState<{ kind: 'orbit' | 'top' | 'reset'; seq: number }>({
    kind: 'orbit',
    seq: 0,
  })
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null)
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [busyPayId, setBusyPayId] = useState<string | null>(null)
  const [busyQrLabel, setBusyQrLabel] = useState<string | null>(null)

  async function switchTableQrMode(tableLabel: string, mode: 'review' | 'ordering') {
    setBusyQrLabel(tableLabel)
    try {
      const res = await fetch('/api/tables/qr-mode', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ tableLabel, mode }),
      })
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string }
      if (!res.ok || !data.ok) {
        flash(data.error ?? 'Could not update QR mode.', false)
        return
      }
      flash(
        mode === 'review'
          ? `Table ${tableLabel} QR switched to Review portal.`
          : `Table ${tableLabel} QR reset to Dine-in Ordering.`,
      )
      await refreshData()
    } catch {
      flash('Network error while updating QR mode.', false)
    } finally {
      setBusyQrLabel(null)
    }
  }

  // Add Zone Modal
  const [showAddZone, setShowAddZone] = useState(false)
  const [zoneNameInput, setZoneNameInput] = useState('')
  const [zoneMatInput, setZoneMatInput] = useState<FloorMaterial>('deck')

  // Add Table Modal
  const [showAddTable, setShowAddTable] = useState(false)
  const [addMode, setAddMode] = useState<'single' | 'batch'>('single')
  const [newLabel, setNewLabel] = useState('')
  const [newPrefix, setNewPrefix] = useState('T')
  const [newStart, setNewStart] = useState(1)
  const [newEnd, setNewEnd] = useState(6)
  const [newSeats, setNewSeats] = useState(4)
  const [newShape, setNewShape] = useState<SpatialTable['shape']>('square')
  const [addingTable, setAddingTable] = useState(false)
  const [addError, setAddError] = useState<string | null>(null)

  // Refresh IST sky automatically every minute
  useEffect(() => {
    setSkyNow(resolveIstSky(timeMode))
    if (timeMode !== 'auto') return
    const timer = setInterval(() => setSkyNow(resolveIstSky('auto')), 60_000)
    return () => clearInterval(timer)
  }, [timeMode])

  function flash(text: string, ok = true) {
    setNotice({ ok, text })
    setTimeout(() => setNotice(null), 3500)
  }

  const refreshData = useCallback(async () => {
    try {
      const res = await fetch('/api/orders', { cache: 'no-store', redirect: 'manual' })
      if (res.type === 'opaqueredirect' || res.status === 401 || res.status === 403 || !res.ok) return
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

  const liveState = useOrdersRealtime({
    signalEndpoint: '/api/orders/live-signal',
    initialVersion,
    onVersionBump: () => {
      void refreshData()
    },
    onFallbackTick: () => {
      void refreshData()
    },
  })

  const sessionByLabel = useMemo(
    () => new Map(sessions.map((s) => [s.tableLabel.toLowerCase(), s])),
    [sessions],
  )

  const getTableState = useCallback(
    (table: CanvasTable): CanvasTableState => {
      const key = table.label.toLowerCase()
      const sess = sessionByLabel.get(key)
      const tblOrders = orders.filter((o) => o.tableLabel.toLowerCase() === key && o.status !== 'cancelled')
      if (sess?.status === 'bill_requested') return 'bill'
      if (tblOrders.some((o) => o.status === 'ready')) return 'ready'
      if (tblOrders.some((o) => o.status === 'pending_verification')) return 'verify'
      if (sess) return 'occupied'
      return 'available'
    },
    [orders, sessionByLabel],
  )

  const activeZone = zones.find((z) => z.name === activeZoneName) ?? zones[0]!
  const zoneTables = useMemo(
    () => tables.filter((t) => t.zone.toLowerCase() === activeZone.name.toLowerCase()),
    [tables, activeZone.name],
  )
  const zoneProps = useMemo(
    () => props.filter((p) => p.zone.toLowerCase() === activeZone.name.toLowerCase()),
    [props, activeZone.name],
  )

  const selectedTable =
    selectedEntity?.type === 'table' ? tables.find((t) => t.id === selectedEntity.id) ?? null : null
  const selectedProp =
    selectedEntity?.type === 'prop' ? props.find((p) => p.id === selectedEntity.id) ?? null : null
  const selectedSession = selectedTable ? sessionByLabel.get(selectedTable.label.toLowerCase()) ?? null : null
  const selectedOrders = selectedTable
    ? orders.filter((o) => o.tableLabel.toLowerCase() === selectedTable.label.toLowerCase() && o.status !== 'cancelled')
    : []
  const selectedState: CanvasTableState = selectedTable ? getTableState(selectedTable) : 'available'

  // Side drawer shows ONLY when in Edit Mode OR when a table/prop is explicitly clicked!
  const showInspector = editMode || Boolean(selectedTable) || Boolean(selectedProp)

  const occupiedTables = tables.filter((t) => sessionByLabel.has(t.label.toLowerCase())).length
  const totalSeats = tables.reduce((s, t) => s + t.seats, 0)
  const occupiedSeats = tables
    .filter((t) => sessionByLabel.has(t.label.toLowerCase()))
    .reduce((s, t) => s + t.seats, 0)
  const occupancyPct = tables.length > 0 ? Math.round((occupiedTables / tables.length) * 100) : 0
  const floorRevenue = sessions.reduce((s, x) => s + x.totalInr, 0)
  const ringCirc = 2 * Math.PI * 16

  const stateLabel: Record<CanvasTableState, { text: string; color: string; bg: string }> = {
    available: { text: 'Available', color: '#1f6a32', bg: '#edf7ef' },
    occupied: { text: 'Seated', color: brand.primary, bg: `${brand.primary}15` },
    verify: { text: 'Needs confirm', color: '#9a5c1f', bg: '#fbf7f2' },
    ready: { text: 'Food ready', color: '#167c41', bg: '#e8f7ee' },
    bill: { text: 'Bill requested', color: '#b42334', bg: '#fbf0f1' },
  }

  function createZone(e: React.FormEvent) {
    e.preventDefault()
    const clean = zoneNameInput.trim()
    if (!clean) return
    if (zones.some((z) => z.name.toLowerCase() === clean.toLowerCase())) {
      flash(`Zone "${clean}" already exists.`, false)
      return
    }
    const newZone: FloorZone = {
      id: `z-${Date.now().toString(36)}`,
      name: clean,
      floorMaterial: zoneMatInput,
      x: 500,
      y: 500,
      width: 920,
      height: 820,
    }
    setZones((prev) => [...prev, newZone])
    setActiveZoneName(clean)
    setSelectedEntity(null)
    setZoneNameInput('')
    setShowAddZone(false)
    setEditMode(true)
    flash(`Created "${clean}" zone. Add tables or decor and click Save 3D Plan.`)
  }

  async function deleteZone(target: FloorZone) {
    const count = tables.filter((t) => t.zone.toLowerCase() === target.name.toLowerCase()).length
    if (count > 0) {
      flash(`Remove or move all ${count} table${count === 1 ? '' : 's'} in "${target.name}" before deleting it.`, false)
      return
    }
    if (zones.length <= 1) {
      flash('You need at least one zone on your floor plan.', false)
      return
    }
    if (!window.confirm(`Delete zone "${target.name}" and its 3D decor?`)) return

    const nextZones = zones.filter((z) => z.id !== target.id)
    const nextProps = props.filter((p) => p.zone.toLowerCase() !== target.name.toLowerCase())
    setZones(nextZones)
    setProps(nextProps)
    setActiveZoneName(nextZones[0]!.name)
    setSelectedEntity(null)

    await fetch('/api/tables/scene', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ zones: nextZones, props: nextProps }),
    }).catch(() => undefined)
    flash(`Deleted zone "${target.name}".`)
  }

  function changeActiveZoneMaterial(mat: FloorMaterial) {
    setZones((prev) =>
      prev.map((z) => (z.id === activeZone.id ? { ...z, floorMaterial: mat } : z)),
    )
  }

  async function saveAll() {
    setSaving(true)
    try {
      const reqs: Array<Promise<Response>> = [
        fetch('/api/tables/scene', {
          method: 'PATCH',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ zones, props }),
        }),
      ]
      if (tables.length > 0) {
        reqs.push(
          fetch('/api/tables/layout', {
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
          }),
        )
      }
      const results = await Promise.all(reqs)
      if (results.some((r) => !r.ok)) {
        flash('Could not save everything — please try again.', false)
        return
      }
      // Close edit mode & inspector so floor map immediately returns to FULL TAB width!
      setEditMode(false)
      setPlacingProp(null)
      setSelectedEntity(null)
      flash('3D floor plan saved.')
    } finally {
      setSaving(false)
    }
  }

  async function handleAddTable(e: React.FormEvent) {
    e.preventDefault()
    setAddingTable(true)
    setAddError(null)
    try {
      const payload =
        addMode === 'batch'
          ? { mode: 'batch', prefix: newPrefix, start: newStart, end: newEnd, zone: activeZone.name, seats: newSeats, shape: newShape }
          : { mode: 'single', label: newLabel.trim(), zone: activeZone.name, seats: newSeats, shape: newShape }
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
      const created = json.tables ?? (json.table ? [json.table] : [])
      setTables((prev) => [
        ...prev,
        ...created.map((t, i) => {
          const def = defaultCoords(zoneTables.length + i, zoneTables.length + created.length)
          return { ...t, layoutX: t.layoutX ?? def.x, layoutY: t.layoutY ?? def.y, shape: t.shape || 'square' }
        }),
      ])
      setNewLabel('')
      setShowAddTable(false)
      flash(
        created.length > 1
          ? `Added ${created.length} tables in ${activeZone.name}.`
          : `Added Table ${created[0]?.label ?? ''} in ${activeZone.name}.`,
      )
    } finally {
      setAddingTable(false)
    }
  }

  async function deleteTable(table: SpatialTable) {
    if (!window.confirm(`Delete Table ${table.label} and its QR code?`)) return
    const res = await fetch('/api/tables', {
      method: 'DELETE',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ id: table.id }),
    })
    const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string }
    if (!res.ok || !json.ok) {
      flash(json.error ?? 'Could not delete table.', false)
      return
    }
    setTables((prev) => prev.filter((t) => t.id !== table.id))
    setSelectedEntity(null)
    flash(`Removed Table ${table.label}.`)
  }

  async function markPaid(sessionId: string) {
    setBusyPayId(sessionId)
    try {
      const res = await fetch(`/api/orders/${sessionId}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ closeSessionId: sessionId }),
      })
      if (!res.ok) {
        const d = (await res.json().catch(() => ({}))) as { error?: string }
        flash(d.error ?? 'Serve all orders first before closing the bill.', false)
        return
      }
      await refreshData()
    } finally {
      setBusyPayId(null)
    }
  }

  function handlePlaceProp(kind: FloorPropKind, x: number, y: number) {
    const p: FloorProp = {
      id: `p-${Date.now().toString(36)}-${Math.floor(Math.random() * 999)}`,
      kind,
      zone: activeZone.name,
      x,
      y,
      rotation: 0,
      scale: 1,
    }
    setProps((prev) => [...prev, p])
    setSelectedEntity({ type: 'prop', id: p.id })
    setPlacingProp(null)
  }

  function copyQr(table: SpatialTable) {
    void navigator.clipboard.writeText(`${appUrl}/r/${restaurantSlug}/dine-${table.qrCode}`)
    setCopiedId(table.id)
    setTimeout(() => setCopiedId(null), 1500)
  }

  function applyAutoDecorPreset(preset: 'courtyard' | 'bistro' | 'lounge' | 'clear') {
    const zone = activeZone.name
    const keepOtherZones = props.filter((p) => p.zone.toLowerCase() !== zone.toLowerCase())
    if (preset === 'clear') {
      setProps(keepOtherZones)
      setSelectedEntity(null)
      flash(`Cleared decor in ${zone}.`)
      return
    }
    const uid = (tag: string) => `p-${preset}-${tag}-${Date.now().toString(36)}`
    let nextProps: FloorProp[] = []
    if (preset === 'courtyard') {
      nextProps = [
        { id: uid('arch'), kind: 'arch', zone, x: 500, y: 925, rotation: 0, scale: 1.15 },
        { id: uid('fnt'), kind: 'fountain', zone, x: 185, y: 195, rotation: 0, scale: 1.05 },
        { id: uid('t1'), kind: 'tree', zone, x: 110, y: 115, rotation: 0, scale: 1.15 },
        { id: uid('t2'), kind: 'tree', zone, x: 890, y: 115, rotation: 40, scale: 1.1 },
        { id: uid('t3'), kind: 'tree', zone, x: 95, y: 865, rotation: 110, scale: 1.0 },
        { id: uid('t4'), kind: 'tree', zone, x: 905, y: 865, rotation: 210, scale: 1.0 },
        { id: uid('p1'), kind: 'planter', zone, x: 330, y: 910, rotation: 0, scale: 1.0 },
        { id: uid('p2'), kind: 'planter', zone, x: 670, y: 910, rotation: 0, scale: 1.0 },
        { id: uid('p3'), kind: 'planter', zone, x: 95, y: 500, rotation: 90, scale: 1.0 },
        { id: uid('p4'), kind: 'planter', zone, x: 905, y: 500, rotation: 90, scale: 1.0 },
        { id: uid('sofa'), kind: 'sofa', zone, x: 820, y: 175, rotation: 180, scale: 1.0 },
      ]
      changeActiveZoneMaterial('grass')
    } else if (preset === 'bistro') {
      nextProps = [
        { id: uid('arch'), kind: 'arch', zone, x: 500, y: 925, rotation: 0, scale: 1.1 },
        { id: uid('bar'), kind: 'bar', zone, x: 500, y: 115, rotation: 0, scale: 1.15 },
        { id: uid('p1'), kind: 'planter', zone, x: 140, y: 115, rotation: 0, scale: 1.0 },
        { id: uid('p2'), kind: 'planter', zone, x: 860, y: 115, rotation: 0, scale: 1.0 },
        { id: uid('t1'), kind: 'tree', zone, x: 95, y: 880, rotation: 25, scale: 0.95 },
        { id: uid('t2'), kind: 'tree', zone, x: 905, y: 880, rotation: 140, scale: 0.95 },
        { id: uid('sofa1'), kind: 'sofa', zone, x: 135, y: 515, rotation: 90, scale: 0.95 },
        { id: uid('pil1'), kind: 'pillar', zone, x: 85, y: 270, rotation: 0, scale: 1.0 },
        { id: uid('pil2'), kind: 'pillar', zone, x: 915, y: 270, rotation: 0, scale: 1.0 },
      ]
      changeActiveZoneMaterial('wood')
    } else {
      nextProps = [
        { id: uid('arch'), kind: 'arch', zone, x: 500, y: 925, rotation: 0, scale: 1.15 },
        { id: uid('stage'), kind: 'stage', zone, x: 500, y: 130, rotation: 0, scale: 1.1 },
        { id: uid('bar'), kind: 'bar', zone, x: 870, y: 490, rotation: 270, scale: 1.05 },
        { id: uid('sofa1'), kind: 'sofa', zone, x: 135, y: 440, rotation: 90, scale: 1.0 },
        { id: uid('sofa2'), kind: 'sofa', zone, x: 135, y: 690, rotation: 90, scale: 1.0 },
        { id: uid('t1'), kind: 'tree', zone, x: 105, y: 115, rotation: 15, scale: 1.05 },
        { id: uid('t2'), kind: 'tree', zone, x: 895, y: 115, rotation: 75, scale: 1.05 },
        { id: uid('p1'), kind: 'planter', zone, x: 310, y: 910, rotation: 0, scale: 1.0 },
        { id: uid('p2'), kind: 'planter', zone, x: 690, y: 910, rotation: 0, scale: 1.0 },
      ]
      changeActiveZoneMaterial('slate')
    }
    setProps([...keepOtherZones, ...nextProps])
    flash(`Applied ${preset} layout — click Save 3D Plan to keep it!`)
  }

  const SkyIcon = skyNow === 'night' ? Moon : skyNow === 'sunset' ? Sunset : Sun

  return (
    <div className="relative flex flex-col overflow-hidden rounded-2xl border border-line bg-white shadow-[0_14px_40px_rgba(36,21,20,0.06)]">
      {/* Top Compact Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-paper px-4 py-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-0.5 inline-flex items-center gap-1.5 rounded-full border border-[#cde0cc] bg-[#f3f8f2] px-2.5 py-0.5 text-[11px] font-semibold text-[#1f6a32]">
            <span className={cn('size-1.5 rounded-full bg-[#1f6a32]', liveState === 'live' && 'animate-pulse')} />
            Live
          </span>

          {zones.map((z) => {
            const count = tables.filter((t) => t.zone.toLowerCase() === z.name.toLowerCase()).length
            const active = z.name === activeZone.name
            return (
              <div key={z.id} className="inline-flex items-center">
                <button
                  type="button"
                  onClick={() => {
                    setActiveZoneName(z.name)
                    setSelectedEntity(null)
                  }}
                  className={cn(
                    'h-7.5 border px-3 text-[11.5px] font-semibold transition-colors',
                    canEditLayout && editMode && zones.length > 1 ? 'rounded-l-full border-r-0' : 'rounded-full',
                    active
                      ? 'border-ink bg-ink text-white'
                      : 'border-line bg-white text-muted hover:text-ink',
                  )}
                >
                  {z.name} <span className="ml-0.5 opacity-70">{count}</span>
                </button>
                {canEditLayout && editMode && zones.length > 1 ? (
                  <button
                    type="button"
                    onClick={() => void deleteZone(z)}
                    title={count > 0 ? `Remove ${count} table(s) first to delete ${z.name}` : `Delete ${z.name}`}
                    className={cn(
                      'inline-flex h-7.5 items-center rounded-r-full border px-2 text-[10px] transition-colors',
                      active ? 'border-ink' : 'border-line',
                      count > 0
                        ? 'bg-white text-muted/45 hover:text-red'
                        : 'bg-white text-muted hover:bg-red/[0.06] hover:text-red',
                    )}
                  >
                    <Trash2 className="size-3" />
                  </button>
                ) : null}
              </div>
            )
          })}

          {canEditLayout ? (
            <button
              type="button"
              onClick={() => setShowAddZone(true)}
              className="inline-flex h-7.5 items-center gap-1 rounded-full border border-dashed border-line bg-white px-2.5 text-[11px] font-semibold text-muted hover:border-ink/40 hover:text-ink"
            >
              <Plus className="size-3" /> Zone
            </button>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {/* IST Time-of-Day Sky Switcher */}
          <button
            type="button"
            onClick={() =>
              setTimeMode((m) => (m === 'auto' ? 'day' : m === 'day' ? 'sunset' : m === 'sunset' ? 'night' : 'auto'))
            }
            title="Cycle sky lighting (Auto IST → Day → Sunset → Night)"
            className="inline-flex h-7.5 items-center gap-1.5 rounded-full border border-line bg-white px-2.5 text-[11px] font-semibold text-ink hover:border-ink/40"
          >
            <SkyIcon className="size-3.5" style={{ color: skyNow === 'night' ? '#7ea3f2' : '#d97706' }} />
            <span className="capitalize">{timeMode === 'auto' ? `IST · ${skyNow}` : timeMode}</span>
          </button>

          <button
            type="button"
            onClick={() => setCameraCommand((c) => ({ kind: 'orbit', seq: c.seq + 1 }))}
            className="inline-flex h-7.5 items-center gap-1 rounded-full border border-line bg-white px-2.5 text-[11px] font-semibold text-ink hover:border-ink/40"
          >
            <Compass className="size-3.5" /> 3D
          </button>
          <button
            type="button"
            onClick={() => setCameraCommand((c) => ({ kind: 'top', seq: c.seq + 1 }))}
            className="inline-flex h-7.5 items-center gap-1 rounded-full border border-line bg-white px-2.5 text-[11px] font-semibold text-ink hover:border-ink/40"
          >
            <Layers className="size-3.5" /> Top
          </button>

          {editMode ? (
            <>
              <button
                type="button"
                onClick={() => {
                  setEditMode(false)
                  setPlacingProp(null)
                  setSelectedEntity(null)
                }}
                className="dg-btn dg-btn-outline dg-btn-sm"
              >
                Done
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={saveAll}
                className="dg-btn dg-btn-sm text-white"
                style={{ backgroundColor: brand.primary }}
              >
                <Save className="size-3.5" />
                {saving ? 'Saving…' : 'Save 3D Plan'}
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
                className="inline-flex h-7.5 items-center gap-1 rounded-full px-3 text-[11.5px] font-semibold text-white"
                style={{ backgroundColor: brand.primary }}
              >
                <Plus className="size-3.5" /> Add Table
              </button>
              <button
                type="button"
                onClick={() => setEditMode(true)}
                className="inline-flex h-7.5 items-center gap-1.5 rounded-full border border-line bg-white px-3 text-[11.5px] font-semibold text-ink hover:border-ink/40"
              >
                <Move className="size-3.5" /> Design &amp; Decor
              </button>
            </>
          ) : null}
        </div>
      </div>

      {/* Decor & Floor Surface Bar (ONLY visible in Design & Decor mode — clean wrapping!) */}
      {editMode ? (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-paper/60 px-4 py-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-0.5 inline-flex items-center gap-1 text-[11px] font-semibold text-ink">
              <Trees className="size-3.5 text-red" /> Decor:
            </span>
            {FLOOR_PROP_CATALOG.map((p) => {
              const active = placingProp === p.kind
              return (
                <button
                  key={p.kind}
                  type="button"
                  onClick={() => setPlacingProp(active ? null : p.kind)}
                  className={cn(
                    'h-7 rounded-full border px-2.5 text-[11px] font-medium transition-colors',
                    active ? 'border-red bg-red text-white shadow-xs' : 'border-line bg-white text-ink hover:border-ink/40',
                  )}
                >
                  {p.label}
                </button>
              )
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1">
              <span className="mr-0.5 inline-flex items-center gap-1 text-[11px] font-semibold text-muted">
                <Sparkles className="size-3 text-amber-500" /> Style Room:
              </span>
              {(['courtyard', 'bistro', 'lounge'] as const).map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => applyAutoDecorPreset(preset)}
                  className="h-6.5 rounded-full border border-line bg-white px-2.5 text-[10.5px] font-semibold capitalize text-ink hover:border-red hover:text-red"
                >
                  {preset}
                </button>
              ))}
              {zoneProps.length > 0 ? (
                <button
                  type="button"
                  onClick={() => applyAutoDecorPreset('clear')}
                  className="h-6.5 rounded-full border border-line bg-white px-2 text-[10.5px] font-medium text-muted hover:text-red"
                >
                  Clear
                </button>
              ) : null}
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-semibold text-muted">Floor:</span>
              {FLOOR_MATERIALS.map((m) => (
                <button
                  key={m.key}
                  type="button"
                  title={m.label}
                  onClick={() => changeActiveZoneMaterial(m.key)}
                  className={cn(
                    'size-5.5 rounded-full border-2 transition-transform hover:scale-110',
                    activeZone.floorMaterial === m.key ? 'scale-110 border-ink' : 'border-line',
                  )}
                  style={{ backgroundColor: m.color }}
                />
              ))}
            </div>
          </div>
        </div>
      ) : null}

      {notice ? (
        <div
          className={cn(
            'flex items-center justify-between border-b border-line px-4 py-1.5 text-[12px] font-medium',
            notice.ok ? 'bg-[#edf7ef] text-[#1f6a32]' : 'bg-red/[0.06] text-red',
          )}
        >
          <span>{notice.text}</span>
          <button type="button" onClick={() => setNotice(null)}>
            <X className="size-3.5" />
          </button>
        </div>
      ) : null}

      {/* FULL-TAB 3D WORLD (Inspector overlays ONLY when editing or when a table/decor is clicked!) */}
      <div className="relative w-full">
        <Floor3DCanvas
          tables={zoneTables}
          props={zoneProps}
          sessionsByLabel={sessionByLabel}
          getTableState={getTableState}
          floorMaterial={activeZone.floorMaterial}
          primaryColor={brand.primary}
          skyMode={skyNow}
          selectedEntity={selectedEntity}
          editMode={editMode}
          placingPropKind={placingProp}
          cameraCommand={cameraCommand}
          heightClass="h-[calc(100vh-230px)] min-h-[500px] max-h-[760px]"
          onSelectTable={(id) => setSelectedEntity({ type: 'table', id })}
          onSelectProp={(id) => setSelectedEntity({ type: 'prop', id })}
          onMoveTable={(id, lx, ly) =>
            setTables((prev) => prev.map((t) => (t.id === id ? { ...t, layoutX: lx, layoutY: ly } : t)))
          }
          onMoveProp={(id, x, y) =>
            setProps((prev) => prev.map((p) => (p.id === id ? { ...p, x, y } : p)))
          }
          onPlaceProp={handlePlaceProp}
        />

        {/* Floating Side Drawer (hidden in normal full-tab view!) */}
        {showInspector && (selectedProp || selectedTable) ? (
          <aside className="absolute bottom-3 right-3 top-3 z-20 flex w-[300px] max-w-[calc(100%-24px)] flex-col overflow-hidden rounded-2xl border border-line bg-white/95 p-4 shadow-2xl backdrop-blur-md">
            {selectedProp ? (
              <div className="grid gap-3.5">
                <div className="flex items-start justify-between border-b border-line pb-2.5">
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-muted">3D Decor</p>
                    <h2 className="text-[17px] font-semibold capitalize text-ink">
                      {FLOOR_PROP_CATALOG.find((c) => c.kind === selectedProp.kind)?.label ?? selectedProp.kind}
                    </h2>
                  </div>
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setProps((prev) => prev.filter((p) => p.id !== selectedProp.id))
                        setSelectedEntity(null)
                      }}
                      className="inline-flex size-7 items-center justify-center rounded-md border border-line text-muted hover:text-red"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedEntity(null)}
                      className="inline-flex size-7 items-center justify-center rounded-md border border-line text-muted hover:text-ink"
                    >
                      <X className="size-3.5" />
                    </button>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setProps((prev) =>
                      prev.map((p) => (p.id === selectedProp.id ? { ...p, rotation: (p.rotation + 45) % 360 } : p)),
                    )
                  }
                  className="dg-btn dg-btn-outline dg-btn-sm w-full"
                >
                  <RotateCw className="size-3.5" /> Rotate 45° ({selectedProp.rotation}°)
                </button>
                <label className="grid gap-1.5 text-[12px] font-medium text-ink">
                  <span>Size ({selectedProp.scale.toFixed(1)}×)</span>
                  <input
                    type="range"
                    min={0.6}
                    max={2}
                    step={0.1}
                    value={selectedProp.scale}
                    onChange={(e) =>
                      setProps((prev) =>
                        prev.map((p) => (p.id === selectedProp.id ? { ...p, scale: Number(e.target.value) } : p)),
                      )
                    }
                    className="accent-red"
                  />
                </label>
              </div>
            ) : selectedTable ? (
              <div className="flex flex-1 flex-col gap-3 overflow-hidden">
                <div className="flex items-start justify-between gap-2 border-b border-line pb-2.5">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="font-mono text-[17px] font-bold text-ink">Table {selectedTable.label}</h2>
                      <span
                        className="rounded-full px-2 py-0.5 text-[10px] font-semibold"
                        style={{ backgroundColor: stateLabel[selectedState].bg, color: stateLabel[selectedState].color }}
                      >
                        {stateLabel[selectedState].text}
                      </span>
                    </div>
                    <p className="text-[11px] text-muted">
                      {selectedTable.zone} · {selectedTable.seats} seats · {selectedTable.shape}
                    </p>
                  </div>
                  <div className="flex gap-1">
                    <Link
                      href={`/dashboard/qr?table=${encodeURIComponent(selectedTable.qrCode)}`}
                      className="inline-flex size-7 items-center justify-center rounded-md border border-line text-muted hover:text-ink"
                      title="Design Table QR"
                    >
                      <QrCode className="size-3.5" />
                    </Link>
                    <button
                      type="button"
                      onClick={() => copyQr(selectedTable)}
                      className="inline-flex size-7 items-center justify-center rounded-md border border-line text-muted hover:text-ink"
                    >
                      {copiedId === selectedTable.id ? <Check className="size-3.5 text-[#1f6a32]" /> : <Copy className="size-3.5" />}
                    </button>
                    {canEditLayout ? (
                      <button
                        type="button"
                        onClick={() => deleteTable(selectedTable)}
                        className="inline-flex size-7 items-center justify-center rounded-md border border-line text-muted hover:text-red"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => setSelectedEntity(null)}
                      className="inline-flex size-7 items-center justify-center rounded-md border border-line text-muted hover:text-ink"
                    >
                      <X className="size-3.5" />
                    </button>
                  </div>
                </div>

                {editMode ? (
                  <div className="grid gap-2 rounded-xl border border-line bg-paper p-2.5">
                    <div className="grid grid-cols-4 gap-1">
                      {(['square', 'round', 'rect', 'booth'] as const).map((shape) => (
                        <button
                          key={shape}
                          type="button"
                          onClick={() =>
                            setTables((prev) => prev.map((t) => (t.id === selectedTable.id ? { ...t, shape } : t)))
                          }
                          className={cn(
                            'h-6.5 rounded border text-[10px] font-medium capitalize',
                            selectedTable.shape === shape ? 'border-red bg-red text-white' : 'border-line bg-white text-muted',
                          )}
                        >
                          {shape}
                        </button>
                      ))}
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <select
                        value={selectedTable.zone}
                        onChange={(e) =>
                          setTables((prev) => prev.map((t) => (t.id === selectedTable.id ? { ...t, zone: e.target.value } : t)))
                        }
                        className="dg-input py-1 text-[11.5px]"
                      >
                        {zones.map((z) => (
                          <option key={z.id} value={z.name}>{z.name}</option>
                        ))}
                      </select>
                      <input
                        type="number"
                        min={1}
                        max={24}
                        value={selectedTable.seats}
                        onChange={(e) =>
                          setTables((prev) => prev.map((t) => (t.id === selectedTable.id ? { ...t, seats: Math.max(1, Math.min(24, Number(e.target.value) || 2)) } : t)))
                        }
                        className="dg-input py-1 font-mono text-[11.5px]"
                      />
                    </div>
                  </div>
                ) : null}

                {selectedSession ? (
                  <>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="rounded-lg border border-line bg-paper p-2">
                        <p className="text-[9.5px] uppercase text-muted">Bill</p>
                        <p className="font-mono text-[16px] font-bold text-ink">{formatInr(selectedSession.totalInr)}</p>
                      </div>
                      <div className="rounded-lg border border-line bg-paper p-2">
                        <p className="text-[9.5px] uppercase text-muted">Seated</p>
                        <p className="font-mono text-[16px] font-bold text-red">{formatDwell(selectedSession.openedAt)}</p>
                      </div>
                    </div>
                    <div className="no-scrollbar flex-1 space-y-2 overflow-y-auto">
                      {selectedOrders.map((ord) => (
                        <div key={ord.id} className="rounded-lg border border-line bg-paper p-2.5 text-[11px]">
                          <div className="flex justify-between font-mono font-semibold text-ink">
                            <span>{ord.orderNumber}</span>
                            <span>{formatInr(ord.totalInr)}</span>
                          </div>
                          <div className="mt-1.5 flex gap-1">
                            {ORDER_PIPELINE.map((st, sIdx) => (
                              <span
                                key={st.key}
                                className={cn('h-1 flex-1 rounded-full', sIdx <= pipelineIdx(ord.status) ? 'bg-red' : 'bg-line')}
                              />
                            ))}
                          </div>
                          <ul className="mt-1.5 space-y-0.5 text-ink">
                            {ord.items.map((it) => (
                              <li key={it.id} className="flex items-center gap-1">
                                {it.prepared ? <CheckCircle2 className="size-3 text-[#1f6a32]" /> : <Circle className="size-3 text-muted/40" />}
                                <span><strong>{it.quantity}×</strong> {it.nameSnapshot}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      ))}
                    </div>
                    <div className="grid gap-1.5 border-t border-line pt-2.5">
                      <div className="grid grid-cols-2 gap-1.5">
                        <Link href={`/dashboard/tables/${selectedSession.id}/bill`} className="dg-btn dg-btn-outline dg-btn-sm">
                          <ReceiptText className="size-3.5" /> Bill
                        </Link>
                        {selectedOrders[0] ? (
                          <Link href={`/dashboard/orders/${selectedOrders[0].id}/print`} target="_blank" className="dg-btn dg-btn-outline dg-btn-sm">
                            <Printer className="size-3.5" /> Print
                          </Link>
                        ) : null}
                      </div>
                      {selectedSession.canMarkPaid ? (
                        <button type="button" disabled={busyPayId === selectedSession.id} onClick={() => markPaid(selectedSession.id)} className="dg-btn dg-btn-sm w-full bg-[#1f6a32] text-white">
                          Mark Paid ({formatInr(selectedSession.totalInr)})
                        </button>
                      ) : null}
                    </div>
                  </>
                ) : (
                  <div className="flex flex-1 flex-col items-center justify-center gap-2 text-center">
                    <div className="flex size-10 items-center justify-center rounded-xl" style={{ backgroundColor: `${brand.primary}12`, color: brand.primary }}>
                      <Users className="size-5" />
                    </div>
                    <p className="text-[12.5px] font-semibold text-ink">Ready for guests</p>
                    <div className="w-full rounded-xl border border-line bg-paper p-2.5 text-center">
                      <p className="text-[10.5px] font-semibold uppercase tracking-[0.06em] text-muted">
                        Table QR Mode
                      </p>
                      <p
                        className={cn(
                          'mt-0.5 text-[12px] font-semibold',
                          selectedTable.qrMode === 'review' ? 'text-[#1f4d80]' : 'text-[#1f6a32]',
                        )}
                      >
                        {selectedTable.qrMode === 'review'
                          ? selectedTable.qrSource === 'post_payment_window' && selectedTable.qrReviewSecondsLeft
                            ? `Review portal (${Math.ceil(selectedTable.qrReviewSecondsLeft / 60)}m left)`
                            : 'Review portal (manual)'
                          : 'Dine-in ordering'}
                      </p>
                      <div className="mt-2 grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          disabled={busyQrLabel === selectedTable.label || selectedTable.qrMode === 'review'}
                          onClick={() => void switchTableQrMode(selectedTable.label, 'review')}
                          className="h-7 rounded-md border border-line bg-white px-2 text-[10.5px] font-semibold text-ink hover:border-ink/40 disabled:opacity-45"
                        >
                          Review QR
                        </button>
                        <button
                          type="button"
                          disabled={busyQrLabel === selectedTable.label || selectedTable.qrMode !== 'review'}
                          onClick={() => void switchTableQrMode(selectedTable.label, 'ordering')}
                          className="h-7 rounded-md border border-ink bg-ink px-2 text-[10.5px] font-semibold text-white disabled:opacity-45"
                        >
                          Reset QR
                        </button>
                      </div>
                    </div>
                    <div className="flex gap-1.5">
                      <a href={`${appUrl}/r/${restaurantSlug}/dine-${selectedTable.qrCode}`} target="_blank" rel="noopener noreferrer" className="dg-btn dg-btn-outline dg-btn-sm">
                        Menu <ExternalLink className="size-3" />
                      </a>
                      <Link href="/dashboard/waiter" className="dg-btn dg-btn-sm text-white" style={{ backgroundColor: brand.primary }}>
                        Order
                      </Link>
                    </div>
                  </div>
                )}
              </div>
            ) : null}
          </aside>
        ) : null}
      </div>

      {/* Bottom Compact Summary Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-paper px-4 py-2">
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-2">
            <svg width="32" height="32" viewBox="0 0 40 40" className="-rotate-90">
              <circle cx="20" cy="20" r="16" fill="none" stroke="var(--line)" strokeWidth="3.5" />
              <circle cx="20" cy="20" r="16" fill="none" stroke="var(--red)" strokeWidth="3.5" strokeLinecap="round" strokeDasharray={ringCirc} strokeDashoffset={ringCirc * (1 - occupancyPct / 100)} />
            </svg>
            <div>
              <p className="font-mono text-[12.5px] font-bold leading-none tabular-nums text-ink">{occupancyPct}%</p>
              <p className="text-[10px] text-muted">{occupiedTables}/{tables.length} tables</p>
            </div>
          </div>
          <div>
            <p className="text-[9.5px] uppercase text-muted">Open Bills</p>
            <p className="font-mono text-[12.5px] font-bold tabular-nums text-ink">{formatInr(floorRevenue)}</p>
          </div>
          <div>
            <p className="text-[9.5px] uppercase text-muted">Seated</p>
            <p className="font-mono text-[12.5px] font-bold tabular-nums text-ink">{occupiedSeats}/{totalSeats}</p>
          </div>
          <div>
            <p className="text-[9.5px] uppercase text-muted">Staff On Duty</p>
            <p className="font-mono text-[12.5px] font-bold tabular-nums text-[#1f6a32]">{staffCountOnline}</p>
          </div>
        </div>
        <p className="text-[11px] font-medium text-muted">
          <strong className="text-ink">{activeZone.name}</strong> · {zoneTables.length} tables · {zoneProps.length} decor
        </p>
      </div>

      {/* Add Zone Modal */}
      {showAddZone ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1e100f]/45 p-4 backdrop-blur-[2px]">
          <form onSubmit={createZone} className="w-full max-w-sm rounded-2xl border border-line bg-white p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-line pb-3">
              <h2 className="text-[15.5px] font-semibold text-ink">Create New Zone</h2>
              <button type="button" onClick={() => setShowAddZone(false)}><X className="size-4 text-muted" /></button>
            </div>
            <div className="mt-4 grid gap-3">
              <label className="grid gap-1">
                <span className="text-[12px] font-medium">Zone Name *</span>
                <input required autoFocus className="dg-input" value={zoneNameInput} onChange={(e) => setZoneNameInput(e.target.value)} placeholder="Terrace, Balcony, Garden, VIP" />
              </label>
              <div className="grid gap-1.5">
                <span className="text-[12px] font-medium">Floor Surface</span>
                <div className="grid grid-cols-3 gap-1.5">
                  {FLOOR_MATERIALS.map((m) => (
                    <button
                      key={m.key}
                      type="button"
                      onClick={() => setZoneMatInput(m.key)}
                      className={cn(
                        'flex items-center gap-1.5 rounded-lg border px-2 py-1.5 text-[11px] font-medium',
                        zoneMatInput === m.key ? 'border-ink bg-paper font-semibold text-ink' : 'border-line bg-white text-muted',
                      )}
                    >
                      <span className="size-3.5 rounded-full border border-black/10" style={{ backgroundColor: m.color }} />
                      {m.label.split(' ')[0]}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => setShowAddZone(false)} className="dg-btn dg-btn-outline dg-btn-sm">Cancel</button>
              <button type="submit" className="dg-btn dg-btn-sm text-white" style={{ backgroundColor: brand.primary }}>Create Zone</button>
            </div>
          </form>
        </div>
      ) : null}

      {/* Add Table Modal */}
      {showAddTable ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1e100f]/45 p-4 backdrop-blur-[2px]">
          <form onSubmit={handleAddTable} className="w-full max-w-md rounded-2xl border border-line bg-white p-5 shadow-2xl">
            <div className="flex items-start justify-between border-b border-line pb-3">
              <div>
                <h2 className="text-[15.5px] font-semibold text-ink">Add Tables to {activeZone.name}</h2>
                <p className="text-[11.5px] text-muted">Each table automatically gets a unique QR code.</p>
              </div>
              <button type="button" onClick={() => setShowAddTable(false)}><X className="size-4 text-muted" /></button>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-1 rounded-lg border border-line bg-paper p-0.5">
              {(['single', 'batch'] as const).map((m) => (
                <button key={m} type="button" onClick={() => setAddMode(m)} className={cn('h-8 rounded-md text-[12px] font-medium', addMode === m ? 'bg-white text-ink shadow-xs' : 'text-muted')}>
                  {m === 'single' ? 'Single Table' : 'Quick Range'}
                </button>
              ))}
            </div>
            <div className="mt-4 grid gap-3">
              {addMode === 'single' ? (
                <label className="grid gap-1">
                  <span className="text-[12px] font-medium">Table Label *</span>
                  <input required autoFocus value={newLabel} onChange={(e) => setNewLabel(e.target.value)} placeholder="e.g. T1, B2" className="dg-input font-mono" />
                </label>
              ) : (
                <div className="grid grid-cols-3 gap-2">
                  <input value={newPrefix} onChange={(e) => setNewPrefix(e.target.value)} className="dg-input font-mono" placeholder="T" />
                  <input type="number" min={1} max={500} value={newStart} onChange={(e) => setNewStart(Number(e.target.value) || 1)} className="dg-input font-mono" />
                  <input type="number" min={1} max={500} value={newEnd} onChange={(e) => setNewEnd(Number(e.target.value) || 1)} className="dg-input font-mono" />
                </div>
              )}
              <div className="grid grid-cols-2 gap-2">
                <label className="grid gap-1">
                  <span className="text-[12px] font-medium">Seats</span>
                  <input type="number" min={1} max={24} value={newSeats} onChange={(e) => setNewSeats(Math.max(1, Math.min(24, Number(e.target.value) || 4)))} className="dg-input font-mono" />
                </label>
                <div className="grid gap-1">
                  <span className="text-[12px] font-medium">Shape</span>
                  <select value={newShape} onChange={(e) => setNewShape(e.target.value as SpatialTable['shape'])} className="dg-input text-[12.5px]">
                    <option value="square">Square</option>
                    <option value="round">Round</option>
                    <option value="rect">Rectangle</option>
                    <option value="booth">Booth</option>
                  </select>
                </div>
              </div>
              {addError ? <p className="text-[12px] font-medium text-red">{addError}</p> : null}
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => setShowAddTable(false)} className="dg-btn dg-btn-outline dg-btn-sm">Cancel</button>
              <button type="submit" disabled={addingTable} className="dg-btn dg-btn-sm text-white" style={{ backgroundColor: brand.primary }}>
                {addingTable ? 'Creating…' : 'Create'}
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  )
}
