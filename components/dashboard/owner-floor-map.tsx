'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import {
  Activity,
  Check,
  CheckCircle2,
  ChefHat,
  Circle,
  Coffee,
  Compass,
  Copy,
  ExternalLink,
  Info,
  KeyRound,
  Layers,
  Loader2,
  Maximize2,
  Minimize2,
  Moon,
  Move,
  Play,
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
  UtensilsCrossed,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react'
import {
  resolveIstSky,
  type CanvasServiceRequest,
  type CanvasTable,
  type CanvasTableState,
  type TimeOfDayMode,
} from '@/components/dashboard/floor-3d-canvas'
import {
  FloorActivityDrawer,
  FloorCancelOrderModal,
  FloorInfoModal,
  FloorKitchenDrawer,
  FloorOrderModal,
  PAYMENT_METHOD_OPTIONS,
  playFloorBell,
  type FloorMenuItem,
} from '@/components/dashboard/floor-command-drawers'
import { Modal } from '@/components/ui/modal'
import { SelectMenu } from '@/components/ui/select-menu'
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
import type { ActiveShiftView } from '@/lib/services/shifts'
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
  initialRequests = [],
  menuItems = [],
  tablePin,
  initialShift = null,
  userRole = 'owner',
  soundDefault = true,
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
  initialRequests?: CanvasServiceRequest[]
  menuItems?: FloorMenuItem[]
  tablePin?: { pin: string; minutesRemaining: number }
  initialShift?: ActiveShiftView | null
  userRole?: string
  soundDefault?: boolean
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

  const rootRef = useRef<HTMLDivElement | null>(null)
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
  const [serviceRequests, setServiceRequests] = useState<CanvasServiceRequest[]>(initialRequests)
  const [stockItems, setStockItems] = useState<FloorMenuItem[]>(menuItems)
  const [shift, setShift] = useState<ActiveShiftView | null>(initialShift)
  const [shiftBusy, setShiftBusy] = useState(false)

  // Command center & fullscreen states
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [kitchenOpen, setKitchenOpen] = useState(false)
  const [activityOpen, setActivityOpen] = useState(false)
  const [soundOn, setSoundOn] = useState(soundDefault)

  const [editMode, setEditMode] = useState(false)
  const [placingProp, setPlacingProp] = useState<FloorPropKind | null>(null)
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
  const [busyId, setBusyId] = useState<string | null>(null)
  const [busyPayId, setBusyPayId] = useState<string | null>(null)
  const [payMethod, setPayMethod] = useState<'upi' | 'cash' | 'card' | 'other'>('upi')
  const [busyQrLabel, setBusyQrLabel] = useState<string | null>(null)

  // Modals
  const [showInfoModal, setShowInfoModal] = useState(false)
  const [orderModalTable, setOrderModalTable] = useState<string | null>(null)
  const [cancelOrderTarget, setCancelOrderTarget] = useState<OrderWithItems | null>(null)
  const [showAddZone, setShowAddZone] = useState(false)
  const [zoneNameInput, setZoneNameInput] = useState('')
  const [zoneMatInput, setZoneMatInput] = useState<FloorMaterial>('deck')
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

  const canVoidPostPrep = userRole === 'owner' || userRole === 'manager'
  const anyModalOpen =
    showInfoModal || showAddZone || showAddTable || orderModalTable !== null || cancelOrderTarget !== null

  // Sync native browser fullscreen (pressing Esc exits automatically & keeps document.body portals visible!)
  useEffect(() => {
    const onFsChange = () => {
      if (!document.fullscreenElement && isFullscreen) {
        setIsFullscreen(false)
        setKitchenOpen(false)
        setActivityOpen(false)
      }
    }
    document.addEventListener('fullscreenchange', onFsChange)
    return () => document.removeEventListener('fullscreenchange', onFsChange)
  }, [isFullscreen])

  // Escape closes open drawers first; exits fallback fullscreen when nothing else is open
  useEffect(() => {
    if (!isFullscreen || anyModalOpen) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (selectedEntity || activityOpen || kitchenOpen) {
        setSelectedEntity(null)
        setActivityOpen(false)
        setKitchenOpen(false)
        return
      }
      if (!document.fullscreenElement) {
        setIsFullscreen(false)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', onKey)
    }
  }, [isFullscreen, anyModalOpen, selectedEntity, activityOpen, kitchenOpen])

  function toggleFullscreen() {
    if (!isFullscreen) {
      setIsFullscreen(true)
      setEditMode(false)
      setPlacingProp(null)
      setKitchenOpen(false)
      setActivityOpen(false)
      setSelectedEntity(null)
      if (document.documentElement?.requestFullscreen) {
        document.documentElement.requestFullscreen().catch(() => {
          /* CSS fixed inset-0 fallback still fills viewport cleanly */
        })
      }
    } else {
      if (document.fullscreenElement) {
        document.exitFullscreen().catch(() => {})
      }
      setIsFullscreen(false)
      setKitchenOpen(false)
      setActivityOpen(false)
    }
  }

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

  const refreshData = useCallback(
    async (chime = false) => {
      try {
        const res = await fetch('/api/orders', { cache: 'no-store', redirect: 'manual' })
        if (res.type === 'opaqueredirect' || res.status === 401 || res.status === 403 || !res.ok) return
        const data = (await res.json()) as {
          version: number
          orders: OrderWithItems[]
          activeSessions?: ActiveTableSessionView[]
          serviceRequests?: CanvasServiceRequest[]
          tables?: SpatialTable[]
        }
        versionRef.current = data.version
        setOrders(data.orders)
        if (data.activeSessions) setSessions(data.activeSessions)
        if (data.serviceRequests) setServiceRequests(data.serviceRequests)
        if (data.tables && !editMode) {
          setTables(
            data.tables.map((t, i) => {
              const def = defaultCoords(i, data.tables!.length)
              return { ...t, layoutX: t.layoutX ?? def.x, layoutY: t.layoutY ?? def.y, shape: t.shape || 'square' }
            }),
          )
        }
        if (chime && soundOn && shift?.status !== 'on_break') {
          playFloorBell()
        }
      } catch {
        /* ignore transient */
      }
    },
    [editMode, soundOn, shift?.status],
  )

  const liveState = useOrdersRealtime({
    signalEndpoint: '/api/orders/live-signal',
    initialVersion,
    onVersionBump: () => {
      void refreshData(true)
    },
    onFallbackTick: () => {
      void refreshData(false)
    },
  })

  // Gentle repeating bell inside Fullscreen Command Mode when urgent orders/pings wait
  useEffect(() => {
    if (!isFullscreen || !soundOn || shift?.status === 'on_break') return
    const hasUrgent =
      orders.some((o) => o.status === 'pending_verification' || o.status === 'ready') ||
      serviceRequests.length > 0
    if (!hasUrgent) return
    const loop = setInterval(() => {
      playFloorBell()
    }, 6500)
    return () => clearInterval(loop)
  }, [isFullscreen, soundOn, shift?.status, orders, serviceRequests])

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

  const showInspector = editMode || Boolean(selectedTable) || Boolean(selectedProp)

  // Live counters for HUD pills
  const queuedCount = orders.filter((o) => o.status === 'sent_to_kitchen' || o.status === 'approved').length
  const preparingCount = orders.filter((o) => o.status === 'preparing').length
  const readyCount = orders.filter((o) => o.status === 'ready').length
  const verifyCount = orders.filter((o) => o.status === 'pending_verification').length
  const kitchenActiveCount = queuedCount + preparingCount + readyCount
  const urgentFeedCount = serviceRequests.length + verifyCount + readyCount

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

  async function updateOrderPatch(orderId: string, body: Record<string, unknown>) {
    setBusyId(orderId)
    try {
      const res = await fetch(`/api/orders/${orderId}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      })
      if (!res.ok) {
        const d = (await res.json().catch(() => ({}))) as { error?: string }
        flash(d.error ?? 'Could not update order.', false)
        return
      }
      await refreshData(false)
    } catch {
      flash('Network error while updating order.', false)
    } finally {
      setBusyId(null)
    }
  }

  async function confirmCancelOrder(orderId: string, reason: string, markAsWaste: boolean) {
    setBusyId(orderId)
    try {
      const res = await fetch(`/api/orders/${orderId}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ status: 'cancelled', reason, markAsWaste }),
      })
      if (!res.ok) {
        const d = (await res.json().catch(() => ({}))) as { error?: string }
        return { ok: false, error: d.error ?? 'Could not cancel order.' }
      }
      await refreshData(false)
      flash('Order cancelled.')
      return { ok: true }
    } catch {
      return { ok: false, error: 'Network error.' }
    } finally {
      setBusyId(null)
    }
  }

  async function resolveServiceRequest(requestId: string) {
    setBusyId(requestId)
    try {
      const res = await fetch(`/api/orders/${requestId}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ resolveRequestId: requestId }),
      })
      if (!res.ok) {
        flash('Could not clear ping.', false)
        return
      }
      await refreshData(false)
    } finally {
      setBusyId(null)
    }
  }

  async function toggleStock(itemId: string, nextVal: boolean) {
    const res = await fetch(`/api/orders/${itemId}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ toggleMenuItemId: itemId, isAvailable: nextVal }),
    })
    if (res.ok) {
      const data = (await res.json().catch(() => ({}))) as {
        item?: { isAvailable: boolean; dailyStock: number | null; stockRemaining: number | null }
      }
      setStockItems((cur) =>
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
    }
  }

  async function adjustStock(itemId: string, nextQty: number) {
    const clamped = Math.max(0, Math.min(999, Math.round(nextQty)))
    const res = await fetch(`/api/orders/${itemId}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ toggleMenuItemId: itemId, stockRemaining: clamped }),
    })
    if (res.ok) {
      const data = (await res.json().catch(() => ({}))) as {
        item?: { isAvailable: boolean; dailyStock: number | null; stockRemaining: number | null }
      }
      setStockItems((cur) =>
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
    }
  }

  async function handleShiftAction(action: 'clock_in' | 'start_break' | 'end_break') {
    setShiftBusy(true)
    try {
      const res = await fetch('/api/shifts', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action }),
      })
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; shift?: ActiveShiftView | null; error?: string }
      if (!res.ok || !data.ok) {
        flash(data.error ?? 'Could not update shift.', false)
        return
      }
      setShift(data.shift ?? null)
    } finally {
      setShiftBusy(false)
    }
  }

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
      await refreshData(false)
    } catch {
      flash('Network error while updating QR mode.', false)
    } finally {
      setBusyQrLabel(null)
    }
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
    setZones((prev) => prev.map((z) => (z.id === activeZone.id ? { ...z, floorMaterial: mat } : z)))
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
        body: JSON.stringify({ closeSessionId: sessionId, paymentMethod: payMethod }),
      })
      if (!res.ok) {
        const d = (await res.json().catch(() => ({}))) as { error?: string }
        flash(d.error ?? 'Serve all orders first before closing the bill.', false)
        return
      }
      flash('Bill marked paid — table QR switched to 5-min Review mode.')
      await refreshData(false)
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

  function selectTableByLabel(label: string) {
    const found = tables.find((t) => t.label.toLowerCase() === label.toLowerCase())
    if (!found) return
    if (found.zone.toLowerCase() !== activeZone.name.toLowerCase()) {
      setActiveZoneName(found.zone)
    }
    setActivityOpen(false)
    setSelectedEntity({ type: 'table', id: found.id })
  }

  const SkyIcon = skyNow === 'night' ? Moon : skyNow === 'sunset' ? Sunset : Sun

  return (
    <div
      ref={rootRef}
      className={cn(
        'relative flex flex-col overflow-hidden bg-white',
        isFullscreen
          ? 'fixed inset-0 z-[60] h-dvh w-screen rounded-none border-0'
          : 'rounded-2xl border border-line shadow-[0_14px_40px_rgba(36,21,20,0.06)]',
      )}
    >
      {/* Top Command Toolbar (hidden in pure Fullscreen — only floating Exit button shows!) */}
      {!isFullscreen ? (
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-paper px-3.5 py-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#cde0cc] bg-[#f3f8f2] px-2.5 py-0.5 text-[11px] font-semibold text-[#1f6a32]">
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
                    'h-7.5 border px-2.5 text-[11.5px] font-semibold transition-colors',
                    canEditLayout && editMode && zones.length > 1 ? 'rounded-l-full border-r-0' : 'rounded-full',
                    active ? 'border-ink bg-ink text-paper' : 'border-line bg-white text-muted hover:text-ink',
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

          {canEditLayout && !isFullscreen ? (
            <button
              type="button"
              onClick={() => setShowAddZone(true)}
              className="inline-flex h-7.5 items-center gap-1 rounded-full border border-dashed border-line bg-white px-2.5 text-[11px] font-semibold text-muted hover:border-ink/40 hover:text-ink"
            >
              <Plus className="size-3" /> Zone
            </button>
          ) : null}

          {tablePin && isFullscreen ? (
            <span
              title={`Current 4-digit table PIN (refreshes in ${tablePin.minutesRemaining}m)`}
              className="inline-flex h-7.5 items-center gap-1.5 rounded-full border border-line bg-white px-2.5 text-[11px] font-semibold text-ink"
            >
              <KeyRound className="size-3 text-red" />
              PIN <strong className="font-mono tracking-[0.14em]">{tablePin.pin}</strong>
            </span>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {/* Kitchen Pass HUD Toggle */}
          <button
            type="button"
            onClick={() => setKitchenOpen((o) => !o)}
            className={cn(
              'inline-flex h-7.5 items-center gap-1.5 rounded-full border px-2.5 text-[11px] font-semibold transition-colors',
              kitchenOpen
                ? 'border-ink bg-ink text-paper'
                : readyCount > 0
                  ? 'border-[#16a34a] bg-[#edf7ef] text-[#1f6a32]'
                  : 'border-line bg-white text-ink hover:border-ink/40',
            )}
          >
            <ChefHat className="size-3.5" />
            <span>Kitchen</span>
            {kitchenActiveCount > 0 ? (
              <span
                className={cn(
                  'rounded-full px-1.5 font-mono text-[10px]',
                  kitchenOpen
                    ? 'bg-white/20 text-white'
                    : readyCount > 0
                      ? 'bg-[#16a34a] text-white'
                      : 'bg-red/[0.12] text-red',
                )}
              >
                {kitchenActiveCount}
              </span>
            ) : null}
          </button>

          {/* Live Activity & Pings Toggle */}
          <button
            type="button"
            onClick={() => {
              setActivityOpen((o) => !o)
              if (!activityOpen) setSelectedEntity(null)
            }}
            className={cn(
              'inline-flex h-7.5 items-center gap-1.5 rounded-full border px-2.5 text-[11px] font-semibold transition-colors',
              activityOpen
                ? 'border-ink bg-ink text-paper'
                : urgentFeedCount > 0
                  ? 'border-[#e6d6c3] bg-[#fbf7f2] text-[#9a5c1f]'
                  : 'border-line bg-white text-ink hover:border-ink/40',
            )}
          >
            <Activity className="size-3.5" />
            <span>Activity</span>
            {urgentFeedCount > 0 ? (
              <span className="animate-pulse rounded-full bg-red px-1.5 font-mono text-[10px] text-white">
                {urgentFeedCount}
              </span>
            ) : null}
          </button>

          {/* Fullscreen Bell & Shift Controls */}
          {isFullscreen ? (
            <>
              <button
                type="button"
                onClick={() => setSoundOn((s) => !s)}
                title={soundOn ? 'Mute floor alert bell' : 'Enable floor alert bell'}
                className="inline-flex h-7.5 items-center gap-1 rounded-full border border-line bg-white px-2.5 text-[11px] font-semibold text-ink hover:border-ink/40"
              >
                {soundOn ? <Volume2 className="size-3.5 text-[#1f6a32]" /> : <VolumeX className="size-3.5 text-muted" />}
              </button>

              {shift?.status === 'active' ? (
                <button
                  type="button"
                  disabled={shiftBusy}
                  onClick={() => void handleShiftAction('start_break')}
                  className="inline-flex h-7.5 items-center gap-1 rounded-full border border-[#cde0cc] bg-[#f3f8f2] px-2.5 text-[11px] font-semibold text-[#1f6a32]"
                >
                  <Coffee className="size-3" /> Break
                </button>
              ) : shift?.status === 'on_break' ? (
                <button
                  type="button"
                  disabled={shiftBusy}
                  onClick={() => void handleShiftAction('end_break')}
                  className="inline-flex h-7.5 items-center gap-1 rounded-full border border-[#e6d6c3] bg-[#fbf7f2] px-2.5 text-[11px] font-semibold text-[#9a5c1f]"
                >
                  <Play className="size-3" /> Resume
                </button>
              ) : (
                <button
                  type="button"
                  disabled={shiftBusy}
                  onClick={() => void handleShiftAction('clock_in')}
                  className="inline-flex h-7.5 items-center gap-1 rounded-full border border-line bg-white px-2.5 text-[11px] font-semibold text-ink"
                >
                  <Play className="size-3 text-[#1f6a32]" /> Clock in
                </button>
              )}
            </>
          ) : null}

          {/* Quick New Order Button */}
          {menuItems.length > 0 ? (
            <button
              type="button"
              onClick={() => setOrderModalTable(selectedTable?.label ?? tables[0]?.label ?? '')}
              className="inline-flex h-7.5 items-center gap-1 rounded-full px-3 text-[11.5px] font-semibold text-white"
              style={{ backgroundColor: brand.primary }}
            >
              <UtensilsCrossed className="size-3" /> Order
            </button>
          ) : null}

          {/* IST Time-of-Day Sky Switcher */}
          <button
            type="button"
            onClick={() =>
              setTimeMode((m) => (m === 'auto' ? 'day' : m === 'day' ? 'sunset' : m === 'sunset' ? 'night' : 'auto'))
            }
            title="Cycle sky lighting (Auto IST → Day → Sunset → Night)"
            className="inline-flex h-7.5 items-center gap-1 rounded-full border border-line bg-white px-2.5 text-[11px] font-semibold text-ink hover:border-ink/40"
          >
            <SkyIcon className="size-3.5" style={{ color: skyNow === 'night' ? '#7ea3f2' : '#d97706' }} />
            <span className="hidden capitalize sm:inline">{timeMode === 'auto' ? skyNow : timeMode}</span>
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
                {saving ? 'Saving…' : 'Save'}
              </button>
            </>
          ) : canEditLayout && !isFullscreen ? (
            <>
              <button
                type="button"
                onClick={() => {
                  setAddError(null)
                  setShowAddTable(true)
                }}
                className="inline-flex h-7.5 items-center gap-1 rounded-full border border-line bg-white px-2.5 text-[11px] font-semibold text-ink hover:border-ink/40"
              >
                <Plus className="size-3.5" /> Table
              </button>
              <button
                type="button"
                onClick={() => setEditMode(true)}
                className="inline-flex h-7.5 items-center gap-1 rounded-full border border-line bg-white px-2.5 text-[11px] font-semibold text-ink hover:border-ink/40"
              >
                <Move className="size-3.5" /> Decor
              </button>
            </>
          ) : null}

          {/* Info / PIN Pop-up Button */}
          <button
            type="button"
            onClick={() => setShowInfoModal(true)}
            className="inline-flex h-7.5 items-center gap-1 rounded-full border border-line bg-white px-2.5 text-[11px] font-semibold text-ink hover:border-ink"
            title="Live Table PIN, floor stats & quick controls"
          >
            <Info className="size-3.5" />
            <span>Info</span>
          </button>

          {/* Fullscreen Command Mode Toggle */}
          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            className={cn(
              'inline-flex h-7.5 items-center gap-1.5 rounded-full border px-3 text-[11px] font-semibold transition-colors',
              isFullscreen
                ? 'border-ink bg-ink text-paper'
                : 'border-line bg-white text-ink hover:border-ink',
            )}
            title={isFullscreen ? 'Exit Fullscreen Command Mode' : 'Open Fullscreen Floor Command Center'}
          >
            {isFullscreen ? <Minimize2 className="size-3.5" /> : <Maximize2 className="size-3.5" />}
            <span>{isFullscreen ? 'Exit' : 'Fullscreen'}</span>
          </button>
        </div>
      </div>
      ) : null}

      {/* Decor & Floor Surface Bar (ONLY visible in Design & Decor mode) */}
      {editMode && !isFullscreen ? (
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

      {/* FULL-TAB / FULLSCREEN 3D WORLD */}
      <div className={cn('relative w-full', isFullscreen && 'min-h-0 flex-1')}>
        <Floor3DCanvas
          tables={zoneTables}
          props={zoneProps}
          sessionsByLabel={sessionByLabel}
          orders={orders}
          serviceRequests={serviceRequests}
          getTableState={getTableState}
          floorMaterial={activeZone.floorMaterial}
          primaryColor={brand.primary}
          skyMode={skyNow}
          selectedEntity={selectedEntity}
          editMode={editMode}
          placingPropKind={placingProp}
          cameraCommand={cameraCommand}
          heightClass={isFullscreen ? 'h-full' : 'h-[calc(100vh-230px)] min-h-[500px] max-h-[760px]'}
          showKitchenPass
          hideHint={isFullscreen}
          onSelectTable={(id) => {
            setActivityOpen(false)
            setSelectedEntity({ type: 'table', id })
          }}
          onSelectProp={(id) => setSelectedEntity({ type: 'prop', id })}
          onSelectKitchen={() => setKitchenOpen((o) => !o)}
          onClearSelection={() => setSelectedEntity(null)}
          onMoveTable={(id, lx, ly) =>
            setTables((prev) => prev.map((t) => (t.id === id ? { ...t, layoutX: lx, layoutY: ly } : t)))
          }
          onMoveProp={(id, x, y) =>
            setProps((prev) => prev.map((p) => (p.id === id ? { ...p, x, y } : p)))
          }
          onPlaceProp={handlePlaceProp}
        />

        {/* Pure Fullscreen: compact floating Info + Exit buttons inside the 3D floor! */}
        {isFullscreen ? (
          <div className="absolute right-4 top-4 z-30 flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowInfoModal(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/25 bg-[#1b1615]/85 px-3.5 text-[12px] font-semibold text-white shadow-xl backdrop-blur-md transition-transform hover:scale-105 hover:bg-[#1b1615]"
              title="Live Table PIN, floor stats, controls & legend"
            >
              <Info className="size-3.5" />
              Info
            </button>
            <button
              type="button"
              onClick={toggleFullscreen}
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/25 bg-[#1b1615]/85 px-4 text-[12px] font-semibold text-white shadow-xl backdrop-blur-md transition-transform hover:scale-105 hover:bg-[#1b1615]"
            >
              <Minimize2 className="size-3.5" />
              Exit
            </button>
          </div>
        ) : null}

        {/* Left Collapsible Kitchen Pass HUD Drawer */}
        {kitchenOpen ? (
          <FloorKitchenDrawer
            orders={orders}
            stock={stockItems}
            busyOrderId={busyId}
            onClose={() => setKitchenOpen(false)}
            onUpdateOrder={updateOrderPatch}
            onToggleStock={toggleStock}
            onAdjustStock={adjustStock}
          />
        ) : null}

        {/* Right Collapsible Activity Feed & Pings Drawer */}
        {activityOpen && !showInspector ? (
          <FloorActivityDrawer
            orders={orders}
            serviceRequests={serviceRequests}
            busyId={busyId}
            topOffsetClass={isFullscreen ? 'top-16' : 'top-3'}
            onClose={() => setActivityOpen(false)}
            onApproveOrder={(id) => updateOrderPatch(id, { status: 'sent_to_kitchen' })}
            onOpenCancel={(ord) => setCancelOrderTarget(ord)}
            onServeOrder={(id) => updateOrderPatch(id, { status: 'served' })}
            onResolveRequest={resolveServiceRequest}
            onSelectTableLabel={selectTableByLabel}
          />
        ) : null}

        {/* Floating End-to-End Table / Prop Inspector Drawer (offset below Info+Exit in fullscreen!) */}
        {showInspector && (selectedProp || selectedTable) ? (
          <aside
            className={cn(
              'absolute bottom-3 right-3 z-20 flex w-[320px] max-w-[calc(100%-24px)] flex-col overflow-hidden rounded-2xl border border-line bg-white/95 p-4 shadow-2xl backdrop-blur-md',
              isFullscreen ? 'top-16' : 'top-3',
            )}
          >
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
              <div className="flex flex-1 flex-col gap-2.5 overflow-hidden">
                <div className="flex items-start justify-between gap-2 border-b border-line pb-2.5">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="font-mono text-[16.5px] font-bold text-ink">Table {selectedTable.label}</h2>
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
                      <SelectMenu
                        key={selectedTable.zone}
                        defaultValue={selectedTable.zone}
                        onChange={(z) =>
                          setTables((prev) => prev.map((t) => (t.id === selectedTable.id ? { ...t, zone: z } : t)))
                        }
                        options={zones.map((z) => ({ value: z.name, label: z.name }))}
                        className="w-full"
                      />
                      <input
                        type="number"
                        min={1}
                        max={24}
                        value={selectedTable.seats}
                        onChange={(e) =>
                          setTables((prev) =>
                            prev.map((t) =>
                              t.id === selectedTable.id ? { ...t, seats: Math.max(1, Math.min(24, Number(e.target.value) || 2)) } : t,
                            ),
                          )
                        }
                        className="dg-input py-1 font-mono text-[11.5px]"
                      />
                    </div>
                  </div>
                ) : null}

                {/* Open pings for this table */}
                {serviceRequests
                  .filter((r) => r.tableLabel.toLowerCase() === selectedTable.label.toLowerCase())
                  .map((req) => (
                    <div key={req.id} className="flex items-center justify-between gap-2 rounded-lg border border-pink-line bg-pink px-2.5 py-1.5 text-[11px]">
                      <span className="font-semibold text-ink capitalize">
                        🔔 {req.type.replace('_', ' ')}
                      </span>
                      <button
                        type="button"
                        disabled={busyId === req.id}
                        onClick={() => void resolveServiceRequest(req.id)}
                        className="rounded bg-ink px-2 py-0.5 text-[10px] font-semibold text-paper"
                      >
                        Done
                      </button>
                    </div>
                  ))}

                {selectedSession ? (
                  <>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="rounded-lg border border-line bg-paper p-2">
                        <p className="text-[9.5px] uppercase text-muted">Bill</p>
                        <p className="font-mono text-[15.5px] font-bold text-ink">{formatInr(selectedSession.totalInr)}</p>
                      </div>
                      <div className="rounded-lg border border-line bg-paper p-2">
                        <p className="text-[9.5px] uppercase text-muted">Seated</p>
                        <p className="font-mono text-[15.5px] font-bold text-red">{formatDwell(selectedSession.openedAt)}</p>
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
                                <span>
                                  <strong>{it.quantity}×</strong> {it.nameSnapshot}
                                </span>
                              </li>
                            ))}
                          </ul>

                          {/* Direct inline order actions right inside Floor Map! */}
                          <div className="mt-2 flex flex-wrap gap-1">
                            {ord.status === 'pending_verification' ? (
                              <button
                                type="button"
                                disabled={busyId === ord.id}
                                onClick={() => void updateOrderPatch(ord.id, { status: 'sent_to_kitchen' })}
                                className="h-6 rounded bg-[#1f6a32] px-2 text-[10px] font-semibold text-white"
                              >
                                Approve → Kitchen
                              </button>
                            ) : null}
                            {(ord.status === 'sent_to_kitchen' || ord.status === 'approved') ? (
                              <button
                                type="button"
                                disabled={busyId === ord.id}
                                onClick={() => void updateOrderPatch(ord.id, { status: 'preparing' })}
                                className="h-6 rounded bg-[#d97706] px-2 text-[10px] font-semibold text-white"
                              >
                                Start Prep
                              </button>
                            ) : null}
                            {ord.status === 'preparing' ? (
                              <button
                                type="button"
                                disabled={busyId === ord.id}
                                onClick={() => void updateOrderPatch(ord.id, { status: 'ready' })}
                                className="h-6 rounded bg-[#16a34a] px-2 text-[10px] font-semibold text-white"
                              >
                                Mark Ready
                              </button>
                            ) : null}
                            {ord.status === 'ready' ? (
                              <button
                                type="button"
                                disabled={busyId === ord.id}
                                onClick={() => void updateOrderPatch(ord.id, { status: 'served' })}
                                className="h-6 rounded bg-ink px-2 text-[10px] font-semibold text-paper"
                              >
                                Mark Served
                              </button>
                            ) : null}
                            {ord.status !== 'served' && ord.status !== 'completed' ? (
                              <button
                                type="button"
                                disabled={busyId === ord.id}
                                onClick={() => setCancelOrderTarget(ord)}
                                className="h-6 rounded border border-line bg-white px-2 text-[10px] font-semibold text-red hover:border-red"
                              >
                                Cancel
                              </button>
                            ) : null}
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="grid gap-1.5 border-t border-line pt-2.5">
                      {menuItems.length > 0 ? (
                        <button
                          type="button"
                          onClick={() => setOrderModalTable(selectedTable.label)}
                          className="dg-btn dg-btn-outline dg-btn-sm w-full"
                        >
                          <Plus className="size-3.5" /> Add Items to Table {selectedTable.label}
                        </button>
                      ) : null}
                      <div className="grid grid-cols-2 gap-1.5">
                        <Link href={`/dashboard/tables/${selectedSession.id}/bill`} className="dg-btn dg-btn-outline dg-btn-sm">
                          <ReceiptText className="size-3.5" /> Bill
                        </Link>
                        {selectedOrders[0] ? (
                          <Link href={`/dashboard/orders/${selectedOrders[0].id}/print`} target="_blank" className="dg-btn dg-btn-outline dg-btn-sm">
                            <Printer className="size-3.5" /> Print KOT
                          </Link>
                        ) : null}
                      </div>
                      {selectedSession.canMarkPaid ? (
                        <div className="grid grid-cols-[1fr_1.4fr] gap-1.5">
                          <SelectMenu
                            defaultValue={payMethod}
                            onChange={(v) => setPayMethod(v as typeof payMethod)}
                            options={PAYMENT_METHOD_OPTIONS}
                            className="w-full"
                          />
                          <button
                            type="button"
                            disabled={busyPayId === selectedSession.id}
                            onClick={() => void markPaid(selectedSession.id)}
                            className="dg-btn dg-btn-sm w-full bg-[#1f6a32] text-white"
                          >
                            {busyPayId === selectedSession.id ? 'Closing…' : `Mark Paid`}
                          </button>
                        </div>
                      ) : (
                        <p className="text-center text-[10.5px] text-muted">
                          Serve all orders ({selectedSession.incompleteCount} open) before closing bill.
                        </p>
                      )}
                    </div>
                  </>
                ) : (
                  <div className="no-scrollbar flex flex-1 flex-col items-center gap-2.5 overflow-y-auto py-1 text-center">
                    {/* Scannable Branded Table QR Code (always crisp white for phone cameras!) */}
                    <div
                      className="dg-keep-light w-full max-w-[210px] rounded-2xl border border-neutral-200 bg-white p-2.5 shadow-xs"
                      style={{ backgroundColor: '#ffffff', color: '#111111' }}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={`/api/qr/table?label=${encodeURIComponent(selectedTable.label)}&kind=qr`}
                        alt={`QR code for Table ${selectedTable.label}`}
                        className="mx-auto aspect-square w-full rounded-lg bg-white object-contain"
                      />
                      <p className="mt-1.5 font-mono text-[10px] font-bold tracking-[0.06em] text-neutral-700">
                        TABLE {selectedTable.label} · SCAN TO ORDER
                      </p>
                    </div>

                    <div className="w-full rounded-xl border border-line bg-paper p-2.5 text-center">
                      <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-muted">
                        Table QR Mode
                      </p>
                      <p
                        className={cn(
                          'mt-0.5 text-[11.5px] font-semibold',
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
                          className="h-7 rounded-md border border-ink bg-ink px-2 text-[10.5px] font-semibold text-paper disabled:opacity-45"
                        >
                          Reset QR
                        </button>
                      </div>
                    </div>
                    <div className="flex w-full flex-wrap justify-center gap-1.5">
                      <a href={`${appUrl}/r/${restaurantSlug}/dine-${selectedTable.qrCode}`} target="_blank" rel="noopener noreferrer" className="dg-btn dg-btn-outline dg-btn-sm">
                        Menu <ExternalLink className="size-3" />
                      </a>
                      {menuItems.length > 0 ? (
                        <button
                          type="button"
                          onClick={() => setOrderModalTable(selectedTable.label)}
                          className="dg-btn dg-btn-sm text-white"
                          style={{ backgroundColor: brand.primary }}
                        >
                          + New Order
                        </button>
                      ) : (
                        <Link href="/dashboard/waiter" className="dg-btn dg-btn-sm text-white" style={{ backgroundColor: brand.primary }}>
                          Order
                        </Link>
                      )}
                    </div>
                  </div>
                )}
              </div>
            ) : null}
          </aside>
        ) : null}
      </div>

      {/* Bottom Compact Summary Strip (hidden in pure Fullscreen!) */}
      {!isFullscreen ? (
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-paper px-4 py-2">
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-2">
            <svg width="30" height="30" viewBox="0 0 40 40" className="-rotate-90">
              <circle cx="20" cy="20" r="16" fill="none" stroke="var(--line)" strokeWidth="3.5" />
              <circle cx="20" cy="20" r="16" fill="none" stroke="var(--red)" strokeWidth="3.5" strokeLinecap="round" strokeDasharray={ringCirc} strokeDashoffset={ringCirc * (1 - occupancyPct / 100)} />
            </svg>
            <div>
              <p className="font-mono text-[12px] font-bold leading-none tabular-nums text-ink">{occupancyPct}%</p>
              <p className="text-[10px] text-muted">{occupiedTables}/{tables.length} tables</p>
            </div>
          </div>
          <div>
            <p className="text-[9.5px] uppercase text-muted">Open Bills</p>
            <p className="font-mono text-[12px] font-bold tabular-nums text-ink">{formatInr(floorRevenue)}</p>
          </div>
          <div>
            <p className="text-[9.5px] uppercase text-muted">Seated</p>
            <p className="font-mono text-[12px] font-bold tabular-nums text-ink">{occupiedSeats}/{totalSeats}</p>
          </div>
          <div>
            <p className="text-[9.5px] uppercase text-muted">Kitchen</p>
            <p className="font-mono text-[12px] font-bold tabular-nums text-ink">
              {queuedCount}Q · {preparingCount}P · {readyCount}R
            </p>
          </div>
          <div>
            <p className="text-[9.5px] uppercase text-muted">Staff On Duty</p>
            <p className="font-mono text-[12px] font-bold tabular-nums text-[#1f6a32]">{staffCountOnline}</p>
          </div>
        </div>
        <p className="text-[11px] font-medium text-muted">
          <strong className="text-ink">{activeZone.name}</strong> · {zoneTables.length} tables · Click Kitchen Pass to manage prep
        </p>
      </div>
      ) : null}

      {/* Add Zone Modal */}
      {showAddZone ? (
        <Modal onClose={() => setShowAddZone(false)} title="Create New Zone" widthClass="max-w-sm">
          <form onSubmit={createZone} className="grid gap-3">
            <label className="grid gap-1">
              <span className="text-[12px] font-medium text-ink">Zone Name *</span>
              <input required autoFocus className="dg-input" value={zoneNameInput} onChange={(e) => setZoneNameInput(e.target.value)} placeholder="Terrace, Balcony, Garden, VIP" />
            </label>
            <div className="grid gap-1.5">
              <span className="text-[12px] font-medium text-ink">Floor Surface</span>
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
            <div className="mt-2 flex justify-end gap-2">
              <button type="button" onClick={() => setShowAddZone(false)} className="dg-btn dg-btn-outline dg-btn-sm">Cancel</button>
              <button type="submit" className="dg-btn dg-btn-sm text-white" style={{ backgroundColor: brand.primary }}>Create Zone</button>
            </div>
          </form>
        </Modal>
      ) : null}

      {/* Add Table Modal */}
      {showAddTable ? (
        <Modal
          onClose={() => setShowAddTable(false)}
          title={`Add Tables to ${activeZone.name}`}
          subtitle="Each table automatically gets a unique QR code."
          widthClass="max-w-sm"
        >
          <form onSubmit={handleAddTable} className="grid gap-3">
            <div className="grid grid-cols-2 gap-1 rounded-lg border border-line bg-paper p-0.5">
              {(['single', 'batch'] as const).map((m) => (
                <button key={m} type="button" onClick={() => setAddMode(m)} className={cn('h-8 rounded-md text-[12px] font-medium', addMode === m ? 'bg-white text-ink shadow-xs' : 'text-muted')}>
                  {m === 'single' ? 'Single Table' : 'Quick Range'}
                </button>
              ))}
            </div>
            {addMode === 'single' ? (
              <label className="grid gap-1">
                <span className="text-[12px] font-medium text-ink">Table Label *</span>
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
                <span className="text-[12px] font-medium text-ink">Seats</span>
                <input type="number" min={1} max={24} value={newSeats} onChange={(e) => setNewSeats(Math.max(1, Math.min(24, Number(e.target.value) || 4)))} className="dg-input font-mono" />
              </label>
              <div className="grid gap-1">
                <span className="text-[12px] font-medium text-ink">Shape</span>
                <SelectMenu
                  defaultValue={newShape}
                  onChange={(v) => setNewShape(v as SpatialTable['shape'])}
                  options={[
                    { value: 'square', label: 'Square' },
                    { value: 'round', label: 'Round' },
                    { value: 'rect', label: 'Rectangle' },
                    { value: 'booth', label: 'Booth' },
                  ]}
                  className="w-full"
                />
              </div>
            </div>
            {addError ? <p className="text-[12px] font-medium text-red">{addError}</p> : null}
            <div className="mt-2 flex justify-end gap-2">
              <button type="button" onClick={() => setShowAddTable(false)} className="dg-btn dg-btn-outline dg-btn-sm">Cancel</button>
              <button type="submit" disabled={addingTable} className="dg-btn dg-btn-sm text-white" style={{ backgroundColor: brand.primary }}>
                {addingTable ? 'Creating…' : 'Create'}
              </button>
            </div>
          </form>
        </Modal>
      ) : null}

      {/* End-to-End Floor Order Puncher Modal */}
      {orderModalTable !== null ? (
        <FloorOrderModal
          tables={tables}
          defaultTableLabel={orderModalTable}
          menuItems={stockItems}
          onClose={() => setOrderModalTable(null)}
          onCreated={async () => {
            flash('Order sent to the kitchen pass!')
            await refreshData(false)
          }}
        />
      ) : null}

      {/* Live Floor Info & PIN Pop-up */}
      {showInfoModal ? (
        <FloorInfoModal
          tablePin={tablePin}
          occupiedTables={occupiedTables}
          totalTables={tables.length}
          occupiedSeats={occupiedSeats}
          totalSeats={totalSeats}
          floorRevenue={floorRevenue}
          staffCountOnline={staffCountOnline}
          queuedCount={queuedCount}
          preparingCount={preparingCount}
          readyCount={readyCount}
          verifyCount={verifyCount}
          pingCount={serviceRequests.length}
          soldOutCount={stockItems.filter((i) => !i.isAvailable).length}
          soundOn={soundOn}
          shiftStatus={shift?.status ?? 'ended'}
          shiftBusy={shiftBusy}
          menuUrl={`${appUrl}/r/${restaurantSlug}`}
          dineHubUrl={`${appUrl}/r/${restaurantSlug}/dine`}
          onClose={() => setShowInfoModal(false)}
          onToggleSound={() => setSoundOn((s) => !s)}
          onShiftAction={(action) => void handleShiftAction(action)}
          onOpenKitchen={() => setKitchenOpen(true)}
          onOpenActivity={() => {
            setSelectedEntity(null)
            setActivityOpen(true)
          }}
          onOpenOrder={() => setOrderModalTable(selectedTable?.label ?? tables[0]?.label ?? '')}
          onResetCamera={() => setCameraCommand((c) => ({ kind: 'orbit', seq: c.seq + 1 }))}
        />
      ) : null}

      {/* Mandatory Reason Cancel Order Modal */}
      {cancelOrderTarget ? (
        <FloorCancelOrderModal
          order={cancelOrderTarget}
          canVoidPostPrep={canVoidPostPrep}
          onClose={() => setCancelOrderTarget(null)}
          onConfirm={confirmCancelOrder}
        />
      ) : null}
    </div>
  )
}
