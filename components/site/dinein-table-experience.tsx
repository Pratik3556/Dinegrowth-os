'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import {
  Bell,
  CheckCircle2,
  Droplets,
  Lock,
  ReceiptText,
  Search,
  ShoppingBag,
  Sparkles,
  X,
} from 'lucide-react'
import type { PublicMenuCategory, PublicRestaurantView } from '@/lib/services/public'
import type { ModifierGroup, SelectedModifier } from '@/lib/db/schema'
import type { OrderFlowMode } from '@/lib/branding'
import { useOrdersRealtime } from '@/lib/hooks/use-orders-realtime'
import { formatInr } from '@/lib/format'
import { cn } from '@/lib/utils'

type MenuItemView = PublicMenuCategory['items'][number]

type CartEntry = {
  key: string
  item: MenuItemView
  quantity: number
  isJain: boolean
  selectedModifiers: SelectedModifier[]
}

function modifierKey(mods: SelectedModifier[], isJain: boolean): string {
  const sorted = [...mods]
    .sort((a, b) => `${a.group}:${a.option}`.localeCompare(`${b.group}:${b.option}`))
    .map((m) => `${m.group}=${m.option}`)
    .join('|')
  return `${sorted}::${isJain ? 'J' : 'R'}`
}

function unitPriceOf(entry: Pick<CartEntry, 'item' | 'selectedModifiers'>): number {
  return (
    entry.item.priceInr +
    entry.selectedModifiers.reduce((sum, m) => sum + (Number(m.priceInr) || 0), 0)
  )
}

type TrackedOrder = {
  orderNumber: string
  tableLabel: string
  status: string
  cancelledReason?: string | null
  sessionStatus?: string
  totalInr: number
  billTotalInr?: number
  items: Array<{
    name: string
    quantity: number
    isJain?: boolean
    selectedModifiers?: SelectedModifier[]
  }>
}

const ORDER_STEPS = [
  { key: 'pending_verification', label: 'Sent to waiter' },
  { key: 'sent_to_kitchen', label: 'Sent to kitchen' },
  { key: 'preparing', label: 'Preparing' },
  { key: 'ready', label: 'Ready' },
  { key: 'served', label: 'Served' },
]

function stepIndex(status: string): number {
  if (status === 'approved') return 1
  if (status === 'completed') return 5
  const idx = ORDER_STEPS.findIndex((s) => s.key === status)
  return idx >= 0 ? idx : 0
}

const DIET_COLOR: Record<string, string> = {
  veg: '#227a34',
  jain: '#227a34',
  egg: '#b37412',
  non_veg: '#9e1c20',
}

export type InitialActiveTableSession = {
  sessionId: string
  tableLabel: string
  guestName: string
  guestPhone: string
  sessionStatus: string
  billTotalInr: number
  orders: TrackedOrder[]
}

export function DineInTableExperience({
  restaurant,
  categories,
  tableLabel: initialTableLabel,
  tableZone,
  tableCode,
  tableSelectable = false,
  availableTables = [],
  initialPinVerified = false,
  initialActiveSession = null,
  orderFlow,
  gstPercent,
  serviceChargePercent,
  primaryColor,
  isDemo = false,
  demoPin,
}: {
  restaurant: PublicRestaurantView
  categories: PublicMenuCategory[]
  tableLabel: string
  tableZone: string
  tableCode: string
  tableSelectable?: boolean
  availableTables?: Array<{ label: string; zone: string }>
  initialPinVerified?: boolean
  initialActiveSession?: InitialActiveTableSession | null
  orderFlow: OrderFlowMode
  gstPercent: number
  serviceChargePercent: number
  primaryColor: string
  isDemo?: boolean
  demoPin?: string
}) {
  const router = useRouter()
  const [selectedTable, setSelectedTable] = useState(
    initialTableLabel || (tableSelectable && availableTables.length === 1 ? availableTables[0]!.label : ''),
  )
  const tableLabel = selectedTable.trim()
  const storageKey = `dg_dine_${restaurant.slug}_${tableSelectable ? 'general' : tableCode}`

  const [pinVerified, setPinVerified] = useState(initialPinVerified)
  const [heroExpanded, setHeroExpanded] = useState(!initialPinVerified)
  const [pinInput, setPinInput] = useState('')
  const [pinError, setPinError] = useState('')
  const [pinChecking, setPinChecking] = useState(false)

  const [activeCat, setActiveCat] = useState<string>(categories[0]?.id ?? 'all')
  const [search, setSearch] = useState('')
  const [dietFilter, setDietFilter] = useState<'all' | 'veg' | 'jain'>('all')

  const [cart, setCart] = useState<Record<string, CartEntry>>({})
  const [modModalItem, setModModalItem] = useState<MenuItemView | null>(null)
  const [modPicks, setModPicks] = useState<Record<string, string[]>>({})
  const [modJain, setModJain] = useState(false)
  const [modError, setModError] = useState('')
  const [checkoutOpen, setCheckoutOpen] = useState(false)
  const [guestName, setGuestName] = useState(initialActiveSession?.guestName ?? '')
  const [guestPhone, setGuestPhone] = useState(initialActiveSession?.guestPhone ?? '')
  const [notes, setNotes] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [orderError, setOrderError] = useState('')

  const [sessionOrders, setSessionOrders] = useState<TrackedOrder[]>(initialActiveSession?.orders ?? [])
  const [tracked, setTracked] = useState<TrackedOrder | null>(initialActiveSession?.orders[0] ?? null)
  const [trackOpen, setTrackOpen] = useState(false)
  const [billRequested, setBillRequested] = useState(initialActiveSession?.sessionStatus === 'bill_requested')
  const [pingMsg, setPingMsg] = useState('')
  const [sessionPaid, setSessionPaid] = useState(false)

  // Keep local state synchronized if server refreshes after PIN verification on an active table!
  useEffect(() => {
    if (!initialActiveSession) return
    if (initialActiveSession.guestName) setGuestName(initialActiveSession.guestName)
    if (initialActiveSession.guestPhone) setGuestPhone(initialActiveSession.guestPhone)
    if (initialActiveSession.sessionStatus === 'bill_requested') setBillRequested(true)
    if (initialActiveSession.orders.length > 0) {
      setSessionOrders(initialActiveSession.orders)
      setTracked(initialActiveSession.orders[0]!)
    }
  }, [initialActiveSession])

  // Redirect straight to review portal once bill is marked paid!
  useEffect(() => {
    if (!sessionPaid || isDemo) return
    const timer = window.setTimeout(() => {
      const reviewUrl = `/r/${restaurant.slug}/review${tableCode ? `?t=${encodeURIComponent(tableCode)}` : ''}`
      window.location.assign(reviewUrl)
    }, 1200)
    return () => window.clearTimeout(timer)
  }, [sessionPaid, isDemo, restaurant.slug, tableCode])

  // Restore active order from localStorage if guest reloads the page
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(storageKey)
      if (!saved) return
      const parsed = JSON.parse(saved) as { orderNumber?: string; guestName?: string; guestPhone?: string }
      if (parsed.guestName) setGuestName(parsed.guestName)
      if (parsed.guestPhone) setGuestPhone(parsed.guestPhone)
      if (parsed.orderNumber) {
        fetch(`/api/public/${restaurant.slug}/orders?order=${encodeURIComponent(parsed.orderNumber)}`, {
          cache: 'no-store',
        })
          .then((r) => (r.ok ? r.json() : null))
          .then((data: { ok?: boolean; order?: TrackedOrder } | null) => {
            if (data?.ok && data.order) {
              if (
                data.order.sessionStatus === 'closed' ||
                data.order.status === 'completed' ||
                data.order.status === 'cancelled'
              ) {
                window.localStorage.removeItem(storageKey)
              } else {
                setTracked(data.order)
                if (tableSelectable && data.order.tableLabel) setSelectedTable(data.order.tableLabel)
                if (data.order.sessionStatus === 'bill_requested') setBillRequested(true)
              }
            }
          })
          .catch(() => {})
      }
    } catch {
      /* ignore */
    }
  }, [restaurant.slug, storageKey])

  // Fetch latest tracked order state (called immediately on Neon Realtime push or 30s fallback)
  const fetchTrackedOrder = useCallback(async () => {
    if (!tracked?.orderNumber || sessionPaid || tracked.status === 'cancelled') return
    try {
      const res = await fetch(
        `/api/public/${restaurant.slug}/orders?order=${encodeURIComponent(tracked.orderNumber)}`,
        { cache: 'no-store' },
      )
      if (!res.ok) return
      const data = (await res.json()) as { ok?: boolean; order?: TrackedOrder }
      if (data.ok && data.order) {
        const latest = data.order
        setTracked(latest)
        setSessionOrders((prev) => {
          const exists = prev.some((o) => o.orderNumber === latest.orderNumber)
          return exists
            ? prev.map((o) => (o.orderNumber === latest.orderNumber ? latest : o))
            : [latest, ...prev]
        })
        if (latest.sessionStatus === 'bill_requested') setBillRequested(true)
        if (
          latest.sessionStatus === 'closed' ||
          latest.status === 'completed' ||
          latest.status === 'cancelled'
        ) {
          if (latest.status !== 'cancelled') setSessionPaid(true)
          try {
            window.localStorage.removeItem(storageKey)
          } catch {
            /* ignore */
          }
        }
      }
    } catch {
      /* ignore */
    }
  }, [restaurant.slug, storageKey, tracked?.orderNumber, tracked?.status, sessionPaid])

  useOrdersRealtime({
    signalEndpoint: `/api/public/${restaurant.slug}/live-signal`,
    initialVersion: 0,
    enabled: Boolean(tracked?.orderNumber && !sessionPaid && tracked?.status !== 'cancelled' && !isDemo),
    onVersionBump: () => {
      void fetchTrackedOrder()
    },
    onFallbackTick: () => {
      void fetchTrackedOrder()
    },
  })

  const cartLines = useMemo(() => Object.values(cart), [cart])
  const cartCount = useMemo(() => cartLines.reduce((s, l) => s + l.quantity, 0), [cartLines])
  const subtotalInr = useMemo(
    () => cartLines.reduce((s, l) => s + unitPriceOf(l) * l.quantity, 0),
    [cartLines],
  )
  const serviceChargeInr = Math.round((subtotalInr * serviceChargePercent) / 100)
  const gstInr = Math.round((subtotalInr * gstPercent) / 100)
  const totalInr = subtotalInr + serviceChargeInr + gstInr

  const visibleCategories = useMemo(() => {
    const q = search.trim().toLowerCase()
    return categories
      .filter((c) => activeCat === 'all' || q || c.id === activeCat)
      .map((cat) => ({
        ...cat,
        items: cat.items.filter((item) => {
          if (dietFilter === 'veg' && item.diet !== 'veg' && item.diet !== 'jain') return false
          if (dietFilter === 'jain' && !item.isJain && item.diet !== 'jain') return false
          if (!q) return true
          return (
            item.name.toLowerCase().includes(q) ||
            (item.description ?? '').toLowerCase().includes(q)
          )
        }),
      }))
      .filter((cat) => cat.items.length > 0)
  }, [categories, activeCat, dietFilter, search])

  function itemTotalInCart(itemId: string): number {
    return Object.values(cart)
      .filter((entry) => entry.item.id === itemId)
      .reduce((sum, entry) => sum + entry.quantity, 0)
  }

  function maxStockFor(item: MenuItemView): number {
    if (typeof item.stockRemaining === 'number' && item.stockRemaining >= 0) {
      return Math.min(20, item.stockRemaining)
    }
    return 20
  }

  function openModifierPicker(item: MenuItemView) {
    const initial: Record<string, string[]> = {}
    for (const grp of item.modifierGroups ?? []) {
      if (grp.required && !grp.multi && grp.options[0]) {
        initial[grp.name] = [grp.options[0].name]
      } else {
        initial[grp.name] = []
      }
    }
    setModPicks(initial)
    setModJain(false)
    setModError('')
    setModModalItem(item)
  }

  function toggleModifierOption(grp: ModifierGroup, optionName: string) {
    setModPicks((prev) => {
      const current = prev[grp.name] ?? []
      if (!grp.multi) {
        return { ...prev, [grp.name]: current.includes(optionName) && !grp.required ? [] : [optionName] }
      }
      return {
        ...prev,
        [grp.name]: current.includes(optionName)
          ? current.filter((n) => n !== optionName)
          : [...current, optionName],
      }
    })
  }

  function confirmModifierAdd() {
    if (!modModalItem) return
    const groups = modModalItem.modifierGroups ?? []
    const selected: SelectedModifier[] = []
    for (const grp of groups) {
      const chosen = modPicks[grp.name] ?? []
      if (grp.required && chosen.length === 0) {
        setModError(`Please select an option for "${grp.name}".`)
        return
      }
      for (const optName of chosen) {
        const opt = grp.options.find((o) => o.name === optName)
        if (opt) selected.push({ group: grp.name, option: opt.name, priceInr: opt.priceInr })
      }
    }
    const maxAllowed = maxStockFor(modModalItem)
    if (itemTotalInCart(modModalItem.id) >= maxAllowed) {
      setModError(`Only ${maxAllowed} available right now.`)
      return
    }
    const key = `${modModalItem.id}::${modifierKey(selected, modJain)}`
    setCart((prev) => {
      const existing = prev[key]
      return {
        ...prev,
        [key]: {
          key,
          item: modModalItem,
          quantity: (existing?.quantity ?? 0) + 1,
          isJain: modJain,
          selectedModifiers: selected,
        },
      }
    })
    setModModalItem(null)
    setModError('')
  }

  function updateEntryQty(entryKey: string, delta: number) {
    setCart((prev) => {
      const existing = prev[entryKey]
      if (!existing) return prev
      const nextQty = existing.quantity + delta
      if (nextQty <= 0) {
        const copy = { ...prev }
        delete copy[entryKey]
        return copy
      }
      const totalOther = Object.values(prev)
        .filter((e) => e.item.id === existing.item.id && e.key !== entryKey)
        .reduce((s, e) => s + e.quantity, 0)
      const cap = Math.max(0, maxStockFor(existing.item) - totalOther)
      if (nextQty > cap) return prev
      return {
        ...prev,
        [entryKey]: { ...existing, quantity: nextQty },
      }
    })
  }

  function updateQty(item: MenuItemView, delta: number) {
    const hasMods = Boolean(item.modifierGroups && item.modifierGroups.length > 0)
    if (delta > 0 && hasMods) {
      openModifierPicker(item)
      return
    }
    const plainKey = `${item.id}::${modifierKey([], false)}`
    setCart((prev) => {
      const existing = prev[plainKey]
      if (delta < 0 && !existing) {
        const anyEntry = Object.values(prev).find((e) => e.item.id === item.id)
        if (!anyEntry) return prev
        const nextQty = anyEntry.quantity - 1
        const copy = { ...prev }
        if (nextQty <= 0) delete copy[anyEntry.key]
        else copy[anyEntry.key] = { ...anyEntry, quantity: nextQty }
        return copy
      }
      const nextQty = (existing?.quantity ?? 0) + delta
      if (nextQty <= 0) {
        const copy = { ...prev }
        delete copy[plainKey]
        return copy
      }
      const totalOther = Object.values(prev)
        .filter((e) => e.item.id === item.id && e.key !== plainKey)
        .reduce((s, e) => s + e.quantity, 0)
      const cap = Math.max(0, maxStockFor(item) - totalOther)
      if (nextQty > cap) return prev
      return {
        ...prev,
        [plainKey]: {
          key: plainKey,
          item,
          quantity: nextQty,
          isJain: existing?.isJain ?? false,
          selectedModifiers: [],
        },
      }
    })
  }

  function toggleJain(itemId: string) {
    const plainKey = `${itemId}::${modifierKey([], false)}`
    const jainKey = `${itemId}::${modifierKey([], true)}`
    setCart((prev) => {
      const cur = prev[plainKey] ?? prev[jainKey]
      if (!cur) return prev
      const nextJain = !cur.isJain
      const targetKey = `${itemId}::${modifierKey(cur.selectedModifiers, nextJain)}`
      const copy = { ...prev }
      delete copy[cur.key]
      const mergeInto = copy[targetKey]
      copy[targetKey] = {
        ...cur,
        key: targetKey,
        isJain: nextJain,
        quantity: cur.quantity + (mergeInto?.quantity ?? 0),
      }
      return copy
    })
  }

  async function submitPin(e: React.FormEvent) {
    e.preventDefault()
    setPinError('')
    const digits = pinInput.replace(/\D/g, '')
    if (digits.length < 4) {
      setPinError('Enter the 4-digit dining PIN.')
      return
    }
    setPinChecking(true)
    try {
      const res = await fetch(`/api/public/${restaurant.slug}/verify-table-pin`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ pin: digits, tableCode }),
      })
      const data = (await res.json()) as { ok?: boolean; error?: string }
      if (!res.ok || !data.ok) {
        setPinError(data.error ?? 'Invalid dining PIN. Please ask your waiter, host, or manager.')
        return
      }
      // Smoothly transition cover & logo from full-screen PIN gate to overlapping hero banner!
      setPinVerified(true)
      requestAnimationFrame(() => {
        setHeroExpanded(false)
      })
      // Refresh server data so if this table has an active unpaid session, the guest & order history load immediately!
      if (!isDemo) router.refresh()
    } catch {
      setPinError('Network error. Please try again.')
    } finally {
      setPinChecking(false)
    }
  }

  async function placeOrder(e: React.FormEvent) {
    e.preventDefault()
    setOrderError('')
    if (tableSelectable && !tableLabel) {
      setOrderError('Please select or enter your table number.')
      return
    }
    if (guestName.trim().length < 2) {
      setOrderError('Please enter your name.')
      return
    }
    const phoneDigits = guestPhone.replace(/\D/g, '')
    if (phoneDigits.length < 10) {
      setOrderError('Please enter a valid 10-digit phone number.')
      return
    }
    if (cartLines.length === 0) {
      setOrderError('Add at least one item to your cart.')
      return
    }

    setSubmitting(true)
    try {
      const payloadLines = cartLines.map((l) => ({
        menuItemId: l.item.id,
        quantity: l.quantity,
        isJain: l.isJain,
        selectedModifiers: l.selectedModifiers,
      }))
      const idemKey = `qr_${tableLabel.replace(/\W+/g, '')}_${phoneDigits.slice(-4)}_${payloadLines.length}_${subtotalInr}_${Math.floor(Date.now() / 15_000)}`
      const res = await fetch(`/api/public/${restaurant.slug}/orders`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'idempotency-key': idemKey,
        },
        body: JSON.stringify({
          tableLabel,
          guestName: guestName.trim(),
          guestPhone: guestPhone.trim(),
          notes: notes.trim() || undefined,
          idempotencyKey: idemKey,
          items: payloadLines,
        }),
      })
      const data = (await res.json()) as { ok?: boolean; error?: string; requiresPin?: boolean; order?: TrackedOrder }
      if (!res.ok || !data.ok || !data.order) {
        if (data.requiresPin) {
          setPinVerified(false)
          setHeroExpanded(true)
          setCheckoutOpen(false)
          setPinError(data.error ?? 'Please verify today’s dining PIN.')
          return
        }
        setOrderError(data.error ?? 'Could not place order. Please try again.')
        return
      }

      const nextTracked: TrackedOrder = {
        orderNumber: data.order.orderNumber,
        tableLabel: data.order.tableLabel,
        status: data.order.status,
        sessionStatus: 'open',
        totalInr: data.order.totalInr,
        billTotalInr: data.order.totalInr,
        items: cartLines.map((l) => ({
          name: l.item.name,
          quantity: l.quantity,
          isJain: l.isJain,
          selectedModifiers: l.selectedModifiers,
        })),
      }
        setTracked(nextTracked)
        setSessionOrders((prev) => [nextTracked, ...prev.filter((o) => o.orderNumber !== nextTracked.orderNumber)])
      setSessionPaid(false)
      setBillRequested(false)
      setCart({})
      setNotes('')
      setCheckoutOpen(false)
      setTrackOpen(true)

      try {
        window.localStorage.setItem(
          storageKey,
          JSON.stringify({
            orderNumber: nextTracked.orderNumber,
            guestName: guestName.trim(),
            guestPhone: guestPhone.trim(),
          }),
        )
      } catch {
        /* ignore */
      }
    } catch {
      setOrderError('Network error. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  async function sendServicePing(type: 'call_waiter' | 'water' | 'bill') {
    setPingMsg('')
    const effectiveTable = tableLabel || tracked?.tableLabel || ''
    if (!effectiveTable) {
      setPingMsg('Place an order or select your table number first so staff know where to come.')
      setTimeout(() => setPingMsg(''), 4000)
      return
    }
    try {
      const res = await fetch(`/api/public/${restaurant.slug}/service-request`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ tableLabel: effectiveTable, type }),
      })
      if (res.ok) {
        if (type === 'bill') {
          setBillRequested(true)
          setPingMsg('Bill requested! Your waiter & host have been notified.')
        } else if (type === 'water') {
          setPingMsg('Water requested — coming right up!')
        } else {
          setPingMsg('Waiter notified — someone will be at your table shortly.')
        }
        setTimeout(() => setPingMsg(''), 4500)
      }
    } catch {
      /* ignore */
    }
  }

  const coverSrc = restaurant.coverImageUrl || '/images/example-cover.jpg'
  const logoSrc = restaurant.logoUrl

  return (
    <div className="min-h-[100dvh] bg-paper text-ink">
      {/* Subtle Demo Bar */}
      {isDemo ? (
        <div
          className="relative z-40 flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 px-4 py-1.5 text-center text-[11.5px] font-medium text-white"
          style={{ background: primaryColor }}
        >
          <span>
            <strong>Sandbox Demo</strong> · Table {tableLabel} ({tableZone}) · PIN:{' '}
            <code className="rounded bg-white/20 px-1.5 py-0.5 font-mono font-bold">{demoPin}</code>
          </span>
          <Link href="/signup" className="underline underline-offset-2 hover:text-white/90">
            Create your outlet →
          </Link>
        </div>
      ) : null}

      {/* ANIMATED COVER + LOGO HERO (Morphs from full-screen PIN gate to sleek top hero!) */}
      <header
        className={cn(
          'relative w-full overflow-hidden transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]',
          heroExpanded ? 'min-h-[100dvh] flex items-center justify-center px-5 py-10' : 'min-h-[240px] sm:min-h-[290px]',
        )}
      >
        {/* Background Cover Image */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={coverSrc}
          alt={restaurant.name}
          className={cn(
            'absolute inset-0 h-full w-full object-cover transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]',
            heroExpanded ? 'scale-105 blur-[2px]' : 'scale-100 blur-0',
          )}
        />
        <div
          className={cn(
            'absolute inset-0 transition-opacity duration-700',
            heroExpanded
              ? 'bg-gradient-to-b from-black/65 via-black/55 to-black/75'
              : 'bg-gradient-to-t from-black/80 via-black/40 to-black/25',
          )}
        />

        {/* PIN GATE CARD (Shown when not verified) */}
        {!pinVerified ? (
          <div className="relative z-10 w-full max-w-sm rounded-3xl border border-white/20 bg-white/95 p-7 text-center shadow-[0_24px_70px_rgba(0,0,0,0.35)] backdrop-blur-xl sm:p-8">
            <div className="mx-auto flex size-16 items-center justify-center overflow-hidden rounded-2xl border border-line bg-white shadow-md">
              {logoSrc ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img src={logoSrc} alt={restaurant.name} className="h-full w-full object-cover" />
              ) : (
                <span className="font-display text-[26px] font-bold text-ink">
                  {restaurant.name.slice(0, 1).toUpperCase()}
                </span>
              )}
            </div>

            <h1 className="mt-4 font-display text-[26px] leading-tight text-ink">
              {restaurant.name}
            </h1>
            <p className="mt-1 inline-flex items-center gap-1.5 rounded-full bg-paper px-3 py-1 font-mono text-[11.5px] font-semibold text-muted">
              {tableLabel ? `Table ${tableLabel}${tableZone ? ` · ${tableZone}` : ''}` : 'Dine-in Menu'}
            </p>

            <form onSubmit={submitPin} className="mt-6 grid gap-3.5 text-left">
              <div className="text-center">
                <p className="flex items-center justify-center gap-1.5 text-[13px] font-semibold text-ink">
                  <Lock className="size-3.5" style={{ color: primaryColor }} />
                  Enter 4-digit dining PIN
                </p>
                <p className="mt-1 text-[12px] leading-relaxed text-muted">
                  Ask your <strong>waiter, host, or manager</strong> at the table for today&apos;s PIN to unlock ordering.
                </p>
                {isDemo && demoPin ? (
                  <p className="mt-1.5 text-[11.5px] font-semibold" style={{ color: primaryColor }}>
                    Demo PIN: <span className="font-mono">{demoPin}</span>
                  </p>
                ) : null}
              </div>

              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={4}
                autoFocus
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="• • • •"
                className="dg-input py-3 text-center font-mono text-[26px] font-bold tracking-[0.55em] placeholder:tracking-[0.35em]"
                aria-label="4-digit dining PIN"
              />

              {pinError ? (
                <p role="alert" className="text-center text-[12.5px] font-medium text-red">
                  {pinError}
                </p>
              ) : null}

              <button
                type="submit"
                disabled={pinChecking || pinInput.length < 4}
                className="dg-btn w-full py-3 text-[14px] text-white"
                style={{ background: primaryColor }}
              >
                {pinChecking ? 'Verifying…' : 'Unlock Menu'}
              </button>
            </form>

            <Link
              href={`/r/${restaurant.slug}`}
              className="mt-4 inline-block text-[12px] font-medium text-muted underline underline-offset-4 hover:text-ink"
            >
              Browse menu without ordering
            </Link>
          </div>
        ) : (
          /* HERO DETAILS OVERLAPPING COVER (Shown smoothly after unlock!) */
          <div className="relative z-10 flex min-h-[240px] w-full flex-col justify-end px-5 pb-6 pt-12 sm:min-h-[290px] sm:px-8 lg:px-12 xl:px-16">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="flex items-end gap-4">
                <div className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl border-2 border-white bg-white shadow-lg sm:size-20">
                  {logoSrc ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img src={logoSrc} alt={restaurant.name} className="h-full w-full object-cover" />
                  ) : (
                    <span className="font-display text-[28px] font-bold text-ink">
                      {restaurant.name.slice(0, 1).toUpperCase()}
                    </span>
                  )}
                </div>
                <div className="text-white">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-2.5 py-0.5 font-mono text-[11px] font-semibold backdrop-blur-sm">
                    <CheckCircle2 className="size-3" />
                    {tableLabel ? `Table ${tableLabel}${tableZone ? ` · ${tableZone}` : ''}` : 'Dine-in · Verified'}
                  </span>
                  <h1 className="mt-1.5 font-display text-[28px] leading-tight text-white drop-shadow sm:text-[38px]">
                    {restaurant.name}
                  </h1>
                  <p className="mt-0.5 text-[13px] text-white/85">
                    {restaurant.cuisine}
                    {restaurant.operatingHours ? ` · ${restaurant.operatingHours}` : ''}
                  </p>
                </div>
              </div>

              {tracked ? (
                <button
                  type="button"
                  onClick={() => setTrackOpen(true)}
                  className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-[12.5px] font-semibold text-ink shadow-md hover:bg-paper"
                >
                  <Sparkles className="size-3.5" style={{ color: primaryColor }} />
                  Track {tracked.orderNumber}
                </button>
              ) : null}
            </div>
          </div>
        )}
      </header>

      {/* MENU SECTION ONLY (Shown after PIN verification!) */}
      {pinVerified ? (
        <main className="dg-enter w-full pb-32">
          {/* Sticky category + filter bar */}
          <div className="sticky top-0 z-20 border-b border-line bg-paper/95 backdrop-blur-md">
            <div className="flex w-full flex-col gap-3 px-5 py-3.5 sm:px-8 lg:px-12 xl:px-16">
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="relative min-w-[200px] flex-1 max-w-sm">
                  <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
                  <input
                    type="search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search dishes…"
                    className="dg-input py-2 pl-9 text-[13.5px]"
                  />
                </div>
                <div className="flex items-center gap-1.5">
                  {(['all', 'veg', 'jain'] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setDietFilter(f)}
                      className={cn(
                        'rounded-full border px-3 py-1 text-[12px] font-semibold capitalize transition-colors',
                        dietFilter === f
                          ? 'border-ink bg-ink text-white'
                          : 'border-line bg-white text-muted hover:text-ink',
                      )}
                    >
                      {f === 'all' ? 'All' : f}
                    </button>
                  ))}
                </div>
              </div>

              <div className="no-scrollbar flex gap-2 overflow-x-auto pb-0.5">
                <button
                  type="button"
                  onClick={() => setActiveCat('all')}
                  className={cn(
                    'shrink-0 rounded-full border px-3.5 py-1.5 text-[12.5px] font-semibold transition-colors',
                    activeCat === 'all'
                      ? 'border-transparent text-white'
                      : 'border-line bg-white text-muted hover:text-ink',
                  )}
                  style={activeCat === 'all' ? { background: primaryColor } : undefined}
                >
                  Full menu
                </button>
                {categories.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setActiveCat(cat.id)}
                    className={cn(
                      'shrink-0 rounded-full border px-3.5 py-1.5 text-[12.5px] font-semibold transition-colors',
                      activeCat === cat.id
                        ? 'border-transparent text-white'
                        : 'border-line bg-white text-muted hover:text-ink',
                    )}
                    style={activeCat === cat.id ? { background: primaryColor } : undefined}
                  >
                    {cat.name}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Active table notification bar */}
          {pingMsg ? (
            <div className="mx-5 mt-4 rounded-xl border border-[#cde0cc] bg-[#f3f8f2] px-4 py-2.5 text-[13px] font-medium text-[#224d28] sm:mx-8 lg:mx-12 xl:mx-16">
              {pingMsg}
            </div>
          ) : null}

          {sessionPaid ? (
            <div className="mx-5 mt-6 rounded-2xl border border-[#cde0cc] bg-[#f3f8f2] p-6 text-center sm:mx-8 lg:mx-12 xl:mx-16">
              <CheckCircle2 className="mx-auto size-8 text-[#224d28]" />
              <h2 className="mt-2 font-display text-[24px] text-[#224d28]">Bill paid — Thank you!</h2>
              <p className="mt-1 text-[13.5px] text-muted">
                Table {tableLabel} is now closed and ready for the next guest. We hope to welcome you back soon!
              </p>
              <button
                type="button"
                onClick={() => {
                  setSessionPaid(false)
                  setTracked(null)
                  setBillRequested(false)
                }}
                className="dg-btn dg-btn-outline dg-btn-sm mt-4"
              >
                Start a new order
              </button>
            </div>
          ) : null}

          {/* Menu Categories & Dishes */}
          <div className="grid gap-10 px-5 pt-7 sm:px-8 lg:px-12 xl:px-16">
            {visibleCategories.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-line py-12 text-center text-[14px] text-muted">
                No dishes match your filter.
              </p>
            ) : (
              visibleCategories.map((cat) => (
                <section key={cat.id}>
                  <div className="mb-4 border-b border-line pb-2">
                    <h2 className="font-display text-[26px] leading-tight text-ink">{cat.name}</h2>
                    {cat.description ? (
                      <p className="mt-1 text-[13.5px] text-muted">{cat.description}</p>
                    ) : null}
                  </div>
                  <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                    {cat.items.map((item) => {
                      const hasMods = Boolean(item.modifierGroups && item.modifierGroups.length > 0)
                      const itemQty = itemTotalInCart(item.id)
                      const plainCart = Object.values(cart).find((e) => e.item.id === item.id)
                      const lowStock =
                        item.isAvailable &&
                        typeof item.stockRemaining === 'number' &&
                        item.stockRemaining > 0 &&
                        item.stockRemaining <= 5
                      return (
                        <article
                          key={item.id}
                          className={cn(
                            'dg-card flex flex-col justify-between gap-4 p-5',
                            !item.isAvailable && 'opacity-60',
                          )}
                        >
                          <div>
                            <div className="flex items-start justify-between gap-3">
                              <div className="flex items-center gap-2">
                                <span
                                  className="inline-flex size-4 shrink-0 items-center justify-center rounded-[4px] border"
                                  style={{ borderColor: DIET_COLOR[item.diet] ?? '#227a34' }}
                                >
                                  <span
                                    className="size-2 rounded-full"
                                    style={{ background: DIET_COLOR[item.diet] ?? '#227a34' }}
                                  />
                                </span>
                                <h3 className="text-[16px] font-semibold leading-snug text-ink">
                                  {item.name}
                                </h3>
                              </div>
                              <span className="shrink-0 font-mono text-[15px] font-semibold text-ink tabular-nums">
                                {formatInr(item.priceInr)}
                              </span>
                            </div>

                            {item.description ? (
                              <p className="mt-2 text-[13px] leading-relaxed text-muted">
                                {item.description}
                              </p>
                            ) : null}

                            <div className="mt-2.5 flex flex-wrap gap-1.5">
                              {item.isSignature ? (
                                <span className="dg-chip bg-paper text-[10.5px]">Chef&apos;s pick</span>
                              ) : null}
                              {item.isJain ? (
                                <span className="rounded-full bg-[#eef2e9] px-2 py-0.5 text-[10.5px] font-semibold text-[#224d28]">
                                  Jain available
                                </span>
                              ) : null}
                              {hasMods ? (
                                <span className="rounded-full border border-line bg-paper px-2 py-0.5 text-[10.5px] font-medium text-muted">
                                  Customizable
                                </span>
                              ) : null}
                              {lowStock ? (
                                <span className="rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10.5px] font-semibold text-amber-800">
                                  Only {item.stockRemaining} left
                                </span>
                              ) : null}
                            </div>
                          </div>

                          <div className="flex items-center justify-between border-t border-line/70 pt-3">
                            {plainCart && !hasMods && item.isJain ? (
                              <label className="flex cursor-pointer items-center gap-1.5 text-[12px] font-medium text-[#224d28]">
                                <input
                                  type="checkbox"
                                  checked={plainCart.isJain}
                                  onChange={() => toggleJain(item.id)}
                                  className="size-3.5 accent-[#224d28]"
                                />
                                Make it Jain
                              </label>
                            ) : (
                              <span />
                            )}

                            {!item.isAvailable ? (
                              <span className="text-[12px] font-semibold text-muted">Sold out</span>
                            ) : orderFlow === 'waiter_only' ? (
                              <span className="text-[12px] text-muted">Order via server</span>
                            ) : itemQty > 0 ? (
                              <div
                                className="inline-flex items-center gap-3 rounded-full px-2 py-1 text-white"
                                style={{ background: primaryColor }}
                              >
                                <button
                                  type="button"
                                  onClick={() => updateQty(item, -1)}
                                  className="flex size-6 items-center justify-center rounded-full bg-white/15 font-bold hover:bg-white/25"
                                  aria-label={`Remove one ${item.name}`}
                                >
                                  −
                                </button>
                                <span className="min-w-4 text-center font-mono text-[13px] font-bold">
                                  {itemQty}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => updateQty(item, 1)}
                                  className="flex size-6 items-center justify-center rounded-full bg-white/15 font-bold hover:bg-white/25"
                                  aria-label={`Add one more ${item.name}`}
                                >
                                  +
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => updateQty(item, 1)}
                                className="rounded-full border px-4 py-1.5 text-[12.5px] font-semibold transition-colors hover:text-white"
                                style={{ borderColor: primaryColor, color: primaryColor }}
                                onMouseEnter={(e) => (e.currentTarget.style.background = primaryColor)}
                                onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                              >
                                {hasMods ? 'Customize +' : 'Add'}
                              </button>
                            )}
                          </div>
                        </article>
                      )
                    })}
                  </div>
                </section>
              ))
            )}
          </div>

          {/* Sticky Bottom Action Bar */}
          <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white/95 px-4 py-3 shadow-[0_-8px_30px_rgba(36,21,20,0.08)] backdrop-blur-md">
            <div className="flex w-full flex-wrap items-center justify-between gap-2.5 sm:px-4 lg:px-8">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => sendServicePing('call_waiter')}
                  className="inline-flex items-center gap-1.5 rounded-full border border-line bg-paper px-3 py-2 text-[12px] font-semibold hover:border-ink"
                >
                  <Bell className="size-3.5" />
                  Waiter
                </button>
                <button
                  type="button"
                  onClick={() => sendServicePing('water')}
                  className="inline-flex items-center gap-1.5 rounded-full border border-line bg-paper px-3 py-2 text-[12px] font-semibold hover:border-ink"
                >
                  <Droplets className="size-3.5" />
                  Water
                </button>
                {tracked ? (
                  <button
                    type="button"
                    disabled={billRequested}
                    onClick={() => sendServicePing('bill')}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-full border px-3 py-2 text-[12px] font-semibold',
                      billRequested
                        ? 'border-[#e6d6c3] bg-[#fbf7f2] text-[#7a4b1f]'
                        : 'border-line bg-paper hover:border-ink',
                    )}
                  >
                    <ReceiptText className="size-3.5" />
                    {billRequested ? 'Bill requested' : 'Request bill'}
                  </button>
                ) : null}
              </div>

              <div className="flex items-center gap-2">
                {cartCount > 0 ? (
                  <button
                    type="button"
                    onClick={() => setCheckoutOpen(true)}
                    className="inline-flex items-center gap-2.5 rounded-full px-5 py-2.5 text-[13.5px] font-semibold text-white shadow-sm"
                    style={{ background: primaryColor }}
                  >
                    <ShoppingBag className="size-4" />
                    Checkout ({cartCount}) · {formatInr(totalInr)}
                  </button>
                ) : tracked ? (
                  <button
                    type="button"
                    onClick={() => setTrackOpen(true)}
                    className={cn(
                      'inline-flex items-center gap-2 rounded-full border px-4 py-2 text-[13px] font-semibold text-white',
                      tracked.status === 'cancelled'
                        ? 'border-[#b42334] bg-[#b42334]'
                        : 'border-ink bg-ink',
                    )}
                  >
                    {tracked.status === 'cancelled'
                      ? 'Order cancelled · View reason'
                      : `Track order · ${formatInr(tracked.billTotalInr ?? tracked.totalInr)}`}
                  </button>
                ) : (
                  <span className="text-[12.5px] text-muted">Add dishes to order</span>
                )}
              </div>
            </div>
          </div>
        </main>
      ) : null}

      {/* Checkout Drawer (NO payment asked — name & phone required!) */}
      {checkoutOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1e100f]/45 p-4 backdrop-blur-[2px]">
          <form
            onSubmit={placeOrder}
            className="dg-card flex max-h-[88dvh] w-full max-w-lg flex-col overflow-hidden bg-white shadow-[0_24px_64px_rgba(30,16,15,0.22)]"
          >
            <div className="flex shrink-0 items-center justify-between border-b border-line px-5 py-4">
              <div>
                <p className="text-[10.5px] font-semibold uppercase tracking-[0.1em] text-muted">Checkout</p>
                <h2 className="font-display text-[24px] leading-tight">Confirm your order</h2>
                <p className="text-[12px] text-muted">
                  {tableLabel ? `Table ${tableLabel}${tableZone ? ` (${tableZone})` : ''}` : 'Enter your table number'} · Pay after dining — no online payment required.
                </p>
              </div>
              <button type="button" onClick={() => setCheckoutOpen(false)} className="text-muted hover:text-ink">
                <X className="size-5" />
              </button>
            </div>

            <div className="no-scrollbar flex-1 overflow-y-auto p-5 grid gap-4">
              <ul className="divide-y divide-[#efeae3] rounded-xl border border-line px-4">
                {cartLines.map((line) => (
                  <li key={line.key} className="flex items-center justify-between gap-3 py-3 text-[13.5px]">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold text-ink">
                        <span className="font-mono">{line.quantity}×</span> {line.item.name}
                      </p>
                      {line.selectedModifiers.length > 0 ? (
                        <p className="text-[11px] text-muted">
                          {line.selectedModifiers
                            .map((m) => (m.priceInr > 0 ? `${m.option} (+${formatInr(m.priceInr)})` : m.option))
                            .join(', ')}
                        </p>
                      ) : null}
                      {line.isJain ? <p className="text-[11px] font-semibold text-[#224d28]">Jain preparation</p> : null}
                    </div>
                    <div className="flex shrink-0 items-center gap-2.5">
                      <div className="inline-flex items-center gap-1.5 rounded-full border border-line bg-paper px-1.5 py-0.5 text-[12px]">
                        <button
                          type="button"
                          onClick={() => updateEntryQty(line.key, -1)}
                          className="size-5 rounded-full font-bold text-ink hover:bg-white"
                          aria-label={`Decrease ${line.item.name}`}
                        >
                          −
                        </button>
                        <span className="w-4 text-center font-mono font-semibold">{line.quantity}</span>
                        <button
                          type="button"
                          onClick={() => updateEntryQty(line.key, 1)}
                          className="size-5 rounded-full font-bold text-ink hover:bg-white"
                          aria-label={`Increase ${line.item.name}`}
                        >
                          +
                        </button>
                      </div>
                      <span className="font-mono font-semibold tabular-nums">
                        {formatInr(unitPriceOf(line) * line.quantity)}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>

              <div className="rounded-xl bg-paper p-4 text-[13px] grid gap-1.5">
                <div className="flex justify-between text-muted">
                  <span>Subtotal</span>
                  <span className="font-mono tabular-nums">{formatInr(subtotalInr)}</span>
                </div>
                {serviceChargeInr > 0 ? (
                  <div className="flex justify-between text-muted">
                    <span>Service charge ({serviceChargePercent}%)</span>
                    <span className="font-mono tabular-nums">{formatInr(serviceChargeInr)}</span>
                  </div>
                ) : null}
                {gstInr > 0 ? (
                  <div className="flex justify-between text-muted">
                    <span>GST ({gstPercent}%)</span>
                    <span className="font-mono tabular-nums">{formatInr(gstInr)}</span>
                  </div>
                ) : null}
                <div className="mt-1 flex justify-between border-t border-line pt-2 text-[15px] font-bold text-ink">
                  <span>Payable at table</span>
                  <span className="font-mono tabular-nums">{formatInr(totalInr)}</span>
                </div>
              </div>

              {tableSelectable ? (
                <label className="block">
                  <span className="mb-1 block text-[12px] font-semibold">Table number *</span>
                  {availableTables.length > 0 ? (
                    <select
                      className="dg-input font-mono"
                      required
                      value={selectedTable}
                      onChange={(e) => setSelectedTable(e.target.value)}
                    >
                      <option value="">Choose your table…</option>
                      {availableTables.map((t) => (
                        <option key={t.label} value={t.label}>
                          {t.label} {t.zone ? `— ${t.zone}` : ''}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      className="dg-input font-mono"
                      required
                      value={selectedTable}
                      onChange={(e) => setSelectedTable(e.target.value)}
                      placeholder="e.g. T1, A4"
                    />
                  )}
                </label>
              ) : null}

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1 block text-[12px] font-semibold">Your name *</span>
                  <input
                    className="dg-input"
                    required
                    value={guestName}
                    onChange={(e) => setGuestName(e.target.value)}
                    placeholder="Full name"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-[12px] font-semibold">Phone number *</span>
                  <input
                    type="tel"
                    inputMode="tel"
                    className="dg-input"
                    required
                    value={guestPhone}
                    onChange={(e) => setGuestPhone(e.target.value)}
                    placeholder="10-digit mobile"
                  />
                </label>
              </div>

              <label className="block">
                <span className="mb-1 block text-[12px] font-semibold">Kitchen note (optional)</span>
                <input
                  className="dg-input"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Less spicy, allergies, serve together…"
                />
              </label>

              {orderError ? (
                <p role="alert" className="text-[13px] font-medium text-red">
                  {orderError}
                </p>
              ) : null}
            </div>

            <div className="border-t border-line bg-paper/60 p-4">
              <button
                type="submit"
                disabled={submitting}
                className="dg-btn w-full py-3 text-[14px] text-white"
                style={{ background: primaryColor }}
              >
                {submitting ? 'Sending to waiter…' : `Place order · ${formatInr(totalInr)}`}
              </button>
              <p className="mt-2 text-center text-[11.5px] text-muted">
                No payment now — your table will be reserved and billed when you finish dining.
              </p>
            </div>
          </form>
        </div>
      ) : null}

      {/* Live Order Tracking & Table Bill Modal */}
      {trackOpen && tracked ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1e100f]/45 p-4 backdrop-blur-[2px]">
          <div className="dg-card flex max-h-[88dvh] w-full max-w-md flex-col overflow-hidden bg-white shadow-[0_24px_64px_rgba(30,16,15,0.22)]">
            <div className="flex shrink-0 items-center justify-between border-b border-line px-5 py-4">
              <div>
                <p className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.1em] text-muted">
                  Table {tracked.tableLabel} Reserved
                </p>
                <h2 className="font-display text-[24px] leading-tight">{tracked.orderNumber}</h2>
              </div>
              <button type="button" onClick={() => setTrackOpen(false)} className="text-muted hover:text-ink">
                <X className="size-5" />
              </button>
            </div>

            <div className="no-scrollbar grid gap-5 overflow-y-auto p-5">
              {tracked.status === 'cancelled' ? (
                <div className="grid gap-3 rounded-xl border border-[#e0b8bc] bg-[#fbf0f1] p-4 text-center">
                  <p className="text-[15px] font-bold text-[#9e1c20]">Order cancelled</p>
                  <p className="text-[13px] text-ink/85">
                    {tracked.cancelledReason
                      ? `Reason: ${tracked.cancelledReason}`
                      : 'This order was cancelled by the restaurant staff.'}
                  </p>
                  <p className="text-[12px] text-muted">
                    No charge applies for this cancelled order. Need help? Ask your waiter at Table {tracked.tableLabel}.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setTracked(null)
                      setBillRequested(false)
                      setTrackOpen(false)
                    }}
                    className="dg-btn dg-btn-primary mx-auto mt-1"
                  >
                    Place a new order
                  </button>
                </div>
              ) : (
                <>
                  {/* Stepper */}
                  <ol className="grid gap-2.5">
                    {ORDER_STEPS.map((st, idx) => {
                      const cur = stepIndex(tracked.status)
                      const done = idx <= cur
                      return (
                        <li key={st.key} className="flex items-center gap-3">
                          <span
                            className={cn(
                              'flex size-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold',
                              done ? 'text-white' : 'bg-stone text-muted',
                            )}
                            style={done ? { background: primaryColor } : undefined}
                          >
                            {done ? '✓' : idx + 1}
                          </span>
                          <span className={cn('text-[13.5px]', done ? 'font-semibold text-ink' : 'text-muted')}>
                            {st.label}
                          </span>
                        </li>
                      )
                    })}
                  </ol>

                  {/* Current Table Bill Summary */}
                  <div className="rounded-xl border border-line bg-paper p-4">
                    <div className="flex items-center justify-between text-[13px]">
                      <span className="font-semibold text-ink">Current table bill</span>
                      <span className="font-mono text-[16px] font-bold text-ink tabular-nums">
                        {formatInr(tracked.billTotalInr ?? tracked.totalInr)}
                      </span>
                    </div>
                    <p className="mt-1 text-[12px] text-muted">
                      {billRequested
                        ? 'Bill requested — your waiter or host will bring your bill shortly.'
                        : 'Tap Request bill when ready to pay. No online payment required.'}
                    </p>
                  </div>

                  {/* Full Order History for this active table session */}
                  {sessionOrders.length > 1 ? (
                    <div className="grid gap-1.5 border-t border-line pt-3">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
                        Table order history ({sessionOrders.length})
                      </p>
                      <div className="grid gap-1.5">
                        {sessionOrders.map((ord) => (
                          <button
                            key={ord.orderNumber}
                            type="button"
                            onClick={() => setTracked(ord)}
                            className={cn(
                              'flex items-center justify-between rounded-lg border px-3 py-2 text-left text-[12px]',
                              tracked.orderNumber === ord.orderNumber
                                ? 'border-ink bg-paper font-semibold text-ink'
                                : 'border-line bg-white text-muted hover:text-ink',
                            )}
                          >
                            <span className="font-mono">{ord.orderNumber}</span>
                            <span className="capitalize">
                              {ord.status.replaceAll('_', ' ')} · {formatInr(ord.totalInr)}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : null}
                </>
              )}

              {tracked.items.length > 0 ? (
                <ul className="divide-y divide-[#efeae3] text-[13px]">
                  {tracked.items.map((item, i) => (
                    <li key={`${item.name}-${i}`} className="py-1.5">
                      <div className="flex items-center justify-between">
                        <span>
                          <strong className="font-mono">{item.quantity}×</strong> {item.name}
                          {item.isJain ? ' (Jain)' : ''}
                        </span>
                      </div>
                      {item.selectedModifiers && item.selectedModifiers.length > 0 ? (
                        <p className="text-[11px] text-muted">
                          {item.selectedModifiers.map((m) => m.option).join(', ')}
                        </p>
                      ) : null}
                    </li>
                  ))}
                </ul>
              ) : null}

              <div className="grid gap-2">
                <button
                  type="button"
                  disabled={billRequested || sessionPaid}
                  onClick={() => sendServicePing('bill')}
                  className="dg-btn w-full text-white"
                  style={{ background: billRequested ? '#6f605b' : primaryColor }}
                >
                  <ReceiptText className="size-4" />
                  {billRequested ? 'Bill requested — staff notified' : 'Request bill'}
                </button>
                <button
                  type="button"
                  onClick={() => setTrackOpen(false)}
                  className="dg-btn dg-btn-outline w-full"
                >
                  Add more items
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {/* Modifier / Add-on Selection Modal */}
      {modModalItem ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1e100f]/45 p-4 backdrop-blur-[2px]">
          <div className="dg-card flex max-h-[85dvh] w-full max-w-md flex-col overflow-hidden bg-white shadow-[0_24px_64px_rgba(30,16,15,0.22)]">
            <div className="flex shrink-0 items-start justify-between gap-3 border-b border-line px-5 py-4">
              <div>
                <p className="text-[10.5px] font-semibold uppercase tracking-[0.1em] text-muted">Customize dish</p>
                <h2 className="font-display text-[22px] leading-tight text-ink">{modModalItem.name}</h2>
                <p className="mt-0.5 font-mono text-[12px] text-muted">Base {formatInr(modModalItem.priceInr)}</p>
              </div>
              <button
                type="button"
                onClick={() => setModModalItem(null)}
                className="text-muted hover:text-ink"
                aria-label="Close"
              >
                <X className="size-5" />
              </button>
            </div>

            <div className="no-scrollbar flex-1 overflow-y-auto p-5 grid gap-5">
              {(modModalItem.modifierGroups ?? []).map((grp) => {
                const chosen = modPicks[grp.name] ?? []
                return (
                  <fieldset key={grp.name} className="grid gap-2">
                    <div className="flex items-center justify-between gap-2">
                      <legend className="text-[13px] font-semibold text-ink">{grp.name}</legend>
                      <span className="rounded-full bg-paper px-2 py-0.5 text-[10.5px] font-medium text-muted">
                        {grp.required ? 'Required' : 'Optional'} · {grp.multi ? 'Choose any' : 'Choose 1'}
                      </span>
                    </div>
                    <div className="grid gap-1.5">
                      {grp.options.map((opt) => {
                        const checked = chosen.includes(opt.name)
                        return (
                          <label
                            key={opt.name}
                            className={cn(
                              'flex cursor-pointer items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-[13px] transition-colors',
                              checked ? 'border-ink bg-paper/70 font-medium text-ink' : 'border-line bg-white text-ink hover:border-ink/30',
                            )}
                          >
                            <span className="flex items-center gap-2.5">
                              <input
                                type={grp.multi ? 'checkbox' : 'radio'}
                                name={`mod-${grp.name}`}
                                checked={checked}
                                onChange={() => toggleModifierOption(grp, opt.name)}
                                className="size-4 accent-ink"
                              />
                              <span>{opt.name}</span>
                            </span>
                            <span className="font-mono text-[12px] text-muted">
                              {opt.priceInr > 0 ? `+${formatInr(opt.priceInr)}` : 'Included'}
                            </span>
                          </label>
                        )
                      })}
                    </div>
                  </fieldset>
                )
              })}

              {modModalItem.isJain ? (
                <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-[#cde0cc] bg-[#f3f8f2] px-3.5 py-2.5 text-[13px] font-medium text-[#224d28]">
                  <input
                    type="checkbox"
                    checked={modJain}
                    onChange={(e) => setModJain(e.target.checked)}
                    className="size-4 accent-[#224d28]"
                  />
                  Prepare as Jain (no onion/garlic)
                </label>
              ) : null}

              {modError ? <p className="text-[12.5px] font-medium text-red">{modError}</p> : null}
            </div>

            <div className="border-t border-line bg-paper/60 p-4">
              {(() => {
                const extra = (modModalItem.modifierGroups ?? []).reduce((sum, grp) => {
                  const chosen = modPicks[grp.name] ?? []
                  return (
                    sum +
                    chosen.reduce((gs, name) => {
                      const opt = grp.options.find((o) => o.name === name)
                      return gs + (opt?.priceInr ?? 0)
                    }, 0)
                  )
                }, 0)
                return (
                  <button
                    type="button"
                    onClick={confirmModifierAdd}
                    className="dg-btn w-full py-3 text-[14px] text-white"
                    style={{ background: primaryColor }}
                  >
                    Add to cart · {formatInr(modModalItem.priceInr + extra)}
                  </button>
                )
              })()}
            </div>
          </div>
        </div>
      ) : null}
      {sessionPaid && !isDemo ? (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs">
          <div className="dg-card w-full max-w-sm bg-white p-6 text-center shadow-2xl">
            <CheckCircle2 className="mx-auto size-10 text-[#1f6a32]" />
            <h2 className="mt-3 font-display text-[24px] text-ink">Bill paid — thank you!</h2>
            <p className="mt-1.5 text-[13px] text-muted">
              Taking you to share your feedback about {restaurant.name}…
            </p>
          </div>
        </div>
      ) : null}
    </div>
  )
}
