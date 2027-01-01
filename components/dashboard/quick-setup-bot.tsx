'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import {
  Check,
  CheckCircle2,
  Clock,
  LayoutGrid,
  ListChecks,
  Loader2,
  Pencil,
  Plus,
  QrCode,
  Send,
  Trash2,
  UtensilsCrossed,
  X,
} from 'lucide-react'
import { cn } from '@/lib/utils'

type ZoneDraft = {
  id: string
  name: string
  prefix: string
  start: number
  end: number
  seats: number
  shape: 'square' | 'round' | 'booth' | 'rect'
}

type DishDraft = {
  id: string
  categoryName: string
  station: 'kitchen' | 'tandoor' | 'bar' | 'bakery' | 'dessert'
  name: string
  priceInr: string
  diet: 'veg' | 'non_veg' | 'egg' | 'jain'
}

type StaffDraft = {
  id: string
  email: string
  role: 'manager' | 'host' | 'waiter' | 'kitchen'
}

type OrderFlow = 'waiter_verified' | 'direct_to_kitchen' | 'waiter_only'
type DietaryFocus = 'veg_non_veg' | 'pure_veg' | 'veg_jain' | 'multi_diet'

export type QuickSetupSummary = {
  zonesCreated: number
  tablesCreated: number
  categoriesCreated: number
  dishesCreated: number
  invitesCreated: number
  invitesEmailed: number
  upiConfigured: boolean
  bookingsUpdated: boolean
  linksUpdated: boolean
}

export type QuickSetupRequestPayload = {
  format?: string
  dietaryFocus?: DietaryFocus
  gstPercent?: number
  serviceChargePercent?: number
  zones: Array<{
    name: string
    prefix: string
    start: number
    end: number
    seats: number
    shape: 'square' | 'round' | 'booth' | 'rect'
  }>
  menu: Array<{
    categoryName: string
    station: 'kitchen' | 'tandoor' | 'bar' | 'bakery' | 'dessert'
    items: Array<{
      name: string
      priceInr: number
      diet: 'veg' | 'non_veg' | 'egg' | 'jain'
      isJain: boolean
    }>
  }>
  orderFlow: OrderFlow
  staff: Array<{ email: string; role: 'manager' | 'host' | 'waiter' | 'kitchen' }>
  upi?: { enabled: boolean; upiId: string; merchantName: string }
  links?: {
    googleReviewUrl?: string
    googleMapsUrl?: string
    instagram?: string
    operatingHours?: string
    gstin?: string
  }
  bookings: {
    slotIntervalMinutes: number
    maxCoversPerSlot: number
    maxPartySize: number
    autoConfirm: boolean
    lunchStart: string
    lunchEnd: string
    dinnerStart: string
    dinnerEnd: string
  }
}

type StepKey =
  | 'format'
  | 'tables'
  | 'menu'
  | 'dietary'
  | 'order_flow'
  | 'tax'
  | 'upi'
  | 'staff'
  | 'bookings'
  | 'links'
  | 'review'

const STEP_ORDER: StepKey[] = [
  'format',
  'tables',
  'menu',
  'dietary',
  'order_flow',
  'tax',
  'upi',
  'staff',
  'bookings',
  'links',
  'review',
]

const STARTER_MENU_DISHES: DishDraft[] = [
  { id: 's1', categoryName: 'Starters', station: 'kitchen', name: 'Paneer Tikka', priceInr: '320', diet: 'veg' },
  { id: 's2', categoryName: 'Starters', station: 'kitchen', name: 'Chicken Tikka', priceInr: '380', diet: 'non_veg' },
  { id: 's3', categoryName: 'Mains', station: 'kitchen', name: 'Dal Tadka', priceInr: '260', diet: 'veg' },
  { id: 's4', categoryName: 'Mains', station: 'kitchen', name: 'Butter Chicken', priceInr: '440', diet: 'non_veg' },
  { id: 's5', categoryName: 'Breads', station: 'tandoor', name: 'Butter Naan', priceInr: '65', diet: 'veg' },
  { id: 's6', categoryName: 'Beverages', station: 'bar', name: 'Fresh Lime Soda', priceInr: '90', diet: 'veg' },
]

const ORDER_FLOW_LABELS: Record<OrderFlow, string> = {
  waiter_verified: 'Waiter verifies first',
  direct_to_kitchen: 'Direct to kitchen',
  waiter_only: 'Waiter-only ordering',
}

const DIETARY_LABELS: Record<DietaryFocus, string> = {
  veg_non_veg: 'Veg + Non-Veg',
  pure_veg: 'Pure Veg',
  veg_jain: 'Veg + Jain',
  multi_diet: 'Multi-diet (Egg / Vegan / Jain)',
}

const OVERLAY_STAGES = [
  'Saving your restaurant profile and choices…',
  'Preparing your seating zones and table QRs…',
  'Setting up menu categories and dish pricing…',
  'Applying bill taxes, order flow and booking hours…',
  'Sending staff invites and your confirmation email…',
  'Finalizing your dashboard for service…',
]

function uid() {
  return Math.random().toString(36).slice(2, 9)
}

function groupDishesByCategory(dishes: DishDraft[]) {
  const map = new Map<
    string,
    {
      categoryName: string
      station: DishDraft['station']
      items: Array<{ name: string; priceInr: number; diet: DishDraft['diet']; isJain: boolean }>
    }
  >()
  for (const d of dishes) {
    const cat = d.categoryName.trim() || 'Mains'
    const name = d.name.trim()
    const price = Math.round(Number(d.priceInr))
    if (!name || !Number.isFinite(price) || price <= 0) continue
    const key = cat.toLowerCase()
    if (!map.has(key)) {
      map.set(key, { categoryName: cat, station: d.station, items: [] })
    }
    map.get(key)!.items.push({
      name,
      priceInr: price,
      diet: d.diet,
      isJain: d.diet === 'jain',
    })
  }
  return [...map.values()]
}

function formatTableTotal(zones: ZoneDraft[]): number {
  return zones.reduce((sum, z) => {
    if (!z.name.trim()) return sum
    const low = Math.min(z.start || 1, z.end || 1)
    const high = Math.min(low + 49, Math.max(z.start || 1, z.end || 1))
    return sum + Math.max(0, high - low + 1)
  }, 0)
}

export function QuickSetupBot({
  restaurantName,
  ownerEmail,
  open,
  onClose,
  onStartSetup,
}: {
  restaurantName: string
  ownerEmail: string
  open: boolean
  onClose: () => void
  onStartSetup: (payload: QuickSetupRequestPayload) => void
}) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const [stepIdx, setStepIdx] = useState(0)
  const [showCustom, setShowCustom] = useState(false)
  const [inlineError, setInlineError] = useState('')

  // 10 practical questions
  const [format, setFormat] = useState('Full-service restaurant')
  const [zones, setZones] = useState<ZoneDraft[]>([
    { id: uid(), name: 'Main Dining', prefix: 'T', start: 1, end: 8, seats: 4, shape: 'square' },
  ])
  const [tablesSkipped, setTablesSkipped] = useState(false)

  const [dishes, setDishes] = useState<DishDraft[]>([])
  const [menuLabel, setMenuLabel] = useState('Starter menu (6 dishes)')
  const [menuSkipped, setMenuSkipped] = useState(false)

  const [dietaryFocus, setDietaryFocus] = useState<DietaryFocus>('veg_non_veg')
  const [orderFlow, setOrderFlow] = useState<OrderFlow>('waiter_verified')

  const [gstPercent, setGstPercent] = useState(5)
  const [serviceChargePercent, setServiceChargePercent] = useState(0)

  const [upiId, setUpiId] = useState('')
  const [merchantName, setMerchantName] = useState(restaurantName)
  const [upiSkipped, setUpiSkipped] = useState(true)

  const [staff, setStaff] = useState<StaffDraft[]>([])
  const [staffSkipped, setStaffSkipped] = useState(true)

  const [lunchStart, setLunchStart] = useState('12:00')
  const [lunchEnd, setLunchEnd] = useState('15:00')
  const [dinnerStart, setDinnerStart] = useState('19:00')
  const [dinnerEnd, setDinnerEnd] = useState('23:00')
  const [slotInterval, setSlotInterval] = useState(30)
  const [maxCovers, setMaxCovers] = useState(24)
  const [maxParty, setMaxParty] = useState(12)
  const [autoConfirm, setAutoConfirm] = useState(true)
  const [bookingsLabel, setBookingsLabel] = useState('12–3 & 7–11 · 30 min · Auto-confirm')

  const [operatingHours, setOperatingHours] = useState('12:00–15:00, 19:00–23:00')
  const [googleReviewUrl, setGoogleReviewUrl] = useState('')
  const [googleMapsUrl, setGoogleMapsUrl] = useState('')
  const [instagram, setInstagram] = useState('')
  const [gstin, setGstin] = useState('')
  const [linksSkipped, setLinksSkipped] = useState(true)

  const currentStep = STEP_ORDER[stepIdx] ?? 'review'

  useEffect(() => {
    if (!open) return
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' })
  }, [open, stepIdx, showCustom])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  function goToStep(target: StepKey) {
    setInlineError('')
    setShowCustom(false)
    const idx = STEP_ORDER.indexOf(target)
    if (idx >= 0) setStepIdx(idx)
  }

  function advance() {
    setInlineError('')
    setShowCustom(false)
    setStepIdx((prev) => Math.min(STEP_ORDER.length - 1, prev + 1))
  }

  function handleSubmit() {
    const payload: QuickSetupRequestPayload = {
      format,
      dietaryFocus,
      gstPercent,
      serviceChargePercent,
      zones: tablesSkipped
        ? []
        : zones
            .filter((z) => z.name.trim())
            .map((z) => ({
              name: z.name.trim(),
              prefix: z.prefix.trim() || 'T',
              start: Math.max(1, Number(z.start) || 1),
              end: Math.max(1, Number(z.end) || 1),
              seats: Math.min(24, Math.max(1, Number(z.seats) || 4)),
              shape: z.shape,
            })),
      menu: menuSkipped ? [] : groupDishesByCategory(dishes),
      orderFlow,
      staff: staffSkipped
        ? []
        : staff
            .filter((s) => /^\S+@\S+\.\S+$/.test(s.email.trim()))
            .map((s) => ({ email: s.email.trim().toLowerCase(), role: s.role })),
      upi:
        !upiSkipped && upiId.trim()
          ? { enabled: true, upiId: upiId.trim(), merchantName: merchantName.trim() || restaurantName }
          : undefined,
      links: linksSkipped
        ? undefined
        : {
            operatingHours: operatingHours.trim() || undefined,
            googleReviewUrl: googleReviewUrl.trim() || undefined,
            googleMapsUrl: googleMapsUrl.trim() || undefined,
            instagram: instagram.trim() || undefined,
            gstin: gstin.trim() || undefined,
          },
      bookings: {
        slotIntervalMinutes: slotInterval,
        maxCoversPerSlot: maxCovers,
        maxPartySize: maxParty,
        autoConfirm,
        lunchStart,
        lunchEnd,
        dinnerStart,
        dinnerEnd,
      },
    }
    onStartSetup(payload)
  }

  const answerRows: Array<{ key: StepKey; label: string; value: string }> = [
    { key: 'format', label: 'Restaurant type', value: format },
    {
      key: 'tables',
      label: 'Tables & Zones',
      value: tablesSkipped
        ? 'Skipped'
        : `${formatTableTotal(zones)} tables · ${zones.filter((z) => z.name.trim()).length} zone(s)`,
    },
    { key: 'menu', label: 'Menu', value: menuSkipped ? 'Skipped' : menuLabel },
    { key: 'dietary', label: 'Food focus', value: DIETARY_LABELS[dietaryFocus] },
    { key: 'order_flow', label: 'Order flow', value: ORDER_FLOW_LABELS[orderFlow] },
    {
      key: 'tax',
      label: 'Bill tax & charge',
      value: `GST ${gstPercent}% · Service ${serviceChargePercent}%`,
    },
    {
      key: 'upi',
      label: 'UPI payments',
      value: upiSkipped || !upiId.trim() ? 'Skipped for now' : upiId.trim(),
    },
    {
      key: 'staff',
      label: 'Staff invites',
      value:
        staffSkipped || staff.filter((s) => /^\S+@\S+\.\S+$/.test(s.email.trim())).length === 0
          ? 'Skipped'
          : `${staff.filter((s) => /^\S+@\S+\.\S+$/.test(s.email.trim())).length} invite(s)`,
    },
    { key: 'bookings', label: 'Booking hours', value: bookingsLabel },
    {
      key: 'links',
      label: 'Hours, links & GSTIN',
      value:
        linksSkipped || (!googleReviewUrl.trim() && !googleMapsUrl.trim() && !instagram.trim() && !gstin.trim())
          ? 'Defaults kept'
          : [
              googleReviewUrl.trim() ? 'Review' : '',
              googleMapsUrl.trim() ? 'Maps' : '',
              instagram.trim() ? 'Instagram' : '',
              gstin.trim() ? `GSTIN ${gstin.trim().toUpperCase()}` : '',
            ]
              .filter(Boolean)
              .join(' · '),
    },
  ]

  const progressPct = Math.round(((Math.min(stepIdx, 10) + 1) / STEP_ORDER.length) * 100)

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-end sm:p-5">
      <div
        className="fixed inset-0 bg-[#1a0d0c]/30 backdrop-blur-[2px] transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label="Quick Setup"
        className="dg-sheet-up relative z-10 flex h-[86dvh] w-full flex-col overflow-hidden rounded-t-[24px] border border-line bg-white shadow-2xl sm:h-[min(82dvh,680px)] sm:w-[440px] sm:rounded-2xl"
      >
        {/* Minimal header */}
        <div className="shrink-0 border-b border-line bg-white px-4 py-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-line bg-paper text-ink">
                <ListChecks className="size-4" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-[13.5px] font-semibold text-ink">Quick Setup</p>
                <p className="truncate text-[11px] text-muted">
                  {currentStep === 'review'
                    ? `Review & launch · ${restaurantName}`
                    : `Question ${stepIdx + 1} of 10 · ${restaurantName}`}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex size-8 shrink-0 items-center justify-center rounded-full border border-line bg-paper text-muted transition-colors hover:border-ink/40 hover:text-ink"
              aria-label="Close quick setup"
            >
              <X className="size-4" />
            </button>
          </div>
          <div className="mt-2.5 h-1 w-full overflow-hidden rounded-full bg-paper">
            <div
              className="h-full rounded-full bg-red transition-all duration-300 ease-out"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        {/* Chat thread */}
        <div ref={scrollRef} className="no-scrollbar flex-1 overflow-y-auto bg-paper/45 px-4 py-4">
          <div className="space-y-3">
            {STEP_ORDER.slice(0, stepIdx).map((pastKey) => {
              const row = answerRows.find((r) => r.key === pastKey)
              if (!row) return null
              return (
                <div key={pastKey} className="space-y-1.5">
                  <div className="max-w-[85%] rounded-2xl rounded-tl-sm border border-line bg-white px-3 py-2 text-[12px] text-muted">
                    {row.label}
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => goToStep(pastKey)}
                      className="group inline-flex max-w-[88%] items-center gap-1.5 rounded-2xl rounded-tr-sm bg-ink px-3.5 py-2 text-left text-[12.5px] font-medium text-white transition-opacity hover:opacity-90"
                      title="Click to edit"
                    >
                      <span className="truncate">{row.value}</span>
                      <Pencil className="size-3 shrink-0 opacity-60 group-hover:opacity-100" />
                    </button>
                  </div>
                </div>
              )
            })}

            {currentStep === 'format' ? (
              <div className="space-y-2.5">
                <div className="max-w-[92%] rounded-2xl rounded-tl-sm border border-line bg-white px-3.5 py-3 text-[13px] leading-relaxed text-ink">
                  Welcome! Let&apos;s set up <strong>{restaurantName}</strong> step by step.
                  <span className="mt-1 block text-muted">What best describes your restaurant?</span>
                </div>
                <div className="flex flex-wrap gap-1.5 pl-1">
                  {[
                    'Full-service restaurant',
                    'Café & bakery',
                    'Cloud kitchen',
                    'Fine dining & bar',
                  ].map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => {
                        setFormat(opt)
                        advance()
                      }}
                      className="rounded-full border border-red/30 bg-white px-3 py-1.5 text-[12px] font-semibold text-red transition-colors hover:bg-red hover:text-white"
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            {currentStep === 'tables' ? (
              <div className="space-y-2.5">
                <div className="max-w-[92%] rounded-2xl rounded-tl-sm border border-line bg-white px-3.5 py-3 text-[13px] leading-relaxed text-ink">
                  How many tables should we create? Every table gets its own printable QR automatically.
                </div>
                <div className="flex flex-wrap gap-1.5 pl-1">
                  {[8, 12, 16].map((count) => (
                    <button
                      key={count}
                      type="button"
                      onClick={() => {
                        setTablesSkipped(false)
                        setZones([
                          {
                            id: uid(),
                            name: 'Main Dining',
                            prefix: 'T',
                            start: 1,
                            end: count,
                            seats: 4,
                            shape: 'square',
                          },
                        ])
                        advance()
                      }}
                      className="rounded-full border border-red/30 bg-white px-3 py-1.5 text-[12px] font-semibold text-red transition-colors hover:bg-red hover:text-white"
                    >
                      {count} tables · Main Dining
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      setTablesSkipped(false)
                      setShowCustom((v) => !v)
                    }}
                    className="rounded-full border border-line bg-white px-3 py-1.5 text-[12px] font-medium text-ink hover:border-ink/40"
                  >
                    Adjust / add zones
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTablesSkipped(true)
                      advance()
                    }}
                    className="rounded-full px-3 py-1.5 text-[12px] font-medium text-muted hover:text-ink"
                  >
                    Skip
                  </button>
                </div>

                {showCustom ? (
                  <div className="space-y-2.5 rounded-2xl border border-line bg-white p-3">
                    {zones.map((z) => (
                      <div key={z.id} className="space-y-2 rounded-xl border border-line bg-paper/50 p-2.5">
                        <div className="flex items-center gap-2">
                          <input
                            className="dg-input py-1.5 text-[12.5px]"
                            value={z.name}
                            onChange={(e) =>
                              setZones((prev) =>
                                prev.map((row) => (row.id === z.id ? { ...row, name: e.target.value } : row)),
                              )
                            }
                            placeholder="Zone (e.g. Terrace)"
                          />
                          {zones.length > 1 ? (
                            <button
                              type="button"
                              onClick={() => setZones((prev) => prev.filter((row) => row.id !== z.id))}
                              className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg border border-line bg-white text-muted hover:text-red"
                            >
                              <Trash2 className="size-3.5" />
                            </button>
                          ) : null}
                        </div>
                        <div className="grid grid-cols-4 gap-1.5">
                          <label className="block">
                            <span className="text-[10px] text-muted">Prefix</span>
                            <input
                              className="dg-input mt-0.5 px-2 py-1 text-[12px]"
                              value={z.prefix}
                              maxLength={8}
                              onChange={(e) =>
                                setZones((prev) =>
                                  prev.map((row) => (row.id === z.id ? { ...row, prefix: e.target.value } : row)),
                                )
                              }
                            />
                          </label>
                          <label className="block">
                            <span className="text-[10px] text-muted">From</span>
                            <input
                              type="number"
                              min={1}
                              max={500}
                              className="dg-input mt-0.5 px-2 py-1 text-[12px]"
                              value={z.start}
                              onChange={(e) =>
                                setZones((prev) =>
                                  prev.map((row) => (row.id === z.id ? { ...row, start: Number(e.target.value) } : row)),
                                )
                              }
                            />
                          </label>
                          <label className="block">
                            <span className="text-[10px] text-muted">To</span>
                            <input
                              type="number"
                              min={1}
                              max={500}
                              className="dg-input mt-0.5 px-2 py-1 text-[12px]"
                              value={z.end}
                              onChange={(e) =>
                                setZones((prev) =>
                                  prev.map((row) => (row.id === z.id ? { ...row, end: Number(e.target.value) } : row)),
                                )
                              }
                            />
                          </label>
                          <label className="block">
                            <span className="text-[10px] text-muted">Seats</span>
                            <input
                              type="number"
                              min={1}
                              max={24}
                              className="dg-input mt-0.5 px-2 py-1 text-[12px]"
                              value={z.seats}
                              onChange={(e) =>
                                setZones((prev) =>
                                  prev.map((row) => (row.id === z.id ? { ...row, seats: Number(e.target.value) } : row)),
                                )
                              }
                            />
                          </label>
                        </div>
                      </div>
                    ))}
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() =>
                          setZones((prev) => [
                            ...prev,
                            { id: uid(), name: 'Terrace', prefix: 'TR', start: 1, end: 4, seats: 4, shape: 'round' },
                          ])
                        }
                        className="inline-flex items-center gap-1 text-[12px] font-semibold text-red hover:underline"
                      >
                        <Plus className="size-3.5" /> Add zone
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (formatTableTotal(zones) === 0) {
                            setInlineError('Add at least one zone name.')
                            return
                          }
                          setTablesSkipped(false)
                          advance()
                        }}
                        className="dg-btn dg-btn-primary dg-btn-sm"
                      >
                        <Send className="size-3" /> Send ({formatTableTotal(zones)})
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>
            ) : null}

            {currentStep === 'menu' ? (
              <div className="space-y-2.5">
                <div className="max-w-[92%] rounded-2xl rounded-tl-sm border border-line bg-white px-3.5 py-3 text-[13px] leading-relaxed text-ink">
                  Want to start with a ready-to-edit menu or add your own dishes?
                </div>
                <div className="flex flex-wrap gap-1.5 pl-1">
                  <button
                    type="button"
                    onClick={() => {
                      setMenuSkipped(false)
                      setDishes(STARTER_MENU_DISHES.map((d) => ({ ...d, id: uid() })))
                      setMenuLabel('Starter menu (6 dishes)')
                      advance()
                    }}
                    className="rounded-full border border-red/30 bg-white px-3 py-1.5 text-[12px] font-semibold text-red transition-colors hover:bg-red hover:text-white"
                  >
                    Use starter menu (6 dishes)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuSkipped(false)
                      if (dishes.length === 0) {
                        setDishes([
                          { id: uid(), categoryName: 'Starters', station: 'kitchen', name: '', priceInr: '', diet: 'veg' },
                        ])
                      }
                      setShowCustom((v) => !v)
                    }}
                    className="rounded-full border border-line bg-white px-3 py-1.5 text-[12px] font-medium text-ink hover:border-ink/40"
                  >
                    Add my own dishes
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuSkipped(true)
                      setDishes([])
                      advance()
                    }}
                    className="rounded-full px-3 py-1.5 text-[12px] font-medium text-muted hover:text-ink"
                  >
                    Skip
                  </button>
                </div>

                {showCustom ? (
                  <div className="space-y-2 rounded-2xl border border-line bg-white p-3">
                    {dishes.map((d) => (
                      <div key={d.id} className="grid grid-cols-12 items-center gap-1.5">
                        <input
                          className="dg-input col-span-5 px-2 py-1.5 text-[12px]"
                          placeholder="Dish name"
                          value={d.name}
                          onChange={(e) =>
                            setDishes((prev) => prev.map((x) => (x.id === d.id ? { ...x, name: e.target.value } : x)))
                          }
                        />
                        <input
                          type="number"
                          min={1}
                          className="dg-input col-span-3 px-2 py-1.5 text-[12px]"
                          placeholder="₹"
                          value={d.priceInr}
                          onChange={(e) =>
                            setDishes((prev) => prev.map((x) => (x.id === d.id ? { ...x, priceInr: e.target.value } : x)))
                          }
                        />
                        <select
                          className="dg-input col-span-3 px-1.5 py-1.5 text-[11.5px]"
                          value={d.diet}
                          onChange={(e) =>
                            setDishes((prev) =>
                              prev.map((x) => (x.id === d.id ? { ...x, diet: e.target.value as DishDraft['diet'] } : x)),
                            )
                          }
                        >
                          <option value="veg">Veg</option>
                          <option value="non_veg">Non-Veg</option>
                          <option value="egg">Egg</option>
                          <option value="jain">Jain</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => setDishes((prev) => prev.filter((x) => x.id !== d.id))}
                          className="col-span-1 inline-flex size-7 items-center justify-center text-muted hover:text-red"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      </div>
                    ))}
                    <div className="flex items-center justify-between pt-1">
                      <button
                        type="button"
                        onClick={() =>
                          setDishes((prev) => [
                            ...prev,
                            { id: uid(), categoryName: 'Mains', station: 'kitchen', name: '', priceInr: '', diet: 'veg' },
                          ])
                        }
                        className="inline-flex items-center gap-1 text-[12px] font-semibold text-red hover:underline"
                      >
                        <Plus className="size-3.5" /> Add dish
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const count = groupDishesByCategory(dishes).reduce((s, g) => s + g.items.length, 0)
                          if (count === 0) {
                            setInlineError('Add at least one dish with a name and price, or tap Skip.')
                            return
                          }
                          setMenuSkipped(false)
                          setMenuLabel(`${count} custom dish${count === 1 ? '' : 'es'}`)
                          advance()
                        }}
                        className="dg-btn dg-btn-primary dg-btn-sm"
                      >
                        <Send className="size-3" /> Save dishes
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>
            ) : null}

            {currentStep === 'dietary' ? (
              <div className="space-y-2.5">
                <div className="max-w-[92%] rounded-2xl rounded-tl-sm border border-line bg-white px-3.5 py-3 text-[13px] leading-relaxed text-ink">
                  What food preference best matches your kitchen?
                </div>
                <div className="flex flex-wrap gap-1.5 pl-1">
                  {(Object.entries(DIETARY_LABELS) as Array<[DietaryFocus, string]>).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => {
                        setDietaryFocus(val)
                        advance()
                      }}
                      className="rounded-full border border-red/30 bg-white px-3 py-1.5 text-[12px] font-semibold text-red transition-colors hover:bg-red hover:text-white"
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            {currentStep === 'order_flow' ? (
              <div className="space-y-2.5">
                <div className="max-w-[92%] rounded-2xl rounded-tl-sm border border-line bg-white px-3.5 py-3 text-[13px] leading-relaxed text-ink">
                  When a guest scans a table QR and orders, how should it reach your kitchen?
                </div>
                <div className="grid gap-1.5 pl-1">
                  {(
                    [
                      { value: 'waiter_verified' as const, title: 'Waiter verifies first (Recommended)', desc: 'Waiter approves before kitchen starts cooking' },
                      { value: 'direct_to_kitchen' as const, title: 'Direct to kitchen', desc: 'Orders appear straight on the Kitchen screen' },
                      { value: 'waiter_only' as const, title: 'Waiter-only ordering', desc: 'Guests browse menu; waiters punch orders' },
                    ]
                  ).map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => {
                        setOrderFlow(opt.value)
                        advance()
                      }}
                      className={cn(
                        'rounded-xl border bg-white px-3.5 py-2.5 text-left transition-colors hover:border-red',
                        orderFlow === opt.value ? 'border-red' : 'border-line',
                      )}
                    >
                      <p className="text-[12.5px] font-semibold text-ink">{opt.title}</p>
                      <p className="text-[11px] text-muted">{opt.desc}</p>
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            {currentStep === 'tax' ? (
              <div className="space-y-2.5">
                <div className="max-w-[92%] rounded-2xl rounded-tl-sm border border-line bg-white px-3.5 py-3 text-[13px] leading-relaxed text-ink">
                  What GST and service charge should be applied on guest bills?
                </div>
                <div className="flex flex-wrap gap-1.5 pl-1">
                  {[
                    { label: 'GST 5% · No service charge', gst: 5, sc: 0 },
                    { label: 'GST 5% + 5% service', gst: 5, sc: 5 },
                    { label: 'Inclusive (0% extra)', gst: 0, sc: 0 },
                  ].map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => {
                        setGstPercent(preset.gst)
                        setServiceChargePercent(preset.sc)
                        advance()
                      }}
                      className="rounded-full border border-red/30 bg-white px-3 py-1.5 text-[12px] font-semibold text-red transition-colors hover:bg-red hover:text-white"
                    >
                      {preset.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setShowCustom((v) => !v)}
                    className="rounded-full border border-line bg-white px-3 py-1.5 text-[12px] font-medium text-ink hover:border-ink/40"
                  >
                    Adjust %
                  </button>
                </div>

                {showCustom ? (
                  <div className="space-y-2.5 rounded-2xl border border-line bg-white p-3">
                    <div className="grid grid-cols-2 gap-2">
                      <label className="block">
                        <span className="text-[10.5px] text-muted">GST (%)</span>
                        <input
                          type="number"
                          min={0}
                          max={28}
                          className="dg-input mt-0.5 py-1.5 text-[12.5px]"
                          value={gstPercent}
                          onChange={(e) => setGstPercent(Math.min(28, Math.max(0, Number(e.target.value) || 0)))}
                        />
                      </label>
                      <label className="block">
                        <span className="text-[10.5px] text-muted">Service charge (%)</span>
                        <input
                          type="number"
                          min={0}
                          max={20}
                          className="dg-input mt-0.5 py-1.5 text-[12.5px]"
                          value={serviceChargePercent}
                          onChange={(e) =>
                            setServiceChargePercent(Math.min(20, Math.max(0, Number(e.target.value) || 0)))
                          }
                        />
                      </label>
                    </div>
                    <div className="flex justify-end">
                      <button type="button" onClick={advance} className="dg-btn dg-btn-primary dg-btn-sm">
                        <Send className="size-3" /> Save tax
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>
            ) : null}

            {currentStep === 'upi' ? (
              <div className="space-y-2.5">
                <div className="max-w-[92%] rounded-2xl rounded-tl-sm border border-line bg-white px-3.5 py-3 text-[13px] leading-relaxed text-ink">
                  Add your merchant UPI ID so guests can pay directly from the table QR?
                </div>
                <div className="flex flex-wrap gap-1.5 pl-1">
                  <button
                    type="button"
                    onClick={() => {
                      setUpiSkipped(false)
                      setShowCustom(true)
                    }}
                    className="rounded-full border border-red/30 bg-white px-3 py-1.5 text-[12px] font-semibold text-red transition-colors hover:bg-red hover:text-white"
                  >
                    Add my UPI ID
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setUpiSkipped(true)
                      advance()
                    }}
                    className="rounded-full px-3 py-1.5 text-[12px] font-medium text-muted hover:text-ink"
                  >
                    Skip for now
                  </button>
                </div>

                {showCustom ? (
                  <div className="space-y-2.5 rounded-2xl border border-line bg-white p-3">
                    <input
                      className="dg-input py-2 text-[12.5px]"
                      placeholder="Merchant UPI ID (e.g. mycafe@icici)"
                      value={upiId}
                      onChange={(e) => setUpiId(e.target.value)}
                    />
                    <input
                      className="dg-input py-2 text-[12.5px]"
                      placeholder="Display name on payment"
                      value={merchantName}
                      onChange={(e) => setMerchantName(e.target.value)}
                    />
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => {
                          if (!/^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z][a-zA-Z0-9.\-]{1,64}$/.test(upiId.trim())) {
                            setInlineError('Enter a valid UPI ID (example: yourcafe@icici).')
                            return
                          }
                          setUpiSkipped(false)
                          advance()
                        }}
                        className="dg-btn dg-btn-primary dg-btn-sm"
                      >
                        <Send className="size-3" /> Save UPI
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>
            ) : null}

            {currentStep === 'staff' ? (
              <div className="space-y-2.5">
                <div className="max-w-[92%] rounded-2xl rounded-tl-sm border border-line bg-white px-3.5 py-3 text-[13px] leading-relaxed text-ink">
                  Want to invite any team members right now? (Waiters, kitchen, host, or manager)
                </div>
                <div className="flex flex-wrap gap-1.5 pl-1">
                  <button
                    type="button"
                    onClick={() => {
                      setStaffSkipped(false)
                      if (staff.length === 0) setStaff([{ id: uid(), email: '', role: 'waiter' }])
                      setShowCustom(true)
                    }}
                    className="rounded-full border border-red/30 bg-white px-3 py-1.5 text-[12px] font-semibold text-red transition-colors hover:bg-red hover:text-white"
                  >
                    Invite staff now
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setStaffSkipped(true)
                      advance()
                    }}
                    className="rounded-full px-3 py-1.5 text-[12px] font-medium text-muted hover:text-ink"
                  >
                    Skip — just me for now
                  </button>
                </div>

                {showCustom ? (
                  <div className="space-y-2 rounded-2xl border border-line bg-white p-3">
                    {staff.map((s) => (
                      <div key={s.id} className="grid grid-cols-12 items-center gap-1.5">
                        <input
                          type="email"
                          className="dg-input col-span-7 px-2.5 py-1.5 text-[12px]"
                          placeholder="staff@email.com"
                          value={s.email}
                          onChange={(e) =>
                            setStaff((prev) => prev.map((x) => (x.id === s.id ? { ...x, email: e.target.value } : x)))
                          }
                        />
                        <select
                          className="dg-input col-span-4 px-2 py-1.5 text-[11.5px]"
                          value={s.role}
                          onChange={(e) =>
                            setStaff((prev) =>
                              prev.map((x) => (x.id === s.id ? { ...x, role: e.target.value as StaffDraft['role'] } : x)),
                            )
                          }
                        >
                          <option value="waiter">Waiter</option>
                          <option value="kitchen">Kitchen</option>
                          <option value="host">Host</option>
                          <option value="manager">Manager</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => setStaff((prev) => prev.filter((x) => x.id !== s.id))}
                          className="col-span-1 inline-flex size-7 items-center justify-center text-muted hover:text-red"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      </div>
                    ))}
                    <div className="flex items-center justify-between pt-1">
                      <button
                        type="button"
                        onClick={() => setStaff((prev) => [...prev, { id: uid(), email: '', role: 'waiter' }])}
                        className="inline-flex items-center gap-1 text-[12px] font-semibold text-red hover:underline"
                      >
                        <Plus className="size-3.5" /> Add row
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (staff.filter((x) => /^\S+@\S+\.\S+$/.test(x.email.trim())).length === 0) {
                            setInlineError('Enter at least one valid email, or tap Skip.')
                            return
                          }
                          setStaffSkipped(false)
                          advance()
                        }}
                        className="dg-btn dg-btn-primary dg-btn-sm"
                      >
                        <Send className="size-3" /> Save invites
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>
            ) : null}

            {currentStep === 'bookings' ? (
              <div className="space-y-2.5">
                <div className="max-w-[92%] rounded-2xl rounded-tl-sm border border-line bg-white px-3.5 py-3 text-[13px] leading-relaxed text-ink">
                  Do these table booking timings work for you?
                  <span className="mt-1 block text-[12px] text-muted">
                    Lunch 12:00–15:00 · Dinner 19:00–23:00 · 30 min slots · Auto-confirm
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5 pl-1">
                  <button
                    type="button"
                    onClick={() => {
                      setBookingsLabel('12–3 & 7–11 · 30 min · Auto-confirm')
                      advance()
                    }}
                    className="rounded-full border border-red/30 bg-white px-3 py-1.5 text-[12px] font-semibold text-red transition-colors hover:bg-red hover:text-white"
                  >
                    Looks good
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowCustom((v) => !v)}
                    className="rounded-full border border-line bg-white px-3 py-1.5 text-[12px] font-medium text-ink hover:border-ink/40"
                  >
                    Adjust timings
                  </button>
                </div>

                {showCustom ? (
                  <div className="space-y-2.5 rounded-2xl border border-line bg-white p-3">
                    <div className="grid grid-cols-2 gap-2">
                      <label className="block">
                        <span className="text-[10.5px] text-muted">Lunch opens</span>
                        <input type="time" className="dg-input mt-0.5 py-1.5 text-[12px]" value={lunchStart} onChange={(e) => setLunchStart(e.target.value)} />
                      </label>
                      <label className="block">
                        <span className="text-[10.5px] text-muted">Lunch closes</span>
                        <input type="time" className="dg-input mt-0.5 py-1.5 text-[12px]" value={lunchEnd} onChange={(e) => setLunchEnd(e.target.value)} />
                      </label>
                      <label className="block">
                        <span className="text-[10.5px] text-muted">Dinner opens</span>
                        <input type="time" className="dg-input mt-0.5 py-1.5 text-[12px]" value={dinnerStart} onChange={(e) => setDinnerStart(e.target.value)} />
                      </label>
                      <label className="block">
                        <span className="text-[10.5px] text-muted">Dinner closes</span>
                        <input type="time" className="dg-input mt-0.5 py-1.5 text-[12px]" value={dinnerEnd} onChange={(e) => setDinnerEnd(e.target.value)} />
                      </label>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <label className="block">
                        <span className="text-[10.5px] text-muted">Slot (min)</span>
                        <input type="number" min={15} max={120} className="dg-input mt-0.5 py-1.5 text-[12px]" value={slotInterval} onChange={(e) => setSlotInterval(Number(e.target.value) || 30)} />
                      </label>
                      <label className="block">
                        <span className="text-[10.5px] text-muted">Max guests</span>
                        <input type="number" min={2} max={500} className="dg-input mt-0.5 py-1.5 text-[12px]" value={maxCovers} onChange={(e) => setMaxCovers(Number(e.target.value) || 24)} />
                      </label>
                      <label className="block">
                        <span className="text-[10.5px] text-muted">Max party</span>
                        <input type="number" min={1} max={50} className="dg-input mt-0.5 py-1.5 text-[12px]" value={maxParty} onChange={(e) => setMaxParty(Number(e.target.value) || 12)} />
                      </label>
                    </div>
                    <label className="flex cursor-pointer items-center gap-2 text-[12px] text-ink">
                      <input type="checkbox" checked={autoConfirm} onChange={(e) => setAutoConfirm(e.target.checked)} className="size-3.5 accent-ink" />
                      Auto-confirm new bookings
                    </label>
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => {
                          setBookingsLabel(`${lunchStart}–${lunchEnd} & ${dinnerStart}–${dinnerEnd} · ${slotInterval}m`)
                          advance()
                        }}
                        className="dg-btn dg-btn-primary dg-btn-sm"
                      >
                        <Send className="size-3" /> Save hours
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>
            ) : null}

            {currentStep === 'links' ? (
              <div className="space-y-2.5">
                <div className="max-w-[92%] rounded-2xl rounded-tl-sm border border-line bg-white px-3.5 py-3 text-[13px] leading-relaxed text-ink">
                  Last question! Add your operating hours, Google Review link, Maps, Instagram, or GSTIN for printed bills?
                </div>
                <div className="flex flex-wrap gap-1.5 pl-1">
                  <button
                    type="button"
                    onClick={() => {
                      setLinksSkipped(false)
                      setShowCustom(true)
                    }}
                    className="rounded-full border border-red/30 bg-white px-3 py-1.5 text-[12px] font-semibold text-red transition-colors hover:bg-red hover:text-white"
                  >
                    Add details
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setLinksSkipped(true)
                      advance()
                    }}
                    className="rounded-full px-3 py-1.5 text-[12px] font-medium text-muted hover:text-ink"
                  >
                    Skip for now
                  </button>
                </div>

                {showCustom ? (
                  <div className="space-y-2 rounded-2xl border border-line bg-white p-3">
                    <input className="dg-input py-1.5 text-[12px]" placeholder="Operating hours (e.g. 12:00–15:00, 19:00–23:00)" value={operatingHours} onChange={(e) => setOperatingHours(e.target.value)} />
                    <input className="dg-input py-1.5 text-[12px]" placeholder="Google Review link (https://...)" value={googleReviewUrl} onChange={(e) => setGoogleReviewUrl(e.target.value)} />
                    <input className="dg-input py-1.5 text-[12px]" placeholder="Google Maps link (https://...)" value={googleMapsUrl} onChange={(e) => setGoogleMapsUrl(e.target.value)} />
                    <input className="dg-input py-1.5 text-[12px]" placeholder="Instagram link (https://...)" value={instagram} onChange={(e) => setInstagram(e.target.value)} />
                    <input className="dg-input py-1.5 text-[12px] uppercase" placeholder="GSTIN (optional)" value={gstin} onChange={(e) => setGstin(e.target.value)} maxLength={20} />
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => {
                          setLinksSkipped(false)
                          advance()
                        }}
                        className="dg-btn dg-btn-primary dg-btn-sm"
                      >
                        <Send className="size-3" /> Review summary
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>
            ) : null}

            {currentStep === 'review' ? (
              <div className="rounded-2xl border border-line bg-white p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[13.5px] font-semibold text-ink">Ready to launch your setup?</p>
                  <button
                    type="button"
                    onClick={() => {
                      setStepIdx(0)
                      setShowCustom(false)
                      setInlineError('')
                    }}
                    className="text-[11.5px] font-medium text-muted underline-offset-2 hover:text-ink hover:underline"
                  >
                    Start over
                  </button>
                </div>
                <p className="mt-0.5 text-[11.5px] text-muted">
                  Review your answers below — tap any row to adjust before submitting.
                </p>

                <div className="mt-3 divide-y divide-line rounded-xl border border-line">
                  {answerRows.map((row) => (
                    <button
                      key={row.key}
                      type="button"
                      onClick={() => goToStep(row.key)}
                      className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left transition-colors hover:bg-paper/60"
                    >
                      <span className="shrink-0 text-[12px] text-muted">{row.label}</span>
                      <span className="inline-flex min-w-0 items-center gap-1.5 text-[12px] font-semibold text-ink">
                        <span className="truncate">{row.value}</span>
                        <Check className="size-3 shrink-0 text-[#1f6a32]" />
                      </span>
                    </button>
                  ))}
                </div>

                <button type="button" onClick={handleSubmit} className="dg-btn dg-btn-primary mt-3.5 w-full">
                  Submit &amp; Set Up My Restaurant
                </button>
                <p className="mt-2 text-center text-[11px] text-muted">
                  We&apos;ll email <strong className="text-ink">{ownerEmail}</strong> once setup is finished.
                </p>
              </div>
            ) : null}

            {inlineError ? (
              <p role="alert" className="pl-1 text-[12px] font-medium text-red">
                {inlineError}
              </p>
            ) : null}
          </div>
        </div>

        {stepIdx > 0 && currentStep !== 'review' ? (
          <div className="flex shrink-0 items-center justify-between border-t border-line bg-white px-4 py-2.5 text-[12px]">
            <button
              type="button"
              onClick={() => {
                setInlineError('')
                setShowCustom(false)
                setStepIdx((p) => Math.max(0, p - 1))
              }}
              className="font-medium text-muted hover:text-ink"
            >
              ← Back
            </button>
            <button type="button" onClick={onClose} className="font-medium text-muted hover:text-ink">
              Finish later
            </button>
          </div>
        ) : null}
      </div>
    </div>
  )
}

export function QuickSetupOverlay({
  restaurantName,
  ownerEmail,
  phase,
  elapsedSec,
  stageIndex,
  summary,
  emailed,
  error,
  onClose,
}: {
  restaurantName: string
  ownerEmail: string
  phase: 'running' | 'done' | 'error'
  elapsedSec: number
  stageIndex: number
  summary: QuickSetupSummary | null
  emailed: boolean
  error: string
  onClose: () => void
}) {
  const pct =
    phase === 'done'
      ? 100
      : Math.min(96, Math.max(6, Math.round((elapsedSec / 32) * 95)))

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-paper/75 p-5 backdrop-blur-md dark:bg-black/80"
      role="dialog"
      aria-modal="true"
      aria-label="Setting up restaurant"
    >
      <div className="w-full max-w-md rounded-2xl border border-line bg-white p-7 shadow-2xl">
        {phase === 'running' ? (
          <div className="text-center">
            <div className="mx-auto flex size-12 items-center justify-center rounded-full border border-line bg-paper text-red">
              <Loader2 className="size-5 animate-spin" aria-hidden="true" />
            </div>
            <h2 className="mt-4 font-display text-[26px] leading-tight text-ink">
              Setting up {restaurantName}
            </h2>
            <p className="mt-2 text-[13px] leading-relaxed text-muted">
              Please wait about 30–40 seconds while we prepare your tables, menu, taxes, and settings.
            </p>

            <div className="mt-5 h-1.5 w-full overflow-hidden rounded-full bg-paper">
              <div
                className="h-full rounded-full bg-red transition-all duration-700 ease-out"
                style={{ width: `${pct}%` }}
              />
            </div>
            <p className="mt-2.5 text-[12.5px] font-medium text-ink">
              {OVERLAY_STAGES[Math.min(stageIndex, OVERLAY_STAGES.length - 1)]}
            </p>
            <p className="mt-1 inline-flex items-center gap-1 text-[11.5px] text-muted tabular-nums">
              <Clock className="size-3" aria-hidden="true" />
              {elapsedSec}s elapsed
            </p>

            <div className="mt-5 rounded-xl border border-line bg-paper/70 px-3.5 py-2.5 text-[12px] leading-relaxed text-muted">
              You can safely close this tab — once setup is done, we&apos;ll send an email to{' '}
              <strong className="text-ink">{ownerEmail}</strong>.
            </div>

            <button
              type="button"
              onClick={onClose}
              className="mt-4 text-[12px] font-medium text-muted underline-offset-4 hover:text-ink hover:underline"
            >
              Hide and wait for email
            </button>
          </div>
        ) : phase === 'error' ? (
          <div>
            <h2 className="font-display text-[24px] leading-tight text-ink">Setup could not finish</h2>
            <p role="alert" className="mt-2 text-[13px] font-medium text-red">
              {error || 'Something went wrong. Please open Quick Setup and try again.'}
            </p>
            <div className="mt-5 flex justify-end">
              <button type="button" onClick={onClose} className="dg-btn dg-btn-primary dg-btn-sm">
                Close
              </button>
            </div>
          </div>
        ) : (
          <div>
            <div className="flex items-center gap-2.5 text-[#1f6a32]">
              <CheckCircle2 className="size-5 shrink-0" />
              <h2 className="font-display text-[24px] leading-tight text-ink">
                {restaurantName} is ready
              </h2>
            </div>
            <p className="mt-1.5 text-[13px] leading-relaxed text-muted">
              {emailed
                ? `Everything is saved and ready for service. We emailed a summary to ${ownerEmail}.`
                : 'Everything is saved and ready for service across your dashboard.'}
            </p>

            {summary ? (
              <div className="mt-4 grid grid-cols-2 gap-2">
                {[
                  { label: 'Tables created', value: summary.tablesCreated },
                  { label: 'Dishes added', value: summary.dishesCreated },
                  { label: 'Staff invited', value: summary.invitesCreated },
                  { label: 'UPI ready', value: summary.upiConfigured ? 'Yes' : 'Later' },
                ].map((item) => (
                  <div key={item.label} className="rounded-xl border border-line bg-paper/70 px-3 py-2">
                    <p className="text-[11px] text-muted">{item.label}</p>
                    <p className="mt-0.5 text-[18px] font-semibold text-ink tabular-nums">{item.value}</p>
                  </div>
                ))}
              </div>
            ) : null}

            <div className="mt-5 grid grid-cols-2 gap-2">
              <Link href="/dashboard/floor" onClick={onClose} className="dg-btn dg-btn-outline dg-btn-sm">
                <LayoutGrid className="size-3.5" aria-hidden="true" />
                Floor Map
              </Link>
              <Link href="/dashboard/qr" onClick={onClose} className="dg-btn dg-btn-outline dg-btn-sm">
                <QrCode className="size-3.5" aria-hidden="true" />
                QR Studio
              </Link>
              <Link href="/dashboard/menu" onClick={onClose} className="dg-btn dg-btn-outline dg-btn-sm">
                <UtensilsCrossed className="size-3.5" aria-hidden="true" />
                View Menu
              </Link>
              <button type="button" onClick={onClose} className="dg-btn dg-btn-primary dg-btn-sm">
                Done
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
