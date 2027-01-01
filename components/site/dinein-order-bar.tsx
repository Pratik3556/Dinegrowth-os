'use client'

import { useCallback, useMemo, useState } from 'react'
import { useOrdersRealtime } from '@/lib/hooks/use-orders-realtime'
import { Bell, CheckCircle2, KeyRound, Receipt, ShoppingBag, UtensilsCrossed, X } from 'lucide-react'
import { formatInr } from '@/lib/format'
import type { PublicMenuCategory } from '@/lib/services/public'
import type { SelectedModifier } from '@/lib/db/schema'
import type { OrderFlowMode } from '@/lib/branding'
import { cn } from '@/lib/utils'

const STATUS_COPY: Record<string, { label: string; step: number }> = {
  pending_verification: { label: 'Waiting for waiter to verify', step: 1 },
  approved: { label: 'Verified by waiter', step: 2 },
  sent_to_kitchen: { label: 'Sent to kitchen', step: 2 },
  preparing: { label: 'Preparing your dishes', step: 3 },
  ready: { label: 'Ready — on the way to your table!', step: 4 },
  served: { label: 'Served · Enjoy your meal!', step: 5 },
  completed: { label: 'Order completed', step: 5 },
  cancelled: { label: 'Order cancelled', step: 0 },
}

export function DineInOrderBar({
  slug,
  restaurantName,
  categories,
  initialTable,
  tableCode,
  pinRequired = true,
  initialPinVerified = false,
  autoOpenOrder = false,
  orderFlow,
  gstPercent,
  serviceChargePercent,
  requireTableNumber,
  requireGuestPhone,
}: {
  slug: string
  restaurantName: string
  categories: PublicMenuCategory[]
  initialTable?: string
  tableCode?: string
  pinRequired?: boolean
  initialPinVerified?: boolean
  autoOpenOrder?: boolean
  orderFlow: OrderFlowMode
  gstPercent: number
  serviceChargePercent: number
  requireTableNumber: boolean
  requireGuestPhone: boolean
}) {
  const [open, setOpen] = useState(Boolean(autoOpenOrder))
  const [pinVerified, setPinVerified] = useState(!pinRequired || initialPinVerified)
  const [pinInput, setPinInput] = useState('')
  const [pinError, setPinError] = useState('')
  const [pinChecking, setPinChecking] = useState(false)

  const [tableLabel, setTableLabel] = useState(initialTable ?? '')
  const [guestName, setGuestName] = useState('')
  const [guestPhone, setGuestPhone] = useState('')
  const [notes, setNotes] = useState('')
  const [cart, setCart] = useState<Record<string, { qty: number; jain: boolean; mods: SelectedModifier[] }>>({})
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [activeOrder, setActiveOrder] = useState<{
    orderNumber: string
    status: string
    cancelledReason?: string | null
    totalInr: number
    tableLabel: string
  } | null>(null)
  const [pingMsg, setPingMsg] = useState('')

  const allItems = useMemo(() => categories.flatMap((c) => c.items).filter((i) => i.isAvailable), [categories])
  const itemCount = Object.values(cart).reduce((s, l) => s + l.qty, 0)
  const subtotal = Object.entries(cart).reduce((sum, [id, line]) => {
    const item = allItems.find((m) => m.id === id)
    if (!item) return sum
    const extra = line.mods.reduce((ms, m) => ms + (m.priceInr || 0), 0)
    return sum + (item.priceInr + extra) * line.qty
  }, 0)
  const tax = Math.round((subtotal * gstPercent) / 100)
  const sc = Math.round((subtotal * serviceChargePercent) / 100)
  const total = subtotal + tax + sc

  const refreshTracked = useCallback(async () => {
    if (!activeOrder || ['completed', 'cancelled'].includes(activeOrder.status)) return
    try {
      const res = await fetch(`/api/public/${slug}/orders?order=${encodeURIComponent(activeOrder.orderNumber)}`, {
        cache: 'no-store',
      })
      if (!res.ok) return
      const data = (await res.json()) as {
        order?: {
          orderNumber: string
          status: string
          sessionStatus?: string
          cancelledReason?: string | null
          totalInr: number
          tableLabel: string
        }
      }
      if (data.order) {
        setActiveOrder(data.order)
        if (data.order.sessionStatus === 'closed' || data.order.status === 'completed') {
          window.setTimeout(() => {
            window.location.assign(`/r/${slug}/review${tableCode ? `?t=${encodeURIComponent(tableCode)}` : ''}`)
          }, 1200)
        }
      }
    } catch {
      /* ignore */
    }
  }, [activeOrder, slug, tableCode])

  useOrdersRealtime({
    signalEndpoint: `/api/public/${slug}/live-signal`,
    initialVersion: 0,
    enabled: Boolean(activeOrder && !['completed', 'cancelled'].includes(activeOrder.status)),
    onVersionBump: () => {
      void refreshTracked()
    },
    onFallbackTick: () => {
      void refreshTracked()
    },
  })

  async function submitPin(e: React.FormEvent) {
    e.preventDefault()
    setPinError('')
    const clean = pinInput.replace(/\D/g, '')
    if (clean.length !== 4) {
      setPinError('Enter the 4-digit PIN shared by your waiter, host, or manager.')
      return
    }
    setPinChecking(true)
    try {
      const res = await fetch(`/api/public/${slug}/verify-table-pin`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ pin: clean, tableCode: tableCode ?? tableLabel }),
      })
      const data = (await res.json()) as { ok?: boolean; error?: string }
      if (!res.ok || !data.ok) {
        setPinError(data.error ?? 'Incorrect PIN. Please ask your waiter, host, or manager.')
        return
      }
      setPinVerified(true)
      setPinInput('')
    } catch {
      setPinError('Network error. Please try again.')
    } finally {
      setPinChecking(false)
    }
  }

  async function placeOrder() {
    setError('')
    if (!pinVerified) {
      setOpen(true)
      return
    }
    const lines = Object.entries(cart)
      .filter(([, l]) => l.qty > 0)
      .map(([menuItemId, l]) => ({ menuItemId, quantity: l.qty, isJain: l.jain, selectedModifiers: l.mods }))
    if (requireTableNumber && !tableLabel.trim()) return setError('Enter your table number.')
    if (requireGuestPhone && guestPhone.replace(/\D/g, '').length < 10) return setError('Enter your 10-digit mobile number.')
    if (lines.length === 0) return setError('Add at least one dish.')

    setSubmitting(true)
    try {
      const idemKey = `bar_${tableLabel.trim().replace(/\W+/g, '')}_${lines.length}_${JSON.stringify(lines).length}_${Math.floor(Date.now() / 15_000)}`
      const res = await fetch(`/api/public/${slug}/orders`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'idempotency-key': idemKey,
        },
        body: JSON.stringify({
          tableLabel: tableLabel.trim(),
          guestName: guestName.trim() || undefined,
          guestPhone: guestPhone.trim() || undefined,
          notes: notes.trim() || undefined,
          idempotencyKey: idemKey,
          items: lines,
        }),
      })
      const data = (await res.json()) as {
        ok?: boolean
        error?: string
        requiresPin?: boolean
        order?: { orderNumber: string; status: string; totalInr: number; tableLabel: string }
      }
      if (data.requiresPin) {
        setPinVerified(false)
        setPinError(data.error ?? 'Please enter today’s dining PIN.')
        return
      }
      if (!res.ok || !data.ok || !data.order) {
        setError(data.error ?? 'Could not place order.')
        return
      }
      setActiveOrder(data.order)
      setCart({})
      setNotes('')
    } finally {
      setSubmitting(false)
    }
  }

  async function pingWaiter(type: 'call_waiter' | 'water' | 'bill') {
    if (!tableLabel.trim()) {
      setOpen(true)
      setError('Enter your table number first.')
      return
    }
    const res = await fetch(`/api/public/${slug}/service-request`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ tableLabel: tableLabel.trim(), type }),
    })
    if (res.ok) {
      setPingMsg(type === 'bill' ? 'Bill requested — waiter notified.' : 'Waiter notified!')
      setTimeout(() => setPingMsg(''), 4000)
    }
  }

  if (orderFlow === 'waiter_only') return null

  return (
    <>
      {/* Single clean floating pill bar */}
      <div className="fixed bottom-4 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2 rounded-full border border-line bg-white/95 p-1.5 shadow-[0_14px_38px_rgba(36,21,20,0.18)] backdrop-blur-md">
        {tableLabel ? (
          <span className="hidden rounded-full bg-paper px-3 py-1.5 font-mono text-[11.5px] font-semibold text-ink sm:inline">
            Table {tableLabel}
          </span>
        ) : null}
        <button
          type="button"
          onClick={() => pingWaiter('call_waiter')}
          className="inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-[12.5px] font-semibold text-ink hover:bg-paper"
          title="Call waiter"
        >
          <Bell className="size-3.5 text-red" />
          <span className="hidden sm:inline">Call waiter</span>
        </button>
        <button
          type="button"
          onClick={() => pingWaiter('bill')}
          className="inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-[12.5px] font-semibold text-ink hover:bg-paper"
          title="Ask for bill"
        >
          <Receipt className="size-3.5 text-muted" />
          <span className="hidden sm:inline">Bill</span>
        </button>
        <button type="button" onClick={() => setOpen(true)} className="dg-btn dg-btn-primary dg-btn-sm">
          {!pinVerified ? <KeyRound className="size-3.5" /> : <ShoppingBag className="size-3.5" />}
          {!pinVerified
            ? 'Enter PIN to order'
            : activeOrder && itemCount === 0
              ? 'Track order'
              : itemCount > 0
                ? `Order (${itemCount}) · ${formatInr(total)}`
                : 'Order dine-in'}
        </button>
      </div>

      {pingMsg ? (
        <div className="fixed bottom-20 left-1/2 z-40 -translate-x-1/2 rounded-full bg-ink px-4 py-2 text-[12.5px] font-medium text-white shadow-lg">
          {pingMsg}
        </div>
      ) : null}

      {open ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1e100f]/45 p-4 backdrop-blur-[2px]">
          <div className="dg-card flex max-h-[88dvh] w-full max-w-lg flex-col overflow-hidden bg-white shadow-[0_24px_64px_rgba(30,16,15,0.22)]">
            <div className="flex items-center justify-between border-b border-line px-5 py-4">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted">
                  {restaurantName}
                  {tableLabel ? ` · Table ${tableLabel}` : ''}
                </p>
                <h2 className="font-display text-[24px] leading-tight">
                  {!pinVerified
                    ? 'Verify your table'
                    : activeOrder && itemCount === 0
                      ? `Order ${activeOrder.orderNumber}`
                      : 'Dine-in order'}
                </h2>
              </div>
              <button type="button" onClick={() => setOpen(false)} className="text-muted hover:text-ink">
                <X className="size-5" />
              </button>
            </div>

            {!pinVerified ? (
              <form onSubmit={submitPin} className="grid gap-4 p-6">
                <div className="rounded-2xl border border-line bg-paper p-4">
                  <p className="flex items-center gap-2 text-[13.5px] font-semibold text-ink">
                    <KeyRound className="size-4 text-red" />
                    Ask your waiter, host, or manager for the dining PIN
                  </p>
                  <p className="mt-1.5 text-[13px] leading-relaxed text-muted">
                    To protect tables from accidental or outside orders, please enter today&apos;s
                    4-digit PIN displayed with our staff before placing your dine-in order. You can
                    still browse the full menu anytime.
                  </p>
                </div>

                <label className="block">
                  <span className="mb-1.5 block text-[13px] font-semibold">4-digit dining PIN</span>
                  <input
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={4}
                    value={pinInput}
                    onChange={(e) => setPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    placeholder="••••"
                    className="dg-input text-center font-mono text-[28px] tracking-[0.45em]"
                    autoFocus
                  />
                </label>

                {pinError ? (
                  <p role="alert" className="rounded-xl border border-pink-line bg-pink px-3.5 py-2.5 text-[13px] font-medium text-ink">
                    {pinError}
                  </p>
                ) : null}

                <button
                  type="submit"
                  disabled={pinChecking || pinInput.length !== 4}
                  className="dg-btn dg-btn-primary w-full"
                >
                  {pinChecking ? 'Verifying…' : 'Verify & unlock ordering'}
                </button>
              </form>
            ) : (
              <>
                <div className="grid flex-1 gap-4 overflow-y-auto p-5">
                  {activeOrder ? (
                    activeOrder.status === 'cancelled' ? (
                      <div className="rounded-2xl border border-[#e0b8bc] bg-[#fbf0f1] p-4">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[13px] font-semibold text-[#9e1c20]">
                            Order cancelled
                          </span>
                          <span className="font-mono text-[12px] text-muted">Table {activeOrder.tableLabel}</span>
                        </div>
                        <p className="mt-1.5 text-[12.5px] text-ink/85">
                          {activeOrder.cancelledReason
                            ? `Reason: ${activeOrder.cancelledReason}`
                            : 'This order was cancelled by the staff.'}
                        </p>
                        <div className="mt-2.5 flex items-center justify-between">
                          <span className="text-[11.5px] text-muted">
                            Ref <strong className="font-mono text-ink">{activeOrder.orderNumber}</strong>
                          </span>
                          <button
                            type="button"
                            onClick={() => setActiveOrder(null)}
                            className="text-[12px] font-semibold text-[#9e1c20] underline underline-offset-2"
                          >
                            Dismiss
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="rounded-2xl border border-[#cde0cc] bg-[#f3f8f2] p-4">
                        <div className="flex items-center justify-between">
                          <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#224d28]">
                            <CheckCircle2 className="size-4" />
                            {STATUS_COPY[activeOrder.status]?.label ?? activeOrder.status}
                          </span>
                          <span className="font-mono text-[12px] text-muted">Table {activeOrder.tableLabel}</span>
                        </div>
                        <div className="mt-3 flex gap-1">
                          {[1, 2, 3, 4].map((step) => (
                            <span
                              key={step}
                              className={cn(
                                'h-1.5 flex-1 rounded-full',
                                (STATUS_COPY[activeOrder.status]?.step ?? 0) >= step ? 'bg-[#224d28]' : 'bg-white',
                              )}
                            />
                          ))}
                        </div>
                        <p className="mt-2.5 text-[12px] text-muted">
                          Ref <span className="font-mono font-semibold text-ink">{activeOrder.orderNumber}</span> · Total{' '}
                          <span className="font-mono font-semibold text-ink">{formatInr(activeOrder.totalInr)}</span>
                        </p>
                      </div>
                    )
                  ) : null}

                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="block">
                      <span className="mb-1 block text-[12px] font-semibold">Table {requireTableNumber ? '*' : ''}</span>
                      <input
                        className="dg-input font-mono"
                        value={tableLabel}
                        onChange={(e) => setTableLabel(e.target.value)}
                        readOnly={Boolean(tableCode)}
                        placeholder="e.g. T4"
                      />
                    </label>
                    <label className="block">
                      <span className="mb-1 block text-[12px] font-semibold">Your name (optional)</span>
                      <input className="dg-input" value={guestName} onChange={(e) => setGuestName(e.target.value)} placeholder="Name" />
                    </label>
                    {requireGuestPhone ? (
                      <label className="block sm:col-span-2">
                        <span className="mb-1 block text-[12px] font-semibold">Mobile (+91) *</span>
                        <input className="dg-input" inputMode="tel" value={guestPhone} onChange={(e) => setGuestPhone(e.target.value)} placeholder="98450 12345" />
                      </label>
                    ) : null}
                  </div>

                  <div className="grid gap-2">
                    <p className="flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-[0.06em] text-muted">
                      <UtensilsCrossed className="size-3.5" />
                      Select dishes
                    </p>
                    {allItems.map((item) => {
                      const line = cart[item.id] ?? { qty: 0, jain: false, mods: [] }
                      const maxQty = typeof item.stockRemaining === 'number' && item.stockRemaining > 0 ? item.stockRemaining : 30
                      return (
                        <div key={item.id} className="rounded-xl border border-line bg-paper/40 p-3">
                          <div className="flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <p className="truncate text-[13.5px] font-semibold">{item.name}</p>
                              <p className="font-mono text-[12px] text-muted">
                                {formatInr(item.priceInr)}
                                {typeof item.stockRemaining === 'number' && item.stockRemaining <= 5 ? (
                                  <span className="ml-2 font-sans text-[10.5px] font-semibold text-amber-700">
                                    Only {item.stockRemaining} left
                                  </span>
                                ) : null}
                              </p>
                            </div>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => setCart((c) => ({ ...c, [item.id]: { ...line, qty: Math.max(0, line.qty - 1) } }))}
                                className="size-7 rounded-full border border-line bg-white font-bold"
                              >
                                −
                              </button>
                              <span className="w-4 text-center font-mono text-[13px]">{line.qty}</span>
                              <button
                                type="button"
                                onClick={() => setCart((c) => ({ ...c, [item.id]: { ...line, qty: Math.min(maxQty, line.qty + 1) } }))}
                                className="size-7 rounded-full border border-line bg-white font-bold"
                              >
                                +
                              </button>
                            </div>
                          </div>
                          {line.qty > 0 && item.modifierGroups && item.modifierGroups.length > 0 ? (
                            <div className="mt-2 grid gap-2 border-t border-line/60 pt-2">
                              {item.modifierGroups.map((grp) => (
                                <div key={grp.name} className="grid gap-1">
                                  <p className="text-[11px] font-semibold text-muted">
                                    {grp.name} {grp.required ? '*' : ''}
                                  </p>
                                  <div className="flex flex-wrap gap-1">
                                    {grp.options.map((opt) => {
                                      const active = line.mods.some((m) => m.group === grp.name && m.option === opt.name)
                                      return (
                                        <button
                                          key={opt.name}
                                          type="button"
                                          onClick={() => {
                                            setCart((c) => {
                                              const prev = c[item.id] ?? line
                                              let nextMods = prev.mods
                                              if (grp.multi) {
                                                nextMods = active
                                                  ? prev.mods.filter((m) => !(m.group === grp.name && m.option === opt.name))
                                                  : [...prev.mods, { group: grp.name, option: opt.name, priceInr: opt.priceInr }]
                                              } else {
                                                const without = prev.mods.filter((m) => m.group !== grp.name)
                                                nextMods = active && !grp.required
                                                  ? without
                                                  : [...without, { group: grp.name, option: opt.name, priceInr: opt.priceInr }]
                                              }
                                              return { ...c, [item.id]: { ...prev, mods: nextMods } }
                                            })
                                          }}
                                          className={cn(
                                            'rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors',
                                            active ? 'border-ink bg-ink text-white' : 'border-line bg-white text-ink hover:border-ink/40',
                                          )}
                                        >
                                          {opt.name}
                                          {opt.priceInr > 0 ? ` +${formatInr(opt.priceInr)}` : ''}
                                        </button>
                                      )
                                    })}
                                  </div>
                                </div>
                              ))}
                            </div>
                          ) : null}
                          {line.qty > 0 && item.isJain ? (
                            <label className="mt-2 inline-flex cursor-pointer items-center gap-1.5 text-[12px] text-muted">
                              <input
                                type="checkbox"
                                checked={line.jain}
                                onChange={(e) => setCart((c) => ({ ...c, [item.id]: { ...line, jain: e.target.checked } }))}
                                className="size-3.5 accent-[#224d28]"
                              />
                              Prepare as Jain (no onion/garlic)
                            </label>
                          ) : null}
                        </div>
                      )
                    })}
                  </div>

                  <label className="block">
                    <span className="mb-1 block text-[12px] font-semibold">Cooking notes (optional)</span>
                    <input className="dg-input" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Less spicy, allergies, serve together…" />
                  </label>

                  {error ? <p className="text-[13px] font-medium text-red">{error}</p> : null}
                </div>

                <div className="border-t border-line bg-paper/60 px-5 py-4">
                  {itemCount > 0 ? (
                    <div className="mb-3 space-y-1 text-[12.5px]">
                      <div className="flex justify-between text-muted">
                        <span>Subtotal</span>
                        <span className="font-mono">{formatInr(subtotal)}</span>
                      </div>
                      {tax > 0 ? (
                        <div className="flex justify-between text-muted">
                          <span>GST ({gstPercent}%)</span>
                          <span className="font-mono">{formatInr(tax)}</span>
                        </div>
                      ) : null}
                      {sc > 0 ? (
                        <div className="flex justify-between text-muted">
                          <span>Service charge ({serviceChargePercent}%)</span>
                          <span className="font-mono">{formatInr(sc)}</span>
                        </div>
                      ) : null}
                      <div className="flex justify-between pt-1 text-[14.5px] font-bold">
                        <span>Total</span>
                        <span className="font-mono">{formatInr(total)}</span>
                      </div>
                    </div>
                  ) : null}
                  <button type="button" disabled={submitting || itemCount === 0} onClick={placeOrder} className="dg-btn dg-btn-primary w-full">
                    {submitting
                      ? 'Placing order…'
                      : orderFlow === 'waiter_verified'
                        ? 'Place order (waiter will confirm)'
                        : 'Send order to kitchen'}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      ) : null}
    </>
  )
}
