'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { CheckCircle2, Lock, Printer, Users } from 'lucide-react'
import { formatInr } from '@/lib/format'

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
}) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [savingAdj, setSavingAdj] = useState(false)
  const [done, setDone] = useState(alreadyClosed)
  const [paymentMethod, setPaymentMethod] = useState<'upi' | 'cash' | 'card'>('upi')
  const [discountInr, setDiscountInr] = useState(initialDiscountInr)
  const [discountLabel, setDiscountLabel] = useState(initialDiscountLabel)
  const [tipInr, setTipInr] = useState(initialTipInr)
  const [splitCount, setSplitCount] = useState(initialSplitCount)
  const [error, setError] = useState('')
  const [savedMsg, setSavedMsg] = useState('')
  const [qrMsg, setQrMsg] = useState('')
  const [qrBusy, setQrBusy] = useState(false)

  async function setTableQrMode(mode: 'review' | 'ordering') {
    setQrBusy(true)
    setQrMsg('')
    setError('')
    try {
      const res = await fetch('/api/tables/qr-mode', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ tableLabel, mode }),
      })
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string }
      if (!res.ok || !data.ok) {
        setError(data.error ?? 'Could not switch QR mode.')
        return
      }
      setQrMsg(
        mode === 'review'
          ? `Table ${tableLabel} QR set to Review portal.`
          : `Table ${tableLabel} QR reset to Dine-in Ordering.`,
      )
    } catch {
      setError('Network error.')
    } finally {
      setQrBusy(false)
    }
  }

  const adjustedTotal = Math.max(0, rawTotalInr - Math.min(rawTotalInr, discountInr) + tipInr)
  const perPerson = Math.ceil(adjustedTotal / Math.max(1, splitCount))

  async function saveAdjustments() {
    setSavingAdj(true)
    setError('')
    setSavedMsg('')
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
        setError('Could not update bill adjustments.')
        return
      }
      setSavedMsg('Bill updated')
      setTimeout(() => setSavedMsg(''), 1800)
      router.refresh()
    } catch {
      setError('Network error.')
    } finally {
      setSavingAdj(false)
    }
  }

  async function markPaid() {
    setBusy(true)
    setError('')
    try {
      const res = await fetch(`/api/orders/${sessionId}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ closeSessionId: sessionId, paymentMethod }),
      })
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string }
        setError(data.error ?? 'Could not mark bill paid.')
        return
      }
      setDone(true)
      router.refresh()
    } catch {
      setError('Network error.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mt-5 grid gap-3 font-sans print:hidden">
      {/* Discount / Tip / Split Controls */}
      {!done ? (
        <div className="grid gap-2.5 rounded-xl border border-line bg-paper/60 p-3 text-[11.5px]">
          <div className="grid grid-cols-2 gap-2">
            <label className="grid gap-1">
              <span className="font-semibold text-muted">Discount (₹)</span>
              <input
                type="number"
                min={0}
                max={rawTotalInr}
                value={discountInr || ''}
                onChange={(e) => setDiscountInr(Math.max(0, Number(e.target.value) || 0))}
                placeholder="0"
                className="h-8 rounded-lg border border-line bg-white px-2 font-mono text-[12px] text-ink outline-none"
              />
            </label>
            <label className="grid gap-1">
              <span className="font-semibold text-muted">Reason</span>
              <input
                value={discountLabel}
                onChange={(e) => setDiscountLabel(e.target.value)}
                placeholder="VIP / 10%"
                maxLength={40}
                className="h-8 rounded-lg border border-line bg-white px-2 text-[12px] text-ink outline-none"
              />
            </label>
          </div>

          <div className="grid gap-1">
            <span className="font-semibold text-muted">Tip / Gratuity</span>
            <div className="flex flex-wrap items-center gap-1">
              {[0, 50, 100, 200].map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setTipInr(amt)}
                  className={
                    tipInr === amt
                      ? 'rounded-md bg-ink px-2 py-1 text-[11px] font-semibold text-white'
                      : 'rounded-md border border-line bg-white px-2 py-1 text-[11px] font-medium text-ink hover:border-ink/30'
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
                className="h-7 w-16 rounded-md border border-line bg-white px-1.5 font-mono text-[11px] text-ink outline-none"
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 border-t border-line/70 pt-2">
            <span className="inline-flex items-center gap-1 font-semibold text-muted">
              <Users className="size-3.5" /> Split bill
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSplitCount((n) => Math.max(1, n - 1))}
                className="size-6 rounded border border-line bg-white font-bold text-ink"
              >
                −
              </button>
              <span className="w-6 text-center font-mono font-semibold text-ink">{splitCount}</span>
              <button
                type="button"
                onClick={() => setSplitCount((n) => Math.min(30, n + 1))}
                className="size-6 rounded border border-line bg-white font-bold text-ink"
              >
                +
              </button>
            </div>
          </div>
          {splitCount > 1 ? (
            <p className="text-center text-[11.5px] font-semibold text-ink">
              {formatInr(perPerson)} per person ({splitCount} guests)
            </p>
          ) : null}

          <button
            type="button"
            disabled={savingAdj}
            onClick={saveAdjustments}
            className="h-7.5 w-full rounded-lg border border-line bg-white text-[11.5px] font-semibold text-ink hover:border-ink/40 disabled:opacity-50"
          >
            {savingAdj ? 'Saving…' : savedMsg || 'Apply Discount / Tip / Split'}
          </button>
        </div>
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
            {qrMsg ? <p className="text-[10.5px] font-semibold text-[#1f6a32]">{qrMsg}</p> : null}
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
          <button
            type="button"
            disabled={busy}
            onClick={markPaid}
            className="flex w-full items-center justify-center gap-2 rounded-full border border-[#224d28] bg-[#224d28] px-5 py-2.5 text-[12.5px] font-bold text-white hover:bg-[#193b1e] disabled:opacity-50"
          >
            <CheckCircle2 className="size-4" />
            {busy ? 'Closing table…' : `Mark Paid (${formatInr(adjustedTotal)} · ${paymentMethod.toUpperCase()})`}
          </button>
        </div>
      )}

      {error ? <p className="text-center text-[11.5px] font-semibold text-red">{error}</p> : null}
    </div>
  )
}
