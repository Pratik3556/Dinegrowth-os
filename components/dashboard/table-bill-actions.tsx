'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { CheckCircle2, Lock, Printer, Smartphone, Users } from 'lucide-react'
import { formatInr } from '@/lib/format'
import { toast } from '@/components/ui/toast'

export function TableBillActions({
  sessionId,
  tableLabel,
  alreadyClosed,
  canMarkPaid = true,
  incompleteCount = 0,
  rawTotalInr = 0,
  initialDiscountInr = 0,
  initialDiscountLabel = '',
  initialTipInr = 0,
  initialSplitCount = 1,
  paymentEnabled = false,
}: {
  sessionId: string
  tableLabel: string
  alreadyClosed: boolean
  canMarkPaid?: boolean
  incompleteCount?: number
  rawTotalInr?: number
  initialDiscountInr?: number
  initialDiscountLabel?: string
  initialTipInr?: number
  initialSplitCount?: number
  paymentEnabled?: boolean
}) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [savingAdj, setSavingAdj] = useState(false)
  const [done, setDone] = useState(alreadyClosed)
  const [tenderMode, setTenderMode] = useState<'single' | 'split'>('single')
  const [paymentMethod, setPaymentMethod] = useState<'upi' | 'cash' | 'card'>('upi')
  const [splitUpi, setSplitUpi] = useState(0)
  const [splitCash, setSplitCash] = useState(0)
  const [splitCard, setSplitCard] = useState(0)
  const [discountInr, setDiscountInr] = useState(initialDiscountInr)
  const [discountLabel, setDiscountLabel] = useState(initialDiscountLabel)
  const [tipInr, setTipInr] = useState(initialTipInr)
  const [splitCount, setSplitCount] = useState(initialSplitCount)
  const [qrBusy, setQrBusy] = useState(false)

  async function setTableQrMode(mode: 'payment' | 'review' | 'ordering') {
    setQrBusy(true)
    try {
      const res = await fetch('/api/tables/qr-mode', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ tableLabel, mode }),
      })
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string }
      if (!res.ok || !data.ok) {
        toast.error(data.error ?? 'Could not switch QR mode.')
        return
      }
      toast.success(
        mode === 'payment'
          ? `Payment QR sent live to Table ${tableLabel}.`
          : mode === 'review'
            ? `Table ${tableLabel} QR set to Review portal.`
            : `Table ${tableLabel} QR reset to Dine-in Ordering.`,
      )
    } catch {
      toast.error('Network error while switching QR mode.')
    } finally {
      setQrBusy(false)
    }
  }

  const adjustedTotal = Math.max(0, rawTotalInr - Math.min(rawTotalInr, discountInr) + tipInr)
  const perPerson = Math.ceil(adjustedTotal / Math.max(1, splitCount))

  async function saveAdjustments() {
    setSavingAdj(true)
    try {
      const res = await fetch(`/api/orders/${sessionId}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          updateSessionBill: {
            sessionId,
            discountInr,
            discountLabel: discountLabel.trim() || null,
            tipInr,
            splitCount,
          },
        }),
      })
      if (!res.ok) {
        toast.error('Could not update bill adjustments.')
        return
      }
      toast.success('Bill adjustments applied.')
      router.refresh()
    } catch {
      toast.error('Network error while updating bill.')
    } finally {
      setSavingAdj(false)
    }
  }

  const splitSum = splitUpi + splitCash + splitCard
  const splitRemaining = adjustedTotal - splitSum

  async function markPaid() {
    if (tenderMode === 'split' && Math.abs(splitRemaining) > 1) {
      toast.error(`Split amounts must equal ${formatInr(adjustedTotal)} (${splitRemaining > 0 ? `${formatInr(splitRemaining)} left` : `${formatInr(Math.abs(splitRemaining))} over`}).`)
      return
    }
    setBusy(true)
    try {
      const res = await fetch(`/api/orders/${sessionId}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          closeSessionId: sessionId,
          paymentMethod,
          ...(tenderMode === 'split'
            ? {
                splitPayments: {
                  upiInr: splitUpi,
                  cashInr: splitCash,
                  cardInr: splitCard,
                },
              }
            : {}),
        }),
      })
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string }
        toast.error(data.error ?? 'Could not mark bill paid.')
        return
      }
      setDone(true)
      toast.success(`Table ${tableLabel} marked paid — QR set to 5m Review mode.`)
      router.refresh()
    } catch {
      toast.error('Network error while closing table.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mt-5 grid gap-3 font-sans print:hidden">
      {/* Discount / Tip / Split Controls */}
      {!done ? (
        <div className="grid gap-2.5 overflow-hidden rounded-xl border border-neutral-300 bg-neutral-50 p-3 text-[11.5px]">
          <div className="grid grid-cols-2 gap-2">
            <label className="grid min-w-0 gap-1">
              <span className="font-semibold text-neutral-600">Discount (₹)</span>
              <input
                type="number"
                min={0}
                max={rawTotalInr}
                value={discountInr || ''}
                onChange={(e) => setDiscountInr(Math.max(0, Number(e.target.value) || 0))}
                placeholder="0"
                className="h-8 w-full min-w-0 rounded-lg border border-neutral-300 bg-white px-2 font-mono text-[12px] text-black outline-none placeholder:text-neutral-400 focus:border-black"
              />
            </label>
            <label className="grid min-w-0 gap-1">
              <span className="font-semibold text-neutral-600">Reason</span>
              <input
                value={discountLabel}
                onChange={(e) => setDiscountLabel(e.target.value)}
                placeholder="VIP / 10%"
                maxLength={40}
                className="h-8 w-full min-w-0 rounded-lg border border-neutral-300 bg-white px-2 text-[12px] text-black outline-none placeholder:text-neutral-400 focus:border-black"
              />
            </label>
          </div>

          <div className="grid gap-1">
            <span className="font-semibold text-neutral-600">Tip / Gratuity</span>
            <div className="flex flex-wrap items-center gap-1">
              {[0, 50, 100, 200].map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setTipInr(amt)}
                  className={
                    tipInr === amt
                      ? 'rounded-md border border-black bg-black px-2 py-1 text-[11px] font-semibold text-white'
                      : 'rounded-md border border-neutral-300 bg-white px-2 py-1 text-[11px] font-medium text-black hover:border-black/60'
                  }
                >
                  {amt === 0 ? 'None' : `₹${amt}`}
                </button>
              ))}
              <input
                type="number"
                min={0}
                value={tipInr || ''}
                onChange={(e) => setTipInr(Math.max(0, Number(e.target.value) || 0))}
                placeholder="Custom"
                className="h-7 w-16 min-w-0 rounded-md border border-neutral-300 bg-white px-1.5 font-mono text-[11px] text-black outline-none placeholder:text-neutral-400 focus:border-black"
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 border-t border-neutral-200 pt-2">
            <span className="inline-flex items-center gap-1 font-semibold text-neutral-600">
              <Users className="size-3.5" /> Split bill
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSplitCount((n) => Math.max(1, n - 1))}
                className="size-6 rounded border border-neutral-300 bg-white font-bold text-black hover:border-black"
              >
                −
              </button>
              <span className="w-6 text-center font-mono font-semibold text-black">{splitCount}</span>
              <button
                type="button"
                onClick={() => setSplitCount((n) => Math.min(30, n + 1))}
                className="size-6 rounded border border-neutral-300 bg-white font-bold text-black hover:border-black"
              >
                +
              </button>
            </div>
          </div>
          {splitCount > 1 ? (
            <p className="text-center text-[11.5px] font-semibold text-black">
              {formatInr(perPerson)} per person ({splitCount} guests)
            </p>
          ) : null}

          <button
            type="button"
            disabled={savingAdj}
            onClick={saveAdjustments}
            className="h-8 w-full rounded-lg border border-neutral-300 bg-white text-[11.5px] font-semibold text-black hover:border-black disabled:opacity-50"
          >
            {savingAdj ? 'Saving…' : 'Apply Discount / Tip / Split'}
          </button>
        </div>
      ) : null}

      {!done && paymentEnabled ? (
        <button
          type="button"
          disabled={qrBusy}
          onClick={() => void setTableQrMode('payment')}
          className="flex w-full items-center justify-center gap-2 rounded-full border border-black/25 bg-white px-5 py-2 text-[12px] font-bold text-black hover:border-black disabled:opacity-50"
        >
          <Smartphone className="size-3.5" />
          {qrBusy ? 'Sending…' : `Send Payment QR to Table ${tableLabel}`}
        </button>
      ) : null}

      <button
        type="button"
        onClick={() => window.print()}
        className="flex w-full items-center justify-center gap-2 rounded-full bg-black px-5 py-2.5 text-[12.5px] font-bold text-white hover:bg-black/85"
      >
        <Printer className="size-4" />
        Print / Save PDF Bill
      </button>

      {done ? (
        <div className="grid gap-2">
          <div className="flex items-center justify-center gap-1.5 rounded-full border border-[#cde0cc] bg-[#f3f8f2] px-4 py-2 text-[12px] font-bold text-[#224d28]">
            <CheckCircle2 className="size-4" />
            Paid — Table released &amp; available
          </div>
          <div className="grid gap-1.5 rounded-xl border border-neutral-300 bg-neutral-50 p-2.5 text-center">
            <p className="text-[11px] font-medium text-neutral-700">
              Table {tableLabel} QR automatically opens the <strong>Review portal for 5 min</strong>, then resets to ordering.
            </p>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                disabled={qrBusy}
                onClick={() => void setTableQrMode('review')}
                className="rounded-full border border-neutral-300 bg-white px-2 py-1 text-[10.5px] font-semibold text-black hover:border-black disabled:opacity-50"
              >
                Keep as Review
              </button>
              <button
                type="button"
                disabled={qrBusy}
                onClick={() => void setTableQrMode('ordering')}
                className="rounded-full border border-black bg-black px-2 py-1 text-[10.5px] font-semibold text-white hover:bg-black/85 disabled:opacity-50"
              >
                Reset to Ordering
              </button>
            </div>
          </div>
          <Link
            href="/dashboard/exceptions?filter=paid"
            className="flex items-center justify-center gap-1.5 rounded-full border border-black/15 bg-neutral-50 px-3 py-1.5 text-[11px] font-semibold text-neutral-700 hover:border-black/40"
          >
            <Lock className="size-3" />
            Bill locked · Record refund or adjustment
          </Link>
        </div>
      ) : !canMarkPaid ? (
        <div className="rounded-xl border border-[#e6d6c3] bg-[#fbf7f2] px-4 py-2.5 text-center text-[11.5px] font-semibold text-[#7a4b1f]">
          Cannot mark paid yet — finish &amp; serve {incompleteCount} remaining{' '}
          {incompleteCount === 1 ? 'order' : 'orders'} first.
        </div>
      ) : (
        <div className="grid gap-2">
          <div className="grid grid-cols-2 gap-1 rounded-full border border-neutral-300 bg-neutral-100 p-0.5 text-[11px] font-semibold">
            <button
              type="button"
              onClick={() => setTenderMode('single')}
              className={
                tenderMode === 'single'
                  ? 'rounded-full bg-white py-1 text-black shadow-xs'
                  : 'py-1 text-neutral-600'
              }
            >
              Single mode
            </button>
            <button
              type="button"
              onClick={() => {
                setTenderMode('split')
                if (splitUpi === 0 && splitCash === 0 && splitCard === 0) {
                  setSplitUpi(Math.floor(adjustedTotal / 2))
                  setSplitCash(adjustedTotal - Math.floor(adjustedTotal / 2))
                }
              }}
              className={
                tenderMode === 'split'
                  ? 'rounded-full bg-white py-1 text-black shadow-xs'
                  : 'py-1 text-neutral-600'
              }
            >
              Split tender
            </button>
          </div>

          {tenderMode === 'single' ? (
            <div className="grid grid-cols-3 gap-1.5" role="radiogroup" aria-label="Payment mode">
              {(['upi', 'cash', 'card'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setPaymentMethod(m)}
                  className={
                    paymentMethod === m
                      ? 'rounded-full border border-black bg-black py-1 text-[11px] font-bold uppercase text-white'
                      : 'rounded-full border border-black/25 bg-white py-1 text-[11px] font-semibold uppercase text-black'
                  }
                >
                  {m}
                </button>
              ))}
            </div>
          ) : (
            <div className="grid gap-2 rounded-xl border border-neutral-200 bg-neutral-50 p-2.5 text-[11px]">
              <div className="grid grid-cols-3 gap-1.5">
                <label className="grid gap-0.5">
                  <span className="font-semibold text-neutral-600">UPI ₹</span>
                  <input
                    type="number"
                    min={0}
                    value={splitUpi || ''}
                    onChange={(e) => setSplitUpi(Math.max(0, Number(e.target.value) || 0))}
                    className="h-7 rounded border border-neutral-300 bg-white px-1.5 font-sans text-[12px] text-black tabular-nums"
                  />
                </label>
                <label className="grid gap-0.5">
                  <span className="font-semibold text-neutral-600">Cash ₹</span>
                  <input
                    type="number"
                    min={0}
                    value={splitCash || ''}
                    onChange={(e) => setSplitCash(Math.max(0, Number(e.target.value) || 0))}
                    className="h-7 rounded border border-neutral-300 bg-white px-1.5 font-sans text-[12px] text-black tabular-nums"
                  />
                </label>
                <label className="grid gap-0.5">
                  <span className="font-semibold text-neutral-600">Card ₹</span>
                  <input
                    type="number"
                    min={0}
                    value={splitCard || ''}
                    onChange={(e) => setSplitCard(Math.max(0, Number(e.target.value) || 0))}
                    className="h-7 rounded border border-neutral-300 bg-white px-1.5 font-sans text-[12px] text-black tabular-nums"
                  />
                </label>
              </div>
              <p className={Math.abs(splitRemaining) <= 1 ? 'text-center font-semibold text-[#1f6a32]' : 'text-center font-semibold text-[#b42334]'}>
                {Math.abs(splitRemaining) <= 1
                  ? `Balanced · ${formatInr(splitSum)}`
                  : splitRemaining > 0
                    ? `${formatInr(splitRemaining)} remaining`
                    : `${formatInr(Math.abs(splitRemaining))} over bill`}
              </p>
            </div>
          )}

          <button
            type="button"
            disabled={busy || (tenderMode === 'split' && Math.abs(splitRemaining) > 1)}
            onClick={markPaid}
            className="flex w-full items-center justify-center gap-2 rounded-full border border-[#224d28] bg-[#224d28] px-5 py-2.5 text-[12.5px] font-bold text-white hover:bg-[#193b1e] disabled:opacity-50"
          >
            <CheckCircle2 className="size-4" />
            {busy
              ? 'Closing table…'
              : tenderMode === 'split'
                ? `Mark Paid (${formatInr(adjustedTotal)} · Split)`
                : `Mark Paid (${formatInr(adjustedTotal)} · ${paymentMethod.toUpperCase()})`}
          </button>
        </div>
      )}

    </div>
  )
}
