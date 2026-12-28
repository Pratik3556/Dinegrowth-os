'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Check, Loader2, Mail, Plus, Printer, Trash2 } from 'lucide-react'
import { Modal } from '@/components/ui/modal'
import { SelectMenu } from '@/components/ui/select-menu'
import { formatDateTimeIST, formatInr } from '@/lib/format'
import { cn } from '@/lib/utils'

type InvoiceRow = {
  id: string
  invoiceNumber: string
  restaurantId: string
  restaurantName: string
  amountInr: number
  gstPercent: number
  gstInr: number
  totalInr: number
  periodLabel: string
  status: string
  issuedAt: string
}

type OutletOption = { id: string; name: string; defaultFee: number }

export function AgencyInvoicesSection({
  initialInvoices,
  outlets,
  primaryColor,
}: {
  initialInvoices: InvoiceRow[]
  outlets: OutletOption[]
  primaryColor: string
}) {
  const [invoices, setInvoices] = useState(initialInvoices)
  const [showCreate, setShowCreate] = useState(false)
  const [restaurantId, setRestaurantId] = useState(outlets[0]?.id ?? '')
  const [amountInr, setAmountInr] = useState(String(outlets[0]?.defaultFee || 1499))
  const [gstPercent, setGstPercent] = useState('18')
  const [periodLabel, setPeriodLabel] = useState(
    new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric' }).format(new Date()),
  )
  const [notes, setNotes] = useState('')
  const [saving, setSaving] = useState(false)
  const [emailingId, setEmailingId] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    setError(null)
    try {
      const res = await fetch('/api/agency/invoices', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          restaurantId,
          amountInr: Number(amountInr),
          gstPercent: Number(gstPercent) || 0,
          periodLabel,
          notes,
        }),
      })
      const json = (await res.json()) as { ok?: boolean; error?: string; invoice?: InvoiceRow }
      if (!res.ok || !json.ok || !json.invoice) {
        setError(json.error ?? 'Could not create invoice.')
        return
      }
      setInvoices((prev) => [json.invoice!, ...prev])
      setShowCreate(false)
      setNotes('')
    } catch {
      setError('Network error.')
    } finally {
      setSaving(false)
    }
  }

  async function togglePaid(inv: InvoiceRow) {
    setFeedback(null)
    const nextStatus = inv.status === 'paid' ? 'unpaid' : 'paid'
    const res = await fetch('/api/agency/invoices', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ id: inv.id, status: nextStatus }),
    })
    if (res.ok) {
      setInvoices((prev) => prev.map((i) => (i.id === inv.id ? { ...i, status: nextStatus } : i)))
      setFeedback({ kind: 'ok', text: `Marked ${inv.invoiceNumber} as ${nextStatus}.` })
    } else {
      setFeedback({ kind: 'err', text: 'Could not update invoice status.' })
    }
  }

  async function emailInvoice(inv: InvoiceRow) {
    setEmailingId(inv.id)
    setFeedback(null)
    try {
      const res = await fetch('/api/agency/invoices', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id: inv.id, sendEmail: true }),
      })
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean
        sentTo?: string
        emailStatus?: string
        error?: string
      }
      if (!res.ok || !json.ok) {
        setFeedback({ kind: 'err', text: json.error ?? 'Could not email invoice.' })
        return
      }
      setFeedback({
        kind: 'ok',
        text: `Invoice ${inv.invoiceNumber} (${json.emailStatus}) sent to ${json.sentTo}.`,
      })
    } catch {
      setFeedback({ kind: 'err', text: 'Network error while emailing invoice.' })
    } finally {
      setEmailingId(null)
    }
  }

  async function remove(id: string) {
    setFeedback(null)
    const res = await fetch('/api/agency/invoices', {
      method: 'DELETE',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ id }),
    })
    if (res.ok) {
      setInvoices((prev) => prev.filter((i) => i.id !== id))
    } else {
      setFeedback({ kind: 'err', text: 'Could not delete invoice.' })
    }
  }

  return (
    <section className="w-full min-w-0 overflow-hidden rounded-xl border border-line bg-white">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
        <div>
          <h2 className="text-[14px] font-semibold text-ink">GST Invoices</h2>
          <p className="text-[11.5px] text-muted">
            Issue printable subscription invoices using your legal details in Settings.
          </p>
        </div>
        {outlets.length > 0 ? (
          <button
            type="button"
            onClick={() => {
              setError(null)
              setShowCreate(true)
            }}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-[12px] font-medium text-white hover:opacity-90"
            style={{ backgroundColor: primaryColor }}
          >
            <Plus className="size-3.5" aria-hidden="true" />
            Create Invoice
          </button>
        ) : null}
      </div>

      {feedback ? (
        <div
          className={cn(
            'border-b border-line px-4 py-2 text-[12px] font-medium',
            feedback.kind === 'ok' ? 'bg-[#edf7ef] text-[#1f6a32]' : 'bg-red/[0.06] text-red',
          )}
        >
          {feedback.text}
        </div>
      ) : null}

      <div className="w-full overflow-hidden">
        <table className="w-full table-fixed border-collapse text-left">
          <thead>
            <tr className="border-b border-line bg-paper/50 text-[10.5px] font-medium text-muted">
              <th className="w-[22%] px-4 py-2">Invoice #</th>
              <th className="w-[24%] px-2.5 py-2">Outlet</th>
              <th className="hidden w-[16%] px-2.5 py-2 md:table-cell">Period</th>
              <th className="w-[14%] px-2.5 py-2 text-right">Total</th>
              <th className="w-[14%] px-2.5 py-2">Status</th>
              <th className="w-[26%] px-4 py-2 text-right sm:w-[16%]">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line/70 text-[12px]">
            {invoices.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-muted">
                  No invoices issued yet.
                </td>
              </tr>
            ) : (
              invoices.map((inv) => (
                <tr key={inv.id} className="h-10 hover:bg-paper/45">
                  <td className="truncate px-4 py-2 font-mono text-[11.5px] font-medium text-ink">
                    {inv.invoiceNumber}
                  </td>
                  <td className="truncate px-2.5 py-2 text-ink" title={inv.restaurantName}>
                    {inv.restaurantName}
                  </td>
                  <td className="hidden truncate px-2.5 py-2 text-muted md:table-cell">
                    {inv.periodLabel}
                  </td>
                  <td className="truncate px-2.5 py-2 text-right font-semibold tabular-nums text-ink">
                    {formatInr(inv.totalInr)}
                  </td>
                  <td className="truncate px-2.5 py-2">
                    <span
                      className={cn(
                        'text-[11.5px] font-medium capitalize',
                        inv.status === 'paid' ? 'text-[#1f6a32]' : 'text-amber-700',
                      )}
                    >
                      {inv.status}
                    </span>
                  </td>
                  <td className="px-4 py-2 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => togglePaid(inv)}
                        title={inv.status === 'paid' ? 'Mark unpaid' : 'Mark paid'}
                        className="inline-flex h-7 items-center gap-1 rounded-md border border-line bg-white px-2 text-[11px] font-medium text-ink hover:border-ink/30"
                      >
                        <Check className="size-3" />
                        <span className="hidden xl:inline">
                          {inv.status === 'paid' ? 'Unpaid' : 'Paid'}
                        </span>
                      </button>
                      <button
                        type="button"
                        disabled={emailingId === inv.id}
                        onClick={() => emailInvoice(inv)}
                        title={`Email ${inv.invoiceNumber} to client`}
                        className="inline-flex size-7 items-center justify-center rounded-md border border-line bg-white text-muted hover:text-ink disabled:opacity-50"
                      >
                        {emailingId === inv.id ? (
                          <Loader2 className="size-3.5 animate-spin" />
                        ) : (
                          <Mail className="size-3.5" />
                        )}
                      </button>
                      <Link
                        href={`/agency/invoices/${inv.id}`}
                        title={`Print ${inv.invoiceNumber} (${formatDateTimeIST(inv.issuedAt)})`}
                        className="inline-flex size-7 items-center justify-center rounded-md border border-line bg-white text-muted hover:text-ink"
                      >
                        <Printer className="size-3.5" />
                      </Link>
                      <button
                        type="button"
                        onClick={() => remove(inv.id)}
                        title="Delete invoice"
                        className="inline-flex size-7 items-center justify-center rounded-md border border-line bg-white text-muted hover:text-red"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {showCreate ? (
        <Modal title="Create GST Invoice" onClose={() => setShowCreate(false)} widthClass="max-w-md">
          <form onSubmit={handleCreate} className="grid gap-3.5">
            <SelectMenu
              label="Client Outlet"
              defaultValue={restaurantId}
              onChange={(id) => {
                setRestaurantId(id)
                const match = outlets.find((o) => o.id === id)
                if (match && match.defaultFee > 0) setAmountInr(String(match.defaultFee))
              }}
              options={outlets.map((o) => ({ value: o.id, label: o.name }))}
            />
            <div className="grid grid-cols-2 gap-3">
              <label className="grid gap-1">
                <span className="text-[12px] font-medium text-ink">Subtotal (₹) *</span>
                <input
                  type="number"
                  min={1}
                  required
                  value={amountInr}
                  onChange={(e) => setAmountInr(e.target.value)}
                  className="dg-input font-mono"
                />
              </label>
              <label className="grid gap-1">
                <span className="text-[12px] font-medium text-ink">GST (%)</span>
                <input
                  type="number"
                  min={0}
                  max={28}
                  value={gstPercent}
                  onChange={(e) => setGstPercent(e.target.value)}
                  className="dg-input font-mono"
                />
              </label>
            </div>
            <label className="grid gap-1">
              <span className="text-[12px] font-medium text-ink">Service Period *</span>
              <input
                required
                value={periodLabel}
                onChange={(e) => setPeriodLabel(e.target.value)}
                placeholder="January 2027"
                className="dg-input"
              />
            </label>
            <label className="grid gap-1">
              <span className="text-[12px] font-medium text-ink">Notes (optional)</span>
              <input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Annual discount / setup fee"
                className="dg-input"
              />
            </label>
            <p className="rounded-lg bg-paper px-3 py-2 text-[12px] text-muted">
              Total payable:{' '}
              <strong className="text-ink tabular-nums">
                {formatInr(
                  Math.round(Number(amountInr) || 0) +
                    Math.round(((Number(amountInr) || 0) * (Number(gstPercent) || 0)) / 100),
                )}
              </strong>
            </p>
            {error ? <p className="text-[12px] text-red">{error}</p> : null}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="dg-btn dg-btn-outline dg-btn-sm"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg px-4 text-[12.5px] font-medium text-white disabled:opacity-50"
                style={{ backgroundColor: primaryColor }}
              >
                {saving ? <Loader2 className="size-3.5 animate-spin" /> : null}
                {saving ? 'Issuing…' : 'Issue Invoice'}
              </button>
            </div>
          </form>
        </Modal>
      ) : null}
    </section>
  )
}
