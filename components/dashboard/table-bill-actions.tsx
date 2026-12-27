'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { CheckCircle2, Printer } from 'lucide-react'

export function TableBillActions({
  sessionId,
  alreadyClosed,
  canMarkPaid = true,
  incompleteCount = 0,
}: {
  sessionId: string
  alreadyClosed: boolean
  canMarkPaid?: boolean
  incompleteCount?: number
}) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(alreadyClosed)
  const [paymentMethod, setPaymentMethod] = useState<'upi' | 'cash' | 'card'>('upi')
  const [error, setError] = useState('')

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
    <div className="mt-6 grid gap-2.5 print:hidden">
      <button
        type="button"
        onClick={() => window.print()}
        className="flex w-full items-center justify-center gap-2 rounded-full bg-black px-5 py-2.5 text-[12.5px] font-bold text-white hover:bg-black/85"
      >
        <Printer className="size-4" />
        Print / Save PDF Bill
      </button>

      {done ? (
        <div className="flex items-center justify-center gap-1.5 rounded-full border border-[#cde0cc] bg-[#f3f8f2] px-4 py-2 text-[12px] font-bold text-[#224d28]">
          <CheckCircle2 className="size-4" />
          Paid — Table released &amp; available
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
            {busy ? 'Closing table…' : `Mark Paid (${paymentMethod.toUpperCase()}) & Free Table`}
          </button>
        </div>
      )}

      {error ? <p className="text-center text-[11.5px] font-semibold text-red">{error}</p> : null}
    </div>
  )
}
