'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  Check,
  CheckCircle2,
  Clock,
  LayoutGrid,
  ListChecks,
  Loader2,
  Mail,
  Pencil,
  Plus,
  QrCode,
  Send,
  Trash2,
  UtensilsCrossed,
  X,
} from 'lucide-react'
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

type StepKey =
  | 'tables'
  | 'menu'
  | 'order_flow'
  | 'upi'
  | 'staff'
  | 'bookings'
  | 'links'
  | 'review'

const STEP_ORDER: StepKey[] = [
  'tables',
  'menu',
  'order_flow',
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

const PREP_STAGES = [
  'Creating your zones, tables & unique table QRs…',
  'Setting up your menu categories & dishes…',
  'Saving order flow, UPI & booking timings…',
  'Preparing staff invites & sending your confirmation email…',
  'Putting the final touches on your dashboard…',
]

const ORDER_FLOW_LABELS: Record<OrderFlow, string> = {
  waiter_verified: 'Waiter verifies first',
  direct_to_kitchen: 'Direct to kitchen',
  waiter_only: 'Waiter-only ordering',
}

function uid() {
  return Math.random().toString(36).slice(2, 9)
}

function groupDishesByCategory(dishes: DishDraft[]) {
  const map = new Map<string, { categoryName: string; station: DishDraft['station']; items: Array<{ name: string; priceInr: number; diet: DishDraft['diet']; isJain: boolean }> }>()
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
  restaurantId,
  restaurantName,
  ownerEmail,
  open,
  onClose,
  onCompleted,
}: {
  restaurantId: string
  restaurantName: string
  ownerEmail: string
  open: boolean
  onClose: () => void
  onCompleted: () => void
}) {
  const router = useRouter()
  const scrollRef = useRef<HTMLDivElement>(null)
  const [stepIdx, setStepIdx] = useState(0)
  const [showCustom, setShowCustom] = useState(false)
  const [inlineError, setInlineError] = useState('')

  // Collected answers
  const [zones, setZones] = useState<ZoneDraft[]>([
    { id: uid(), name: 'Main Dining', prefix: 'T', start: 1, end: 8, seats: 4, shape: 'square' },
  ])
  const [tablesSkipped, setTablesSkipped] = useState(false)

  const [dishes, setDishes] = useState<DishDraft[]>([])
  const [menuLabel, setMenuLabel] = useState('Starter menu (6 dishes)')
  const [menuSkipped, setMenuSkipped] = useState(false)

  const [orderFlow, setOrderFlow] = useState<OrderFlow>('waiter_verified')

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
  const [bookingsLabel, setBookingsLabel] = useState('12–3 & 7–11 · 30 min slots · Auto-confirm')

  const [googleReviewUrl, setGoogleReviewUrl] = useState('')
  const [googleMapsUrl, setGoogleMapsUrl] = useState('')
  const [instagram, setInstagram] = useState('')
  const [gstin, setGstin] = useState('')
  const [linksSkipped, setLinksSkipped] = useState(true)

  // Execution state (10-15s calm staged progress + 30s background email fallback)
  const [phase, setPhase] = useState<'chat' | 'preparing' | 'background' | 'done'>('chat')
  const [prepStage, setPrepStage] = useState(0)
  const [elapsedSec, setElapsedSec] = useState(0)
  const [summary, setSummary] = useState<SetupSummary | null>(null)
  const [emailed, setEmailed] = useState(false)
  const [submitError, setSubmitError] = useState('')

  const currentStep = STEP_ORDER[stepIdx] ?? 'review'

  useEffect(() => {
    if (!open) return
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' })
  }, [open, stepIdx, showCustom, phase])

  // Escape closes when chatting
  useEffect(() => {
    if (!open || phase === 'preparing') return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, phase, onClose])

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

  function resetAllAnswers() {
    setStepIdx(0)
    setShowCustom(false)
    setInlineError('')
    setSubmitError('')
    setPhase('chat')
  }

  async function submitSetup() {
    setSubmitError('')
    setPhase('preparing')
    setPrepStage(0)
    setElapsedSec(0)

    const payload = {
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

    const startTime = Date.now()
    let movedToBackground = false
    let apiDone = false
    let apiResult: { ok?: boolean; error?: string; summary?: SetupSummary; emailed?: boolean } | null = null

    const progressTimer = window.setInterval(() => {
      const secs = Math.floor((Date.now() - startTime) / 1000)
      setElapsedSec(secs)
      setPrepStage(Math.min(PREP_STAGES.length - 1, Math.floor(secs / 2.4)))
      if (secs >= 30 && !apiDone && !movedToBackground) {
        movedToBackground = true
        setPhase('background')
        window.clearInterval(progressTimer)
      }
    }, 400)

    try {
      const res = await fetch('/api/quick-setup', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      })
      apiResult = (await res.json().catch(() => ({}))) as {
        ok?: boolean
        error?: string
        summary?: SetupSummary
        emailed?: boolean
      }
      apiDone = true

      if (!res.ok || !apiResult.ok || !apiResult.summary) {
        window.clearInterval(progressTimer)
        if (!movedToBackground) {
          setPhase('chat')
          setStepIdx(STEP_ORDER.indexOf('review'))
          setSubmitError(apiResult.error ?? 'Could not complete setup. Please try again.')
        }
        return
      }

      // Pace the preparing animation calmly (~12 seconds total) so the user sees every step clearly
      const elapsedMs = Date.now() - startTime
      const targetMinMs = 12_000
      if (!movedToBackground && elapsedMs < targetMinMs) {
        await new Promise((resolve) => window.setTimeout(resolve, targetMinMs - elapsedMs))
      }

      window.clearInterval(progressTimer)
      setPrepStage(PREP_STAGES.length - 1)
      setSummary(apiResult.summary)
      setEmailed(Boolean(apiResult.emailed))
      setPhase('done')
      try {
        sessionStorage.removeItem(`dg_qs_dismissed_${restaurantId}`)
      } catch {
        /* ignore */
      }
      onCompleted()
      toast.success('Quick setup complete!', 4000)
      router.refresh()
    } catch {
      window.clearInterval(progressTimer)
      if (!movedToBackground) {
        setPhase('chat')
        setStepIdx(STEP_ORDER.indexOf('review'))
        setSubmitError('Connection interrupted. Please check your internet and try again.')
      }
    }
  }

  const answerRows: Array<{ key: StepKey; label: string; value: string }> = [
    {
      key: 'tables',
      label: 'Tables & Zones',
      value: tablesSkipped
        ? 'Skipped'
        : `${formatTableTotal(zones)} tables across ${zones.filter((z) => z.name.trim()).length} zone(s)`,
    },
    {
      key: 'menu',
      label: 'Menu',
      value: menuSkipped ? 'Skipped' : menuLabel,
    },
    {
      key: 'order_flow',
      label: 'Order flow',
      value: ORDER_FLOW_LABELS[orderFlow],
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
          : `${staff.filter((s) => /^\S+@\S+\.\S+$/.test(s.email.trim())).length} team invite(s)`,
    },
    {
      key: 'bookings',
      label: 'Booking hours',
      value: bookingsLabel,
    },
    {
      key: 'links',
      label: 'Links & GSTIN',
      value:
        linksSkipped || (!googleReviewUrl.trim() && !googleMapsUrl.trim() && !instagram.trim() && !gstin.trim())
          ? 'Skipped'
          : [
              googleReviewUrl.trim() ? 'Review link' : '',
              googleMapsUrl.trim() ? 'Maps' : '',
              instagram.trim() ? 'Instagram' : '',
              gstin.trim() ? `GSTIN ${gstin.trim().toUpperCase()}` : '',
            ]
              .filter(Boolean)
              .join(' · '),
    },
  ]

  const completedSteps = Math.min(stepIdx, STEP_ORDER.length - 1)
  const progressPct =
    phase === 'done'
      ? 100
      : phase === 'preparing'
        ? Math.min(96, Math.round(((prepStage + 1) / PREP_STAGES.length) * 95))
        : Math.round(((completedSteps + 1) / STEP_ORDER.length) * 100)

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-end sm:p-5">
      {/* Subtle backdrop keeping dashboard visible on desktop */}
      <div
        className="fixed inset-0 bg-[#1a0d0c]/30 backdrop-blur-[2px] transition-opacity"
        onClick={() => {
          if (phase !== 'preparing') onClose()
        }}
        aria-hidden="true"
      />

      {/* Desktop floating right-side card / Mobile slide-up bottom sheet */}
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Quick Setup Assistant"
        className="dg-sheet-up relative z-10 flex h-[86dvh] w-full flex-col overflow-hidden rounded-t-[24px] border border-line bg-white shadow-2xl sm:h-[min(82dvh,670px)] sm:w-[440px] sm:rounded-2xl"
      >
        {/* Top bar */}
        <div className="shrink-0 border-b border-line bg-white px-4 py-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-line bg-paper text-ink">
                <ListChecks className="size-4" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-[13.5px] font-semibold text-ink">Quick Setup</p>
                <p className="truncate text-[11px] text-muted">
                  {phase === 'preparing'
                    ? 'Preparing your restaurant…'
                    : phase === 'done'
                      ? 'All set for service'
                      : phase === 'background'
                        ? 'Finishing in the background'
                        : `Question ${Math.min(stepIdx + 1, 7)} of 7 · ${restaurantName}`}
                </p>
              </div>
            </div>
            {phase !== 'preparing' ? (
              <button
                type="button"
                onClick={onClose}
                className="inline-flex size-8 shrink-0 items-center justify-center rounded-full border border-line bg-paper text-muted transition-colors hover:border-ink/40 hover:text-ink"
                aria-label="Close quick setup"
              >
                <X className="size-4" />
              </button>
            ) : null}
          </div>
          <div className="mt-2.5 h-1 w-full overflow-hidden rounded-full bg-paper">
            <div
              className="h-full rounded-full bg-red transition-all duration-500 ease-out"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        {/* Body */}
        <div ref={scrollRef} className="no-scrollbar flex-1 overflow-y-auto bg-paper/45 px-4 py-4">
          {phase === 'preparing' ? (
            <div className="flex h-full flex-col items-center justify-center px-3 text-center">
              <div className="flex size-14 items-center justify-center rounded-full border border-line bg-white text-red shadow-sm">
                <Loader2 className="size-6 animate-spin" aria-hidden="true" />
              </div>
              <h3 className="mt-5 font-display text-[24px] leading-tight text-ink">
                We&apos;re setting everything up
              </h3>
              <p className="mt-2 text-[13px] leading-relaxed text-muted">
                Please keep this window open for a few seconds. If it takes over 30 seconds, we&apos;ll email you once it&apos;s ready.
              </p>

              <div className="mt-5 w-full space-y-2 text-left">
                {PREP_STAGES.map((label, idx) => {
                  const done = idx < prepStage
                  const active = idx === prepStage
                  return (
                    <div
                      key={label}
                      className={cn(
                        'flex items-center gap-2.5 rounded-xl border px-3 py-2 text-[12px] transition-all',
                        done
                          ? 'border-[#1f6a32]/25 bg-white text-ink'
                          : active
                            ? 'border-red/35 bg-white font-medium text-ink'
                            : 'border-transparent bg-transparent text-muted/70',
                      )}
                    >
                      {done ? (
                        <CheckCircle2 className="size-4 shrink-0 text-[#1f6a32]" />
                      ) : active ? (
                        <Loader2 className="size-4 shrink-0 animate-spin text-red" />
                      ) : (
                        <span className="size-4 shrink-0 rounded-full border border-line" />
                      )}
                      <span>{label}</span>
                    </div>
                  )
                })}
              </div>

              <p className="mt-4 inline-flex items-center gap-1.5 text-[11.5px] text-muted">
                <Clock className="size-3.5" aria-hidden="true" />
                Working on it… {elapsedSec}s
              </p>
            </div>
          ) : phase === 'background' ? (
            <div className="flex h-full flex-col items-center justify-center px-4 text-center">
              <div className="flex size-12 items-center justify-center rounded-full border border-line bg-white text-red">
                <Mail className="size-5" aria-hidden="true" />
              </div>
              <h3 className="mt-4 font-display text-[24px] leading-tight text-ink">
                Still finishing in the background
              </h3>
              <p className="mt-2 text-[13px] leading-relaxed text-muted">
                It&apos;s taking a bit longer than 30 seconds. Feel free to explore your dashboard or close this tab — we&apos;ll email{' '}
                <strong className="text-ink">{ownerEmail}</strong> the moment everything is done.
              </p>
              <button type="button" onClick={onClose} className="dg-btn dg-btn-primary dg-btn-sm mt-5">
                Back to Dashboard
              </button>
            </div>
          ) : phase === 'done' && summary ? (
            <div className="space-y-4">
              <div className="rounded-2xl rounded-tl-sm border border-line bg-white p-4">
                <div className="flex items-center gap-2 text-[#1f6a32]">
                  <CheckCircle2 className="size-5" />
                  <p className="text-[14px] font-semibold">You&apos;re all set!</p>
                </div>
                <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted">
                  {emailed
                    ? `Everything for ${restaurantName} is live, and we sent a confirmation email to ${ownerEmail}.`
                    : `Everything for ${restaurantName} is saved and ready for service.`}
                </p>

                <div className="mt-3.5 grid grid-cols-2 gap-2">
                  {[
                    { label: 'Tables created', value: summary.tablesCreated },
                    { label: 'Dishes added', value: summary.dishesCreated },
                    { label: 'Staff invited', value: summary.invitesCreated },
                    { label: 'UPI ready', value: summary.upiConfigured ? 'Yes' : 'Later' },
                  ].map((item) => (
                    <div key={item.label} className="rounded-xl border border-line bg-paper/70 px-3 py-2">
                      <p className="text-[10.5px] text-muted">{item.label}</p>
                      <p className="mt-0.5 text-[17px] font-semibold text-ink tabular-nums">{item.value}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <Link
                  href="/dashboard/floor"
                  onClick={onClose}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-line bg-white px-3 py-2.5 text-[12px] font-semibold text-ink hover:border-ink/40"
                >
                  <LayoutGrid className="size-3.5 text-red" />
                  Floor Map
                </Link>
                <Link
                  href="/dashboard/qr"
                  onClick={onClose}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-line bg-white px-3 py-2.5 text-[12px] font-semibold text-ink hover:border-ink/40"
                >
                  <QrCode className="size-3.5 text-red" />
                  Print Table QRs
                </Link>
                <Link
                  href="/dashboard/menu"
                  onClick={onClose}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-line bg-white px-3 py-2.5 text-[12px] font-semibold text-ink hover:border-ink/40"
                >
                  <UtensilsCrossed className="size-3.5 text-red" />
                  Open Menu
                </Link>
                <button
                  type="button"
                  onClick={onClose}
                  className="flex items-center justify-center gap-1.5 rounded-xl bg-ink px-3 py-2.5 text-[12px] font-semibold text-white hover:opacity-90"
                >
                  Done
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {/* Answered history as WhatsApp-style bubbles */}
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

              {/* Active bot question card */}
              {currentStep === 'tables' ? (
                <div className="space-y-2.5">
                  <div className="max-w-[92%] rounded-2xl rounded-tl-sm border border-line bg-white px-3.5 py-3 text-[13px] leading-relaxed text-ink">
                    Hey! Let&apos;s set up <strong>{restaurantName}</strong> in under 2 minutes.
                    <br />
                    <span className="mt-1 block text-muted">
                      First — how many tables should we create? Every table gets its own printable QR automatically.
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-1.5 pl-1">
                    {[
                      { label: '8 tables · Main Dining', count: 8 },
                      { label: '12 tables · Main Dining', count: 12 },
                      { label: '16 tables · Main Dining', count: 16 },
                    ].map((preset) => (
                      <button
                        key={preset.count}
                        type="button"
                        onClick={() => {
                          setTablesSkipped(false)
                          setZones([
                            {
                              id: uid(),
                              name: 'Main Dining',
                              prefix: 'T',
                              start: 1,
                              end: preset.count,
                              seats: 4,
                              shape: 'square',
                            },
                          ])
                          advance()
                        }}
                        className="rounded-full border border-red/30 bg-white px-3 py-1.5 text-[12px] font-semibold text-red transition-colors hover:bg-red hover:text-white"
                      >
                        {preset.label}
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

              {currentStep === 'order_flow' ? (
                <div className="space-y-2.5">
                  <div className="max-w-[92%] rounded-2xl rounded-tl-sm border border-line bg-white px-3.5 py-3 text-[13px] leading-relaxed text-ink">
                    When a guest scans a table QR and orders, how should it go to your kitchen?
                  </div>
                  <div className="grid gap-1.5 pl-1">
                    {(
                      [
                        {
                          value: 'waiter_verified' as const,
                          title: 'Waiter verifies first (Recommended)',
                          desc: 'Waiter approves before kitchen starts cooking',
                        },
                        {
                          value: 'direct_to_kitchen' as const,
                          title: 'Direct to kitchen',
                          desc: 'Orders appear straight on the Kitchen screen',
                        },
                        {
                          value: 'waiter_only' as const,
                          title: 'Waiter-only ordering',
                          desc: 'Guests browse menu; waiters punch orders',
                        },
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
                          'rounded-xl border px-3.5 py-2.5 text-left transition-colors',
                          orderFlow === opt.value
                            ? 'border-red bg-white'
                            : 'border-line bg-white hover:border-ink/40',
                        )}
                      >
                        <p className="text-[12.5px] font-semibold text-ink">{opt.title}</p>
                        <p className="text-[11px] text-muted">{opt.desc}</p>
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}

              {currentStep === 'upi' ? (
                <div className="space-y-2.5">
                  <div className="max-w-[92%] rounded-2xl rounded-tl-sm border border-line bg-white px-3.5 py-3 text-[13px] leading-relaxed text-ink">
                    Add your merchant UPI ID so guests can pay directly at the table? (You can also upload your QR image later under Payments.)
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
                            const v = upiId.trim()
                            if (!/^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z][a-zA-Z0-9.\-]{1,64}$/.test(v)) {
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
                    Would you like to invite any staff members right now? (Waiters, kitchen, host, or manager)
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
                            const valid = staff.filter((x) => /^\S+@\S+\.\S+$/.test(x.email.trim()))
                            if (valid.length === 0) {
                              setInlineError('Enter at least one valid email, or tap Skip.')
                              return
                            }
                            setStaffSkipped(false)
                            advance()
                          }}
                          className="dg-btn dg-btn-primary dg-btn-sm"
                        >
                          <Send className="size-3" /> Save ({staff.filter((x) => /^\S+@\S+\.\S+$/.test(x.email.trim())).length})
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
                        setBookingsLabel('12–3 & 7–11 · 30 min slots · Auto-confirm')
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
                    Last one! Want to add your Google Review link, Maps, Instagram, or GSTIN for printed bills?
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
                      Add links / GSTIN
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
                <div className="space-y-3">
                  <div className="rounded-2xl border border-line bg-white p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[13.5px] font-semibold text-ink">Ready to launch your setup?</p>
                      <button
                        type="button"
                        onClick={resetAllAnswers}
                        className="text-[11.5px] font-medium text-muted underline-offset-2 hover:text-ink hover:underline"
                      >
                        Start over
                      </button>
                    </div>
                    <p className="mt-0.5 text-[11.5px] text-muted">
                      Check your answers below — tap any row to edit before submitting.
                    </p>

                    <div className="mt-3 divide-y divide-line rounded-xl border border-line">
                      {answerRows.map((row) => (
                        <button
                          key={row.key}
                          type="button"
                          onClick={() => goToStep(row.key)}
                          className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left transition-colors hover:bg-paper/60"
                        >
                          <span className="text-[12px] text-muted">{row.label}</span>
                          <span className="inline-flex min-w-0 items-center gap-1.5 text-[12px] font-semibold text-ink">
                            <span className="truncate">{row.value}</span>
                            <Check className="size-3 shrink-0 text-[#1f6a32]" />
                          </span>
                        </button>
                      ))}
                    </div>

                    {submitError ? (
                      <p role="alert" className="mt-2.5 text-[12px] font-medium text-red">
                        {submitError}
                      </p>
                    ) : null}

                    <button
                      type="button"
                      onClick={() => void submitSetup()}
                      className="dg-btn dg-btn-primary mt-3.5 w-full"
                    >
                      Submit &amp; Set Up My Restaurant
                    </button>
                    <p className="mt-2 text-center text-[11px] text-muted">
                      We&apos;ll also send a confirmation email to <strong className="text-ink">{ownerEmail}</strong>.
                    </p>
                  </div>
                </div>
              ) : null}

              {inlineError ? (
                <p role="alert" className="pl-1 text-[12px] font-medium text-red">
                  {inlineError}
                </p>
              ) : null}
            </div>
          )}
        </div>

        {/* Minimal footer navigation while stepping */}
        {phase === 'chat' && stepIdx > 0 && currentStep !== 'review' ? (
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
            <button
              type="button"
              onClick={onClose}
              className="font-medium text-muted hover:text-ink"
            >
              Finish later
            </button>
          </div>
        ) : null}
      </div>
    </div>
  )
}
