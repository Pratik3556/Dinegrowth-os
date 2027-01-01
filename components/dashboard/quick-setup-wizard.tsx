'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  CheckCircle2,
  Clock,
  LayoutGrid,
  Loader2,
  Mail,
  Plus,
  QrCode,
  Sparkles,
  Trash2,
  Users,
  UtensilsCrossed,
  Wallet,
} from 'lucide-react'
import { SelectMenu } from '@/components/ui/select-menu'
import { toast } from '@/components/ui/toast'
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
  name: string
  priceInr: string
  diet: 'veg' | 'non_veg' | 'egg' | 'jain'
  description: string
}

type MenuGroupDraft = {
  id: string
  categoryName: string
  station: 'kitchen' | 'tandoor' | 'bar' | 'bakery' | 'dessert'
  items: DishDraft[]
}

type StaffDraft = {
  id: string
  email: string
  role: 'manager' | 'host' | 'waiter' | 'kitchen'
}

type SetupSummary = {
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

const SHAPE_OPTIONS = [
  { value: 'square', label: 'Square' },
  { value: 'round', label: 'Round' },
  { value: 'booth', label: 'Booth' },
  { value: 'rect', label: 'Rectangle' },
]

const STATION_OPTIONS = [
  { value: 'kitchen', label: 'Main kitchen' },
  { value: 'tandoor', label: 'Tandoor' },
  { value: 'bar', label: 'Bar / Drinks' },
  { value: 'bakery', label: 'Bakery' },
  { value: 'dessert', label: 'Dessert' },
]

const DIET_OPTIONS = [
  { value: 'veg', label: 'Veg' },
  { value: 'non_veg', label: 'Non-Veg' },
  { value: 'egg', label: 'Egg' },
  { value: 'jain', label: 'Jain' },
]

const ROLE_OPTIONS = [
  { value: 'waiter', label: 'Waiter' },
  { value: 'kitchen', label: 'Kitchen' },
  { value: 'host', label: 'Host' },
  { value: 'manager', label: 'Manager' },
]

const INTERVAL_OPTIONS = [
  { value: '15', label: 'Every 15 min' },
  { value: '30', label: 'Every 30 min' },
  { value: '45', label: 'Every 45 min' },
  { value: '60', label: 'Every 60 min' },
]

const TABS = [
  { id: 'tables', label: 'Tables & Zones', icon: LayoutGrid },
  { id: 'menu', label: 'Menu', icon: UtensilsCrossed },
  { id: 'staff', label: 'Staff', icon: Users },
  { id: 'extras', label: 'UPI, Links & Hours', icon: Wallet },
] as const

type TabId = (typeof TABS)[number]['id']

function uid() {
  return Math.random().toString(36).slice(2, 10)
}

export function QuickSetupWizard({
  restaurantName,
  ownerEmail,
  welcome = false,
  existingCounts,
  defaults,
}: {
  restaurantName: string
  ownerEmail: string
  welcome?: boolean
  existingCounts: { tables: number; dishes: number; staff: number }
  defaults: {
    upiId: string
    merchantName: string
    googleReviewUrl: string
    googleMapsUrl: string
    instagram: string
    operatingHours: string
    gstin: string
    slotIntervalMinutes: number
    maxCoversPerSlot: number
    maxPartySize: number
    autoConfirm: boolean
    lunchStart: string
    lunchEnd: string
    dinnerStart: string
    dinnerEnd: string
  }
}) {
  const router = useRouter()
  const [tab, setTab] = useState<TabId>('tables')
  const [error, setError] = useState('')

  // Submission state + 30-second background email fallback
  const [phase, setPhase] = useState<'editing' | 'running' | 'background' | 'done'>('editing')
  const [elapsedSec, setElapsedSec] = useState(0)
  const [summary, setSummary] = useState<SetupSummary | null>(null)
  const [emailed, setEmailed] = useState(false)
  const timerRef = useRef<number | null>(null)
  const movedToBgRef = useRef(false)

  // Step 1: Zones & tables
  const [zones, setZones] = useState<ZoneDraft[]>(
    existingCounts.tables > 0
      ? []
      : [
          {
            id: uid(),
            name: 'Main Dining',
            prefix: 'T',
            start: 1,
            end: 8,
            seats: 4,
            shape: 'square',
          },
        ],
  )

  // Step 2: Menu
  const [menuGroups, setMenuGroups] = useState<MenuGroupDraft[]>(
    existingCounts.dishes > 0
      ? []
      : [
          {
            id: uid(),
            categoryName: 'Starters',
            station: 'kitchen',
            items: [
              { id: uid(), name: '', priceInr: '', diet: 'veg', description: '' },
            ],
          },
        ],
  )

  // Step 3: Staff
  const [staff, setStaff] = useState<StaffDraft[]>([])

  // Step 4: UPI, links & hours
  const [upiId, setUpiId] = useState(defaults.upiId)
  const [merchantName, setMerchantName] = useState(defaults.merchantName || restaurantName)
  const [googleReviewUrl, setGoogleReviewUrl] = useState(defaults.googleReviewUrl)
  const [googleMapsUrl, setGoogleMapsUrl] = useState(defaults.googleMapsUrl)
  const [instagram, setInstagram] = useState(defaults.instagram)
  const [operatingHours, setOperatingHours] = useState(defaults.operatingHours)
  const [gstin, setGstin] = useState(defaults.gstin)
  const [slotInterval, setSlotInterval] = useState(String(defaults.slotIntervalMinutes))
  const [maxCovers, setMaxCovers] = useState(String(defaults.maxCoversPerSlot))
  const [maxParty, setMaxParty] = useState(String(defaults.maxPartySize))
  const [autoConfirm, setAutoConfirm] = useState(defaults.autoConfirm)
  const [lunchStart, setLunchStart] = useState(defaults.lunchStart)
  const [lunchEnd, setLunchEnd] = useState(defaults.lunchEnd)
  const [dinnerStart, setDinnerStart] = useState(defaults.dinnerStart)
  const [dinnerEnd, setDinnerEnd] = useState(defaults.dinnerEnd)

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearInterval(timerRef.current)
    }
  }, [])

  function stopTimer() {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current)
      timerRef.current = null
    }
  }

  function addZone(presetName?: string, presetPrefix?: string) {
    setZones((prev) => [
      ...prev,
      {
        id: uid(),
        name: presetName ?? '',
        prefix: presetPrefix ?? (presetName ? presetName.slice(0, 2).toUpperCase() : 'T'),
        start: 1,
        end: 6,
        seats: 4,
        shape: presetName === 'VIP' ? 'booth' : 'square',
      },
    ])
  }

  function addCategory(presetName?: string, station: MenuGroupDraft['station'] = 'kitchen') {
    setMenuGroups((prev) => [
      ...prev,
      {
        id: uid(),
        categoryName: presetName ?? '',
        station,
        items: [{ id: uid(), name: '', priceInr: '', diet: 'veg', description: '' }],
      },
    ])
  }

  function addDish(groupId: string) {
    setMenuGroups((prev) =>
      prev.map((g) =>
        g.id === groupId
          ? {
              ...g,
              items: [...g.items, { id: uid(), name: '', priceInr: '', diet: 'veg', description: '' }],
            }
          : g,
      ),
    )
  }

  function updateDish(groupId: string, dishId: string, patch: Partial<DishDraft>) {
    setMenuGroups((prev) =>
      prev.map((g) =>
        g.id === groupId
          ? {
              ...g,
              items: g.items.map((d) => (d.id === dishId ? { ...d, ...patch } : d)),
            }
          : g,
      ),
    )
  }

  function removeDish(groupId: string, dishId: string) {
    setMenuGroups((prev) =>
      prev.map((g) =>
        g.id === groupId ? { ...g, items: g.items.filter((d) => d.id !== dishId) } : g,
      ),
    )
  }

  function addStaffRow() {
    setStaff((prev) => [...prev, { id: uid(), email: '', role: 'waiter' }])
  }

  const totalPlannedTables = zones.reduce((sum, z) => {
    if (!z.name.trim()) return sum
    const low = Math.min(z.start || 1, z.end || 1)
    const high = Math.min(low + 49, Math.max(z.start || 1, z.end || 1))
    return sum + Math.max(0, high - low + 1)
  }, 0)

  const totalPlannedDishes = menuGroups.reduce(
    (sum, g) =>
      sum +
      (g.categoryName.trim()
        ? g.items.filter((i) => i.name.trim() && Number(i.priceInr) > 0).length
        : 0),
    0,
  )

  const totalPlannedStaff = staff.filter((s) => /^\S+@\S+\.\S+$/.test(s.email.trim())).length

  async function runSetup() {
    setError('')

    const cleanUpi = upiId.trim()
    if (cleanUpi && !/^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z][a-zA-Z0-9.\-]{1,64}$/.test(cleanUpi)) {
      setTab('extras')
      setError('Enter a valid UPI ID (example: yourcafe@icici), or leave it blank for later.')
      return
    }

    const payload = {
      zones: zones
        .filter((z) => z.name.trim())
        .map((z) => ({
          name: z.name.trim(),
          prefix: z.prefix.trim() || 'T',
          start: Math.max(1, Number(z.start) || 1),
          end: Math.max(1, Number(z.end) || 1),
          seats: Math.min(24, Math.max(1, Number(z.seats) || 4)),
          shape: z.shape,
        })),
      menu: menuGroups
        .filter((g) => g.categoryName.trim())
        .map((g) => ({
          categoryName: g.categoryName.trim(),
          station: g.station,
          items: g.items
            .filter((i) => i.name.trim() && Number(i.priceInr) > 0)
            .map((i) => ({
              name: i.name.trim(),
              priceInr: Math.max(1, Math.round(Number(i.priceInr))),
              diet: i.diet,
              isJain: i.diet === 'jain',
              description: i.description.trim() || undefined,
            })),
        }))
        .filter((g) => g.items.length > 0),
      staff: staff
        .filter((s) => /^\S+@\S+\.\S+$/.test(s.email.trim()))
        .map((s) => ({
          email: s.email.trim().toLowerCase(),
          role: s.role,
        })),
      upi: cleanUpi
        ? {
            enabled: true,
            upiId: cleanUpi,
            merchantName: merchantName.trim() || restaurantName,
          }
        : undefined,
      links: {
        googleReviewUrl: googleReviewUrl.trim() || undefined,
        googleMapsUrl: googleMapsUrl.trim() || undefined,
        instagram: instagram.trim() || undefined,
        operatingHours: operatingHours.trim() || undefined,
        gstin: gstin.trim() || undefined,
      },
      bookings: {
        slotIntervalMinutes: Number(slotInterval) || 30,
        maxCoversPerSlot: Number(maxCovers) || 24,
        maxPartySize: Number(maxParty) || 12,
        autoConfirm,
        lunchStart: lunchStart || undefined,
        lunchEnd: lunchEnd || undefined,
        dinnerStart: dinnerStart || undefined,
        dinnerEnd: dinnerEnd || undefined,
      },
    }

    movedToBgRef.current = false
    setElapsedSec(0)
    setPhase('running')

    const startedAt = Date.now()
    timerRef.current = window.setInterval(() => {
      const secs = Math.floor((Date.now() - startedAt) / 1000)
      setElapsedSec(secs)
      if (secs >= 30 && !movedToBgRef.current) {
        movedToBgRef.current = true
        setPhase('background')
        stopTimer()
      }
    }, 500)

    try {
      const res = await fetch('/api/quick-setup', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean
        error?: string
        summary?: SetupSummary
        emailed?: boolean
      }
      stopTimer()

      if (!res.ok || !json.ok || !json.summary) {
        if (!movedToBgRef.current) {
          setPhase('editing')
          setError(json.error ?? 'Could not complete quick setup. Please try again.')
        }
        return
      }

      setSummary(json.summary)
      setEmailed(Boolean(json.emailed))
      setPhase('done')
      toast.success('Quick setup complete! Confirmation email sent.', 4500)
      router.refresh()
    } catch {
      stopTimer()
      if (!movedToBgRef.current) {
        setPhase('editing')
        setError('Connection interrupted. Please check your internet and try again.')
      }
    }
  }

  if (phase === 'background') {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-line bg-white p-7 text-center sm:p-9">
        <div className="mx-auto flex size-12 items-center justify-center rounded-full border border-line bg-paper text-red">
          <Mail className="size-5" aria-hidden="true" />
        </div>
        <h2 className="mt-4 font-display text-[28px] leading-tight text-ink">
          Finishing setup in the background
        </h2>
        <p className="mt-2.5 text-[14px] leading-relaxed text-muted">
          Setting up <strong className="text-ink">{restaurantName}</strong> is taking a little longer than 30 seconds. You can safely close this tab or open your dashboard — we&apos;ll send an email to{' '}
          <strong className="text-ink">{ownerEmail}</strong> as soon as everything is done.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
          <Link href="/dashboard" className="dg-btn dg-btn-primary dg-btn-sm">
            Go to Dashboard
          </Link>
          <Link href="/dashboard/qr" className="dg-btn dg-btn-outline dg-btn-sm">
            Open QR Studio
          </Link>
        </div>
      </div>
    )
  }

  if (phase === 'done' && summary) {
    return (
      <div className="mx-auto max-w-2xl rounded-2xl border border-line bg-white p-7 sm:p-9">
        <div className="flex items-start gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#1f6a32]/10 text-[#1f6a32]">
            <CheckCircle2 className="size-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="font-display text-[28px] leading-tight text-ink">
              {restaurantName} is ready for service
            </h2>
            <p className="mt-1 text-[13.5px] text-muted">
              {emailed
                ? `We also emailed a summary confirmation to ${ownerEmail}.`
                : 'Everything is saved and ready across your dashboard.'}
            </p>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {[
            { label: 'Tables created', value: summary.tablesCreated },
            { label: 'Dishes added', value: summary.dishesCreated },
            { label: 'Staff invited', value: summary.invitesCreated },
            { label: 'UPI ready', value: summary.upiConfigured ? 'Yes' : 'Later' },
          ].map((stat) => (
            <div key={stat.label} className="rounded-xl border border-line bg-paper/70 px-3.5 py-3">
              <p className="text-[11px] text-muted">{stat.label}</p>
              <p className="mt-1 text-[20px] font-semibold text-ink tabular-nums">{stat.value}</p>
            </div>
          ))}
        </div>

        <div className="mt-6 flex flex-wrap gap-2.5 border-t border-line pt-5">
          <Link href="/dashboard/floor" className="dg-btn dg-btn-primary dg-btn-sm">
            <LayoutGrid className="size-3.5" aria-hidden="true" />
            Open Floor Map
          </Link>
          <Link href="/dashboard/qr" className="dg-btn dg-btn-outline dg-btn-sm">
            <QrCode className="size-3.5" aria-hidden="true" />
            Print Table QRs
          </Link>
          <Link href="/dashboard/menu" className="dg-btn dg-btn-outline dg-btn-sm">
            <UtensilsCrossed className="size-3.5" aria-hidden="true" />
            View Menu
          </Link>
          <Link href="/dashboard" className="dg-btn dg-btn-outline dg-btn-sm">
            Dashboard Home
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className="grid gap-4">
      {welcome ? (
        <div className="flex flex-col gap-2 rounded-xl border border-line bg-white px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2.5">
            <Sparkles className="size-4 shrink-0 text-red" aria-hidden="true" />
            <p className="text-[13px] text-ink">
              <strong>Account created!</strong> Fill what you need below and we&apos;ll set up everything in one go — or skip and do it later.
            </p>
          </div>
          <Link href="/dashboard" className="shrink-0 text-[12.5px] font-semibold text-muted underline-offset-4 hover:text-ink hover:underline">
            Skip to Dashboard →
          </Link>
        </div>
      ) : null}

      {/* Section tabs */}
      <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto rounded-xl border border-line bg-white p-1.5">
        {TABS.map((t) => {
          const Icon = t.icon
          const active = tab === t.id
          const badge =
            t.id === 'tables'
              ? totalPlannedTables
              : t.id === 'menu'
                ? totalPlannedDishes
                : t.id === 'staff'
                  ? totalPlannedStaff
                  : 0
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={cn(
                'inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg px-3.5 text-[12.5px] font-medium transition-colors',
                active ? 'bg-ink text-white' : 'text-muted hover:bg-paper hover:text-ink',
              )}
            >
              <Icon className="size-3.5" aria-hidden="true" />
              {t.label}
              {badge > 0 ? (
                <span
                  className={cn(
                    'rounded-full px-1.5 py-0.5 text-[10.5px] font-semibold tabular-nums',
                    active ? 'bg-white/20 text-white' : 'bg-paper text-ink',
                  )}
                >
                  {badge}
                </span>
              ) : null}
            </button>
          )
        })}
      </div>

      {/* Main editor surface */}
      <div className="rounded-2xl border border-line bg-white p-5 sm:p-6">
        {tab === 'tables' ? (
          <div className="grid gap-4">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-[16px] font-semibold text-ink">Zones &amp; Tables</h2>
                <p className="text-[12.5px] text-muted">
                  Create seating areas and table ranges. Every table gets its own printable QR automatically.
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {['Terrace', 'Balcony', 'VIP'].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => addZone(preset, preset.slice(0, 1))}
                    className="rounded-lg border border-line bg-paper px-2.5 py-1.5 text-[11.5px] font-medium text-ink hover:border-ink/40"
                  >
                    + {preset}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => addZone()}
                  className="dg-btn dg-btn-outline dg-btn-sm"
                >
                  <Plus className="size-3.5" aria-hidden="true" />
                  Add zone
                </button>
              </div>
            </div>

            {zones.length === 0 ? (
              <p className="rounded-xl border border-dashed border-line bg-paper/50 px-4 py-6 text-center text-[13px] text-muted">
                {existingCounts.tables > 0
                  ? `You already have ${existingCounts.tables} tables. Click "+ Add zone" to create more.`
                  : 'No zones added yet. Click "+ Add zone" to create your dining areas.'}
              </p>
            ) : (
              <div className="grid gap-3">
                {zones.map((z) => (
                  <div
                    key={z.id}
                    className="grid gap-3 rounded-xl border border-line bg-paper/50 p-3.5 sm:grid-cols-12 sm:items-end"
                  >
                    <label className="block sm:col-span-3">
                      <span className="mb-1 block text-[11.5px] font-medium text-muted">Zone name</span>
                      <input
                        className="dg-input"
                        value={z.name}
                        onChange={(e) =>
                          setZones((prev) =>
                            prev.map((row) => (row.id === z.id ? { ...row, name: e.target.value } : row)),
                          )
                        }
                        placeholder="Main Dining"
                      />
                    </label>
                    <label className="block sm:col-span-2">
                      <span className="mb-1 block text-[11.5px] font-medium text-muted">Prefix</span>
                      <input
                        className="dg-input"
                        value={z.prefix}
                        onChange={(e) =>
                          setZones((prev) =>
                            prev.map((row) => (row.id === z.id ? { ...row, prefix: e.target.value } : row)),
                          )
                        }
                        placeholder="T"
                        maxLength={10}
                      />
                    </label>
                    <label className="block sm:col-span-1">
                      <span className="mb-1 block text-[11.5px] font-medium text-muted">From</span>
                      <input
                        type="number"
                        min={1}
                        max={500}
                        className="dg-input px-2.5"
                        value={z.start}
                        onChange={(e) =>
                          setZones((prev) =>
                            prev.map((row) =>
                              row.id === z.id ? { ...row, start: Number(e.target.value) } : row,
                            ),
                          )
                        }
                      />
                    </label>
                    <label className="block sm:col-span-1">
                      <span className="mb-1 block text-[11.5px] font-medium text-muted">To</span>
                      <input
                        type="number"
                        min={1}
                        max={500}
                        className="dg-input px-2.5"
                        value={z.end}
                        onChange={(e) =>
                          setZones((prev) =>
                            prev.map((row) =>
                              row.id === z.id ? { ...row, end: Number(e.target.value) } : row,
                            ),
                          )
                        }
                      />
                    </label>
                    <label className="block sm:col-span-1">
                      <span className="mb-1 block text-[11.5px] font-medium text-muted">Seats</span>
                      <input
                        type="number"
                        min={1}
                        max={24}
                        className="dg-input px-2.5"
                        value={z.seats}
                        onChange={(e) =>
                          setZones((prev) =>
                            prev.map((row) =>
                              row.id === z.id ? { ...row, seats: Number(e.target.value) } : row,
                            ),
                          )
                        }
                      />
                    </label>
                    <div className="sm:col-span-3">
                      <SelectMenu
                        label="Shape"
                        options={SHAPE_OPTIONS}
                        defaultValue={z.shape}
                        onChange={(val) =>
                          setZones((prev) =>
                            prev.map((row) =>
                              row.id === z.id ? { ...row, shape: val as ZoneDraft['shape'] } : row,
                            ),
                          )
                        }
                      />
                    </div>
                    <div className="flex justify-end sm:col-span-1">
                      <button
                        type="button"
                        onClick={() => setZones((prev) => prev.filter((row) => row.id !== z.id))}
                        className="inline-flex size-9 items-center justify-center rounded-lg border border-line bg-white text-muted hover:text-red"
                        title="Remove zone"
                      >
                        <Trash2 className="size-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : null}

        {tab === 'menu' ? (
          <div className="grid gap-4">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-[16px] font-semibold text-ink">Quick Menu</h2>
                <p className="text-[12.5px] text-muted">
                  Add your main categories and dishes. You can add photos, modifiers &amp; full details anytime later.
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { name: 'Mains', station: 'kitchen' as const },
                  { name: 'Breads', station: 'tandoor' as const },
                  { name: 'Beverages', station: 'bar' as const },
                  { name: 'Desserts', station: 'dessert' as const },
                ].map((preset) => (
                  <button
                    key={preset.name}
                    type="button"
                    onClick={() => addCategory(preset.name, preset.station)}
                    className="rounded-lg border border-line bg-paper px-2.5 py-1.5 text-[11.5px] font-medium text-ink hover:border-ink/40"
                  >
                    + {preset.name}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => addCategory()}
                  className="dg-btn dg-btn-outline dg-btn-sm"
                >
                  <Plus className="size-3.5" aria-hidden="true" />
                  Add category
                </button>
              </div>
            </div>

            {menuGroups.length === 0 ? (
              <p className="rounded-xl border border-dashed border-line bg-paper/50 px-4 py-6 text-center text-[13px] text-muted">
                {existingCounts.dishes > 0
                  ? `You already have ${existingCounts.dishes} dishes. Add a category above to quickly add more.`
                  : 'Click a quick category chip or "+ Add category" to start adding dishes.'}
              </p>
            ) : (
              <div className="grid gap-4">
                {menuGroups.map((group) => (
                  <div key={group.id} className="rounded-xl border border-line bg-paper/45 p-3.5">
                    <div className="grid gap-3 border-b border-line pb-3 sm:grid-cols-12 sm:items-end">
                      <label className="block sm:col-span-6">
                        <span className="mb-1 block text-[11.5px] font-medium text-muted">Category name</span>
                        <input
                          className="dg-input"
                          value={group.categoryName}
                          onChange={(e) =>
                            setMenuGroups((prev) =>
                              prev.map((g) =>
                                g.id === group.id ? { ...g, categoryName: e.target.value } : g,
                              ),
                            )
                          }
                          placeholder="e.g. Starters"
                        />
                      </label>
                      <div className="sm:col-span-5">
                        <SelectMenu
                          label="Prep counter"
                          options={STATION_OPTIONS}
                          defaultValue={group.station}
                          onChange={(val) =>
                            setMenuGroups((prev) =>
                              prev.map((g) =>
                                g.id === group.id
                                  ? { ...g, station: val as MenuGroupDraft['station'] }
                                  : g,
                              ),
                            )
                          }
                        />
                      </div>
                      <div className="flex justify-end sm:col-span-1">
                        <button
                          type="button"
                          onClick={() =>
                            setMenuGroups((prev) => prev.filter((g) => g.id !== group.id))
                          }
                          className="inline-flex size-9 items-center justify-center rounded-lg border border-line bg-white text-muted hover:text-red"
                          title="Remove category"
                        >
                          <Trash2 className="size-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    <div className="mt-3 grid gap-2.5">
                      {group.items.map((dish) => (
                        <div key={dish.id} className="grid gap-2 sm:grid-cols-12 sm:items-center">
                          <input
                            className="dg-input sm:col-span-4"
                            placeholder="Dish name"
                            value={dish.name}
                            onChange={(e) => updateDish(group.id, dish.id, { name: e.target.value })}
                          />
                          <input
                            className="dg-input sm:col-span-2"
                            type="number"
                            min={1}
                            placeholder="Price ₹"
                            value={dish.priceInr}
                            onChange={(e) =>
                              updateDish(group.id, dish.id, { priceInr: e.target.value })
                            }
                          />
                          <div className="sm:col-span-2">
                            <SelectMenu
                              options={DIET_OPTIONS}
                              defaultValue={dish.diet}
                              onChange={(val) =>
                                updateDish(group.id, dish.id, { diet: val as DishDraft['diet'] })
                              }
                            />
                          </div>
                          <input
                            className="dg-input sm:col-span-3"
                            placeholder="Short note (optional)"
                            value={dish.description}
                            onChange={(e) =>
                              updateDish(group.id, dish.id, { description: e.target.value })
                            }
                          />
                          <div className="flex justify-end sm:col-span-1">
                            <button
                              type="button"
                              onClick={() => removeDish(group.id, dish.id)}
                              className="inline-flex size-9 items-center justify-center rounded-lg border border-line bg-white text-muted hover:text-red"
                              title="Remove dish"
                            >
                              <Trash2 className="size-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                      ))}

                      <button
                        type="button"
                        onClick={() => addDish(group.id)}
                        className="mt-1 inline-flex w-fit items-center gap-1.5 text-[12px] font-semibold text-red hover:underline underline-offset-4"
                      >
                        <Plus className="size-3.5" aria-hidden="true" />
                        Add dish
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : null}

        {tab === 'staff' ? (
          <div className="grid gap-4">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-[16px] font-semibold text-ink">Invite your team (optional)</h2>
                <p className="text-[12.5px] text-muted">
                  Send email invites to managers, hosts, waiters, or kitchen staff. You can add PINs and shift schedules in My Staff later.
                </p>
              </div>
              <button type="button" onClick={addStaffRow} className="dg-btn dg-btn-outline dg-btn-sm">
                <Plus className="size-3.5" aria-hidden="true" />
                Add staff
              </button>
            </div>

            {staff.length === 0 ? (
              <p className="rounded-xl border border-dashed border-line bg-paper/50 px-4 py-6 text-center text-[13px] text-muted">
                Skip this if you&apos;re setting up solo, or click &quot;+ Add staff&quot; to invite your team now.
              </p>
            ) : (
              <div className="grid gap-2.5">
                {staff.map((row) => (
                  <div key={row.id} className="grid gap-2.5 sm:grid-cols-12 sm:items-center">
                    <input
                      type="email"
                      className="dg-input sm:col-span-7"
                      placeholder="staff@yourrestaurant.in"
                      value={row.email}
                      onChange={(e) =>
                        setStaff((prev) =>
                          prev.map((s) => (s.id === row.id ? { ...s, email: e.target.value } : s)),
                        )
                      }
                    />
                    <div className="sm:col-span-4">
                      <SelectMenu
                        options={ROLE_OPTIONS}
                        defaultValue={row.role}
                        onChange={(val) =>
                          setStaff((prev) =>
                            prev.map((s) =>
                              s.id === row.id ? { ...s, role: val as StaffDraft['role'] } : s,
                            ),
                          )
                        }
                      />
                    </div>
                    <div className="flex justify-end sm:col-span-1">
                      <button
                        type="button"
                        onClick={() => setStaff((prev) => prev.filter((s) => s.id !== row.id))}
                        className="inline-flex size-9 items-center justify-center rounded-lg border border-line bg-white text-muted hover:text-red"
                        title="Remove"
                      >
                        <Trash2 className="size-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : null}

        {tab === 'extras' ? (
          <div className="grid gap-6">
            <div>
              <h2 className="text-[16px] font-semibold text-ink">UPI Payments (optional)</h2>
              <p className="text-[12.5px] text-muted">
                Enter your merchant UPI ID to enable instant amount-specific payment QRs on tables. You can also upload an existing QR image later under Payments.
              </p>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1 block text-[11.5px] font-medium text-muted">Merchant UPI ID</span>
                  <input
                    className="dg-input"
                    value={upiId}
                    onChange={(e) => setUpiId(e.target.value)}
                    placeholder="yourrestaurant@icici"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-[11.5px] font-medium text-muted">Display name on payment</span>
                  <input
                    className="dg-input"
                    value={merchantName}
                    onChange={(e) => setMerchantName(e.target.value)}
                    placeholder={restaurantName}
                  />
                </label>
              </div>
            </div>

            <div className="border-t border-line pt-5">
              <h2 className="text-[16px] font-semibold text-ink">Links &amp; Business Info (optional)</h2>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1 block text-[11.5px] font-medium text-muted">Google review link</span>
                  <input
                    className="dg-input"
                    value={googleReviewUrl}
                    onChange={(e) => setGoogleReviewUrl(e.target.value)}
                    placeholder="https://g.page/r/..."
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-[11.5px] font-medium text-muted">Google Maps link</span>
                  <input
                    className="dg-input"
                    value={googleMapsUrl}
                    onChange={(e) => setGoogleMapsUrl(e.target.value)}
                    placeholder="https://maps.google.com/..."
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-[11.5px] font-medium text-muted">Instagram profile</span>
                  <input
                    className="dg-input"
                    value={instagram}
                    onChange={(e) => setInstagram(e.target.value)}
                    placeholder="https://instagram.com/..."
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-[11.5px] font-medium text-muted">GSTIN (for bills)</span>
                  <input
                    className="dg-input uppercase"
                    value={gstin}
                    onChange={(e) => setGstin(e.target.value)}
                    placeholder="27ABCDE1234F1Z5"
                    maxLength={20}
                  />
                </label>
                <label className="block sm:col-span-2">
                  <span className="mb-1 block text-[11.5px] font-medium text-muted">Operating hours</span>
                  <input
                    className="dg-input"
                    value={operatingHours}
                    onChange={(e) => setOperatingHours(e.target.value)}
                    placeholder="12:00–15:00, 19:00–23:00"
                  />
                </label>
              </div>
            </div>

            <div className="border-t border-line pt-5">
              <h2 className="text-[16px] font-semibold text-ink">Booking Hours</h2>
              <div className="mt-3 grid gap-3 sm:grid-cols-3">
                <SelectMenu
                  label="Slot spacing"
                  options={INTERVAL_OPTIONS}
                  defaultValue={slotInterval}
                  onChange={setSlotInterval}
                />
                <label className="block">
                  <span className="mb-1 block text-[11.5px] font-medium text-muted">Max guests / slot</span>
                  <input
                    type="number"
                    min={2}
                    max={500}
                    className="dg-input"
                    value={maxCovers}
                    onChange={(e) => setMaxCovers(e.target.value)}
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-[11.5px] font-medium text-muted">Max party size</span>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    className="dg-input"
                    value={maxParty}
                    onChange={(e) => setMaxParty(e.target.value)}
                  />
                </label>
              </div>
              <div className="mt-3 grid gap-3 sm:grid-cols-4">
                <label className="block">
                  <span className="mb-1 block text-[11.5px] font-medium text-muted">Lunch opens</span>
                  <input type="time" className="dg-input" value={lunchStart} onChange={(e) => setLunchStart(e.target.value)} />
                </label>
                <label className="block">
                  <span className="mb-1 block text-[11.5px] font-medium text-muted">Lunch closes</span>
                  <input type="time" className="dg-input" value={lunchEnd} onChange={(e) => setLunchEnd(e.target.value)} />
                </label>
                <label className="block">
                  <span className="mb-1 block text-[11.5px] font-medium text-muted">Dinner opens</span>
                  <input type="time" className="dg-input" value={dinnerStart} onChange={(e) => setDinnerStart(e.target.value)} />
                </label>
                <label className="block">
                  <span className="mb-1 block text-[11.5px] font-medium text-muted">Dinner closes</span>
                  <input type="time" className="dg-input" value={dinnerEnd} onChange={(e) => setDinnerEnd(e.target.value)} />
                </label>
              </div>
              <label className="mt-3 flex cursor-pointer items-center gap-2 text-[12.5px] text-ink">
                <input
                  type="checkbox"
                  checked={autoConfirm}
                  onChange={(e) => setAutoConfirm(e.target.checked)}
                  className="size-4 rounded border-line accent-ink"
                />
                Automatically confirm new table bookings
              </label>
            </div>
          </div>
        ) : null}
      </div>

      {/* Inline error */}
      {error ? (
        <p role="alert" className="text-[12.5px] font-medium text-red">
          {error}
        </p>
      ) : null}

      {/* Bottom sticky summary / launch bar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-line bg-white px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12.5px] text-muted">
          <span>
            <strong className="font-semibold text-ink tabular-nums">{totalPlannedTables}</strong> tables
          </span>
          <span>
            <strong className="font-semibold text-ink tabular-nums">{totalPlannedDishes}</strong> dishes
          </span>
          <span>
            <strong className="font-semibold text-ink tabular-nums">{totalPlannedStaff}</strong> staff invites
          </span>
          {phase === 'running' ? (
            <span className="inline-flex items-center gap-1.5 text-red">
              <Clock className="size-3.5" aria-hidden="true" />
              Setting up… ({elapsedSec}s)
            </span>
          ) : (
            <span className="text-[11.5px]">
              Confirmation email will be sent to <strong className="text-ink">{ownerEmail}</strong>
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <Link href="/dashboard" className="dg-btn dg-btn-outline dg-btn-sm">
            Finish later
          </Link>
          <button
            type="button"
            disabled={phase === 'running'}
            onClick={() => void runSetup()}
            className="dg-btn dg-btn-primary dg-btn-sm"
          >
            {phase === 'running' ? (
              <>
                <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                Setting up…
              </>
            ) : (
              'Complete Quick Setup'
            )}
          </button>
        </div>
      </div>
    </div>
  )
}
