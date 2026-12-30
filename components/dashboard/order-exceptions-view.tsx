'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { AlertTriangle, CheckCircle2, History, Lock, Plus, RotateCcw } from 'lucide-react'
import { Modal } from '@/components/ui/modal'
import { formatDateTimeIST, formatInr } from '@/lib/format'
import type { PaidAdjustmentKind } from '@/lib/order-policy'
import { cn } from '@/lib/utils'

export type OrderEventView = {
  id: string
  orderId: string | null
  sessionId: string | null
  eventType: string
  fromStatus: string | null
  toStatus: string | null
  actorRole: string | null
  actorName: string | null
  reason: string | null
  requiresApproval: boolean
  amountDeltaInr: number
  metadata: Record<string, unknown>
  createdAt: string
}

export type ClosedSessionSummary = {
  id: string
  tableLabel: string
  guestName: string | null
  paymentMethod: string | null
  closedAt: string | null
}

const FILTERS = [
  { key: 'exceptions', label: 'Exceptions' },
  { key: 'cancellations', label: 'Cancellations & Voids' },
  { key: 'edits', label: 'Item Edits' },
  { key: 'paid', label: 'Paid Adjustments' },
  { key: 'all', label: 'All History' },
] as const

const EVENT_BADGES: Record<string, { label: string; tone: string }> = {
  created: { label: 'Created', tone: 'bg-[#eef4fb] text-[#1f4d80] border-[#cfe0f3]' },
  status_changed: { label: 'Status', tone: 'bg-paper text-muted border-line' },
  item_edited: { label: 'Item edited', tone: 'bg-amber-50 text-amber-800 border-amber-200' },
  item_removed: { label: 'Item removed', tone: 'bg-amber-50 text-amber-800 border-amber-200' },
  cancelled: { label: 'Cancelled', tone: 'bg-[#fbf0f1] text-red border-pink-line' },
  voided: { label: 'Post-prep void', tone: 'bg-[#fbf0f1] text-red border-pink-line' },
  session_closed: { label: 'Bill paid', tone: 'bg-[#edf7ef] text-[#1f6a32] border-[#b9dfc1]' },
  session_adjusted: { label: 'Bill adjustment', tone: 'bg-amber-50 text-amber-800 border-amber-200' },
  session_reversed: { label: 'Refund / Reversal', tone: 'bg-[#fbf0f1] text-red border-pink-line' },
}

export function OrderExceptionsView({
  initialFilter,
  events,
  closedSessions,
  summary,
}: {
  initialFilter: string
  events: OrderEventView[]
  closedSessions: ClosedSessionSummary[]
  summary: {
    cancellations: number
    edits: number
    paidAdjustments: number
    paidAdjustmentDeltaInr: number
  }
}) {
  const router = useRouter()
  const [showAdjModal, setShowAdjModal] = useState(false)
  const [sessionId, setSessionId] = useState(closedSessions[0]?.id ?? '')
  const [kind, setKind] = useState<PaidAdjustmentKind>('refund')
  const [amountInput, setAmountInput] = useState('')
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  function switchFilter(next: string) {
    router.push(`/dashboard/exceptions?filter=${encodeURIComponent(next)}`)
  }

  async function submitAdjustment(e: React.FormEvent) {
    e.preventDefault()
    if (!sessionId) return
    setBusy(true)
    setError('')
    setSuccess('')
    try {
      const rawAmt = Number(amountInput)
      const signedAmount =
        kind === 'refund' || kind === 'reversal' ? -Math.abs(rawAmt) : rawAmt
      const res = await fetch(`/api/orders/${sessionId}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          adjustClosedSession: {
            sessionId,
            kind,
            amountDeltaInr: Math.round(signedAmount),
            reason: reason.trim(),
          },
        }),
      })
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string }
      if (!res.ok || !json.ok) {
        setError(json.error ?? 'Could not record adjustment.')
        return
      }
      setShowAdjModal(false)
      setAmountInput('')
      setReason('')
      setSuccess('Adjustment recorded in order history.')
      router.refresh()
    } catch {
      setError('Network error while recording adjustment.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="grid gap-4">
      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="dg-card p-3.5">
          <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-muted">Cancellations &amp; voids</p>
          <p className="mt-1 font-mono text-[22px] font-semibold text-ink">{summary.cancellations}</p>
        </div>
        <div className="dg-card p-3.5">
          <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-muted">Item edits / removals</p>
          <p className="mt-1 font-mono text-[22px] font-semibold text-ink">{summary.edits}</p>
        </div>
        <div className="dg-card p-3.5">
          <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-muted">Paid bill adjustments</p>
          <p className="mt-1 font-mono text-[22px] font-semibold text-ink">{summary.paidAdjustments}</p>
        </div>
        <div className="dg-card p-3.5">
          <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-muted">Net adjustment impact</p>
          <p
            className={cn(
              'mt-1 font-mono text-[22px] font-semibold',
              summary.paidAdjustmentDeltaInr < 0 ? 'text-red' : 'text-ink',
            )}
          >
            {summary.paidAdjustmentDeltaInr < 0 ? '−' : ''}
            {formatInr(Math.abs(summary.paidAdjustmentDeltaInr))}
          </p>
        </div>
      </div>

      {success ? (
        <div className="flex items-center gap-2 rounded-lg border border-green-line bg-green px-3.5 py-2 text-[12.5px] font-medium text-[#1f6a32]">
          <CheckCircle2 className="size-4 shrink-0" />
          {success}
        </div>
      ) : null}

      {/* Filter Bar + Paid Bill Adjustment Trigger */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2.5">
        <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto">
          {FILTERS.map((f) => {
            const active = initialFilter === f.key
            return (
              <button
                key={f.key}
                type="button"
                onClick={() => switchFilter(f.key)}
                className={cn(
                  'h-8 shrink-0 rounded-full border px-3 text-[12px] font-medium transition-colors',
                  active
                    ? 'border-ink bg-ink text-white'
                    : 'border-line bg-white text-muted hover:text-ink',
                )}
              >
                {f.label}
              </button>
            )
          })}
        </div>

        <button
          type="button"
          disabled={closedSessions.length === 0}
          onClick={() => {
            setError('')
            setShowAdjModal(true)
          }}
          className="dg-btn dg-btn-primary dg-btn-sm disabled:opacity-50"
        >
          <Plus className="size-3.5" />
          Record Paid Bill Adjustment
        </button>
      </div>

      {/* Audit Table */}
      <section className="overflow-hidden rounded-xl border border-line bg-white">
        {events.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 px-4 py-12 text-center">
            <History className="size-7 text-muted/45" />
            <p className="text-[13.5px] font-medium text-ink">No matching order events yet</p>
            <p className="max-w-sm text-[12px] text-muted">
              Every order creation, status step, item edit, cancellation, void, and paid-bill adjustment appears here with who made it, when, and why.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="dg-table">
              <thead>
                <tr>
                  <th>When (IST)</th>
                  <th>Event</th>
                  <th>Order / Table</th>
                  <th>Actor</th>
                  <th>Reason &amp; Details</th>
                  <th className="text-right">Amount Δ</th>
                </tr>
              </thead>
              <tbody>
                {events.map((ev) => {
                  const badge = EVENT_BADGES[ev.eventType] ?? {
                    label: ev.eventType,
                    tone: 'bg-paper text-muted border-line',
                  }
                  const orderNum = typeof ev.metadata.orderNumber === 'string' ? ev.metadata.orderNumber : null
                  const tableLabel = typeof ev.metadata.tableLabel === 'string' ? ev.metadata.tableLabel : null
                  const stockRestored = Number(ev.metadata.stockRestoredUnits ?? 0)
                  const wasted = Number(ev.metadata.wasteUnits ?? 0)
                  const itemName = typeof ev.metadata.itemName === 'string' ? ev.metadata.itemName : null
                  return (
                    <tr key={ev.id}>
                      <td className="whitespace-nowrap font-mono text-[11.5px] text-muted">
                        {formatDateTimeIST(ev.createdAt)}
                      </td>
                      <td>
                        <span className={cn('inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold', badge.tone)}>
                          {ev.requiresApproval ? <Lock className="size-2.5" /> : null}
                          {badge.label}
                        </span>
                      </td>
                      <td className="whitespace-nowrap">
                        <span className="font-mono text-[12px] font-semibold text-ink">
                          {orderNum || 'Bill'}
                        </span>
                        {tableLabel ? (
                          <span className="ml-1.5 text-[11.5px] text-muted">· {tableLabel}</span>
                        ) : null}
                      </td>
                      <td className="whitespace-nowrap">
                        <p className="text-[12.5px] font-medium text-ink">{ev.actorName || 'System'}</p>
                        {ev.actorRole ? (
                          <p className="text-[10.5px] capitalize text-muted">{ev.actorRole}</p>
                        ) : null}
                      </td>
                      <td className="max-w-sm">
                        {ev.reason ? (
                          <p className="text-[12.5px] text-ink">{ev.reason}</p>
                        ) : ev.fromStatus && ev.toStatus ? (
                          <p className="text-[12px] text-muted">
                            {ev.fromStatus.replaceAll('_', ' ')} → {ev.toStatus.replaceAll('_', ' ')}
                          </p>
                        ) : (
                          <p className="text-[12px] text-muted">—</p>
                        )}
                        <div className="mt-0.5 flex flex-wrap gap-2 text-[10.5px] text-muted">
                          {itemName ? (
                            <span>
                              {itemName}: {String(ev.metadata.previousQty ?? '')} → {String(ev.metadata.nextQty ?? '')}
                            </span>
                          ) : null}
                          {stockRestored > 0 ? (
                            <span className="inline-flex items-center gap-0.5 text-[#1f6a32]">
                              <RotateCcw className="size-2.5" /> +{stockRestored} stock restored
                            </span>
                          ) : null}
                          {wasted > 0 ? (
                            <span className="inline-flex items-center gap-0.5 text-red">
                              <AlertTriangle className="size-2.5" /> {wasted} marked waste
                            </span>
                          ) : null}
                        </div>
                      </td>
                      <td
                        className={cn(
                          'whitespace-nowrap text-right font-mono text-[12px] font-semibold',
                          ev.amountDeltaInr < 0
                            ? 'text-red'
                            : ev.amountDeltaInr > 0
                              ? 'text-[#1f6a32]'
                              : 'text-muted',
                        )}
                      >
                        {ev.amountDeltaInr === 0
                          ? '—'
                          : `${ev.amountDeltaInr > 0 ? '+' : '−'}${formatInr(Math.abs(ev.amountDeltaInr))}`}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {showAdjModal ? (
        <Modal title="Record Paid Bill Adjustment" onClose={() => setShowAdjModal(false)} widthClass="max-w-md">
          <form onSubmit={submitAdjustment} className="grid gap-3.5">
            <p className="text-[12.5px] text-muted">
              Paid bills are locked and cannot be edited silently. Record an auditable refund, reversal, or correction entry below.
            </p>
            <label className="grid gap-1">
              <span className="text-[12px] font-semibold text-ink">Closed table bill</span>
              <select
                value={sessionId}
                onChange={(e) => setSessionId(e.target.value)}
                required
                className="dg-input py-2 text-[13px]"
              >
                {closedSessions.map((s) => (
                  <option key={s.id} value={s.id}>
                    Table {s.tableLabel} · {s.guestName || 'Guest'} · {s.closedAt ? formatDateTimeIST(s.closedAt) : ''}
                  </option>
                ))}
              </select>
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="grid gap-1">
                <span className="text-[12px] font-semibold text-ink">Adjustment type</span>
                <select
                  value={kind}
                  onChange={(e) => setKind(e.target.value as PaidAdjustmentKind)}
                  className="dg-input py-2 text-[13px]"
                >
                  <option value="refund">Refund (−)</option>
                  <option value="reversal">Reversal (−)</option>
                  <option value="discount_correction">Discount correction</option>
                  <option value="tip_correction">Tip correction</option>
                  <option value="note">Audit note only (₹0)</option>
                </select>
              </label>
              <label className="grid gap-1">
                <span className="text-[12px] font-semibold text-ink">Amount (₹)</span>
                <input
                  type="number"
                  required={kind !== 'note'}
                  value={amountInput}
                  onChange={(e) => setAmountInput(e.target.value)}
                  placeholder={kind === 'refund' || kind === 'reversal' ? '250' : '0'}
                  className="dg-input py-2 font-mono text-[13px]"
                />
              </label>
            </div>
            <label className="grid gap-1">
              <span className="text-[12px] font-semibold text-ink">Reason (required)</span>
              <textarea
                required
                minLength={3}
                maxLength={240}
                rows={2}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g. Delayed dish comped after guest paid"
                className="dg-input py-2 text-[13px]"
              />
            </label>
            {error ? <p className="text-[12px] font-semibold text-red">{error}</p> : null}
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setShowAdjModal(false)} className="dg-btn dg-btn-outline dg-btn-sm">
                Cancel
              </button>
              <button type="submit" disabled={busy} className="dg-btn dg-btn-primary dg-btn-sm">
                {busy ? 'Recording…' : 'Record adjustment'}
              </button>
            </div>
          </form>
        </Modal>
      ) : null}
    </div>
  )
}
