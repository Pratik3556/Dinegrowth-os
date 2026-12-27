'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { ArrowDownLeft, ArrowUpRight, Download, Plus, Search, Trash2, TrendingDown, TrendingUp, Wallet } from 'lucide-react'
import { Modal } from '@/components/ui/modal'
import { SelectMenu } from '@/components/ui/select-menu'
import { formatDateLabel, formatInr } from '@/lib/format'
import type { FinanceOverview } from '@/lib/services/finance'
import { cn } from '@/lib/utils'

const EXPENSE_CATEGORIES = [
  'Ingredients & Groceries',
  'Staff Salary & Tips',
  'Rent & Utilities',
  'Gas & Electricity',
  'Packaging & Disposables',
  'Marketing & Ads',
  'Maintenance & Repairs',
  'Software & Subscriptions',
  'Miscellaneous',
]

const INCOME_CATEGORIES = [
  'Catering & Events',
  'Private Dining',
  'Takeaway Cash',
  'Aggregator Payout',
  'Merchandise / Other',
]

const MODE_OPTIONS = [
  { value: 'upi', label: 'UPI' },
  { value: 'cash', label: 'Cash' },
  { value: 'card', label: 'Card' },
  { value: 'bank_transfer', label: 'Bank transfer' },
  { value: 'other', label: 'Other' },
]

export function FinanceDashboard({ data }: { data: FinanceOverview }) {
  const router = useRouter()
  const [dialogType, setDialogType] = useState<'expense' | 'income' | null>(null)
  const [ledgerFilter, setLedgerFilter] = useState<'all' | 'expense' | 'income'>('all')
  const [search, setSearch] = useState('')
  const [busyId, setBusyId] = useState<string | null>(null)

  // Add entry modal state
  const [category, setCategory] = useState('')
  const [title, setTitle] = useState('')
  const [amount, setAmount] = useState('')
  const [mode, setMode] = useState('upi')
  const [entryDate, setEntryDate] = useState(data.today)
  const [vendor, setVendor] = useState('')
  const [notes, setNotes] = useState('')
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')

  function openAdd(type: 'expense' | 'income') {
    setDialogType(type)
    setCategory(type === 'expense' ? EXPENSE_CATEGORIES[0]! : INCOME_CATEGORIES[0]!)
    setTitle('')
    setAmount('')
    setMode('upi')
    setEntryDate(data.today)
    setVendor('')
    setNotes('')
    setFormError('')
  }

  async function saveEntry(e: React.FormEvent) {
    e.preventDefault()
    if (!dialogType) return
    setFormError('')
    const num = Number(amount)
    if (!title.trim() || title.trim().length < 2) return setFormError('Enter a short description.')
    if (!Number.isFinite(num) || num <= 0) return setFormError('Enter a valid amount in ₹.')

    setSaving(true)
    try {
      const res = await fetch('/api/finance', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          type: dialogType,
          category,
          title: title.trim(),
          amountInr: Math.round(num),
          paymentMode: mode,
          entryDate,
          vendor: vendor.trim() || undefined,
          notes: notes.trim() || undefined,
        }),
      })
      const json = (await res.json()) as { ok?: boolean; error?: string }
      if (!res.ok || !json.ok) {
        setFormError(json.error ?? 'Could not save entry.')
        return
      }
      setDialogType(null)
      router.refresh()
    } catch {
      setFormError('Network error.')
    } finally {
      setSaving(false)
    }
  }

  async function deleteEntry(id: string) {
    if (!window.confirm('Delete this ledger entry?')) return
    setBusyId(id)
    try {
      await fetch(`/api/finance?id=${encodeURIComponent(id)}`, { method: 'DELETE' })
      router.refresh()
    } finally {
      setBusyId(null)
    }
  }

  const maxDaily = Math.max(
    1,
    ...data.dailySeries.map((d) => Math.max(d.revenueInr, d.expenseInr)),
  )
  const maxPay = Math.max(1, ...data.paymentBreakdown.map((p) => p.amountInr))
  const maxExpCat = Math.max(1, ...data.expenseByCategory.map((c) => c.amountInr))

  const visibleEntries = useMemo(() => {
    const q = search.trim().toLowerCase()
    return data.entries.filter((e) => {
      if (ledgerFilter !== 'all' && e.type !== ledgerFilter) return false
      if (!q) return true
      return (
        e.title.toLowerCase().includes(q) ||
        e.category.toLowerCase().includes(q) ||
        (e.vendor ?? '').toLowerCase().includes(q)
      )
    })
  }, [data.entries, ledgerFilter, search])

  const ranges: Array<{ key: FinanceOverview['range']; label: string }> = [
    { key: '7d', label: '7 days' },
    { key: '30d', label: '30 days' },
    { key: '90d', label: '90 days' },
    { key: 'all', label: 'All time' },
  ]

  const isProfit = data.rangeNetProfitInr >= 0

  return (
    <div className="grid gap-6">
      {/* Range switcher + quick actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-full border border-line bg-white p-1">
          {ranges.map((r) => (
            <Link
              key={r.key}
              href={`/dashboard/finance?range=${r.key}`}
              className={cn(
                'rounded-full px-3.5 py-1.5 text-[12.5px] font-semibold transition-colors',
                data.range === r.key ? 'bg-ink text-white' : 'text-muted hover:text-ink',
              )}
            >
              {r.label}
            </Link>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a href="/api/finance" className="dg-btn dg-btn-outline dg-btn-sm">
            <Download className="size-3.5" />
            Export CSV
          </a>
          <button
            type="button"
            onClick={() => openAdd('income')}
            className="dg-btn dg-btn-outline dg-btn-sm"
          >
            <Plus className="size-3.5" />
            Add income
          </button>
          <button
            type="button"
            onClick={() => openAdd('expense')}
            className="dg-btn dg-btn-primary dg-btn-sm"
          >
            <Plus className="size-3.5" />
            Add expense
          </button>
        </div>
      </div>

      {/* Primary KPI strip */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="dg-card p-5">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-semibold uppercase tracking-[0.09em] text-muted">Total revenue</p>
            <ArrowDownLeft className="size-4 text-[#224d28]" />
          </div>
          <p className="mt-3 font-mono text-[30px] font-semibold leading-none tracking-[-0.04em] text-ink tabular-nums">
            {formatInr(data.rangeTotalRevenueInr)}
          </p>
          <p className="mt-2 text-[12px] text-muted">
            Dine-in {formatInr(data.rangeDineInRevenueInr)} · Other {formatInr(data.rangeOtherIncomeInr)}
          </p>
        </div>

        <div className="dg-card p-5">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-semibold uppercase tracking-[0.09em] text-muted">Expenses</p>
            <ArrowUpRight className="size-4 text-red" />
          </div>
          <p className="mt-3 font-mono text-[30px] font-semibold leading-none tracking-[-0.04em] text-ink tabular-nums">
            {formatInr(data.rangeExpensesInr)}
          </p>
          <p className="mt-2 text-[12px] text-muted">
            Today: {formatInr(data.todayExpensesInr)} spent
          </p>
        </div>

        <div className="dg-card p-5">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-semibold uppercase tracking-[0.09em] text-muted">Net profit</p>
            {isProfit ? <TrendingUp className="size-4 text-[#224d28]" /> : <TrendingDown className="size-4 text-red" />}
          </div>
          <p
            className={cn(
              'mt-3 font-mono text-[30px] font-semibold leading-none tracking-[-0.04em] tabular-nums',
              isProfit ? 'text-[#224d28]' : 'text-red',
            )}
          >
            {isProfit ? '' : '−'}
            {formatInr(Math.abs(data.rangeNetProfitInr))}
          </p>
          <p className="mt-2 text-[12px] text-muted">
            Revenue today: {formatInr(data.todayRevenueInr)}
          </p>
        </div>

        <div className="dg-card p-5">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-semibold uppercase tracking-[0.09em] text-muted">Open bills</p>
            <Wallet className="size-4 text-muted" />
          </div>
          <p className="mt-3 font-mono text-[30px] font-semibold leading-none tracking-[-0.04em] text-ink tabular-nums">
            {formatInr(data.openBillsInr)}
          </p>
          <p className="mt-2 text-[12px] text-muted">
            {data.openBillsCount} active {data.openBillsCount === 1 ? 'table' : 'tables'} · {data.paidBillsCount} paid
          </p>
        </div>
      </div>

      {/* Compact tax / AOV strip */}
      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-xl border border-line bg-white px-4 py-3">
          <p className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted">Avg bill (AOV)</p>
          <p className="mt-1 font-mono text-[18px] font-semibold text-ink tabular-nums">{formatInr(data.avgOrderValueInr)}</p>
        </div>
        <div className="rounded-xl border border-line bg-white px-4 py-3">
          <p className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted">GST collected</p>
          <p className="mt-1 font-mono text-[18px] font-semibold text-ink tabular-nums">{formatInr(data.gstCollectedInr)}</p>
        </div>
        <div className="rounded-xl border border-line bg-white px-4 py-3">
          <p className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted">Service charge</p>
          <p className="mt-1 font-mono text-[18px] font-semibold text-ink tabular-nums">{formatInr(data.serviceChargeInr)}</p>
        </div>
      </div>

      {/* 14-day Revenue vs Expense chart + Payment breakdown */}
      <div className="grid gap-5 lg:grid-cols-12">
        <section className="dg-card p-6 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-[16px] font-semibold text-ink">Revenue vs expenses</h2>
              <p className="text-[12px] text-muted">Last 14 days</p>
            </div>
            <div className="flex items-center gap-3 text-[11.5px] text-muted">
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2.5 rounded-sm bg-[#224d28]" /> Revenue
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2.5 rounded-sm bg-red/80" /> Expenses
              </span>
            </div>
          </div>

          <div className="mt-6 flex h-36 items-end gap-1.5 border-b border-line pb-2">
            {data.dailySeries.map((day) => {
              const revH = day.revenueInr > 0 ? Math.max(6, Math.round((day.revenueInr / maxDaily) * 100)) : 2
              const expH = day.expenseInr > 0 ? Math.max(6, Math.round((day.expenseInr / maxDaily) * 100)) : 2
              return (
                <div
                  key={day.day}
                  title={`${formatDateLabel(day.day)} — Rev: ${formatInr(day.revenueInr)} · Exp: ${formatInr(day.expenseInr)}`}
                  className="flex h-full flex-1 items-end justify-center gap-0.5"
                >
                  <span
                    className={cn('w-1/2 rounded-t-[3px]', day.revenueInr > 0 ? 'bg-[#224d28]' : 'bg-stone')}
                    style={{ height: `${revH}%` }}
                  />
                  <span
                    className={cn('w-1/2 rounded-t-[3px]', day.expenseInr > 0 ? 'bg-red/80' : 'bg-stone/70')}
                    style={{ height: `${expH}%` }}
                  />
                </div>
              )
            })}
          </div>
          <div className="mt-2 flex justify-between text-[11px] text-muted">
            <span>{formatDateLabel(data.dailySeries[0]?.day ?? data.today)}</span>
            <span>Today</span>
          </div>
        </section>

        <section className="dg-card p-6 lg:col-span-5">
          <h2 className="text-[16px] font-semibold text-ink">Payment modes</h2>
          <p className="text-[12px] text-muted">Collected revenue by mode</p>
          {data.paymentBreakdown.length === 0 ? (
            <p className="mt-5 rounded-xl bg-paper px-4 py-3 text-[13px] text-muted">
              No paid bills or income entries in this period yet.
            </p>
          ) : (
            <div className="mt-4 grid gap-3.5">
              {data.paymentBreakdown.map((item) => (
                <div key={item.mode}>
                  <div className="flex justify-between text-[13px]">
                    <span className="font-medium text-ink">
                      {item.label} <span className="text-[11.5px] text-muted">({item.count})</span>
                    </span>
                    <span className="font-mono font-semibold tabular-nums">{formatInr(item.amountInr)}</span>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-stone">
                    <div
                      className="h-full rounded-full bg-ink/75"
                      style={{ width: `${Math.max(4, Math.round((item.amountInr / maxPay) * 100))}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Expense breakdown + Top selling dishes */}
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="dg-card p-6">
          <h2 className="text-[16px] font-semibold text-ink">Expenses by category</h2>
          {data.expenseByCategory.length === 0 ? (
            <p className="mt-4 rounded-xl bg-paper px-4 py-3 text-[13px] text-muted">
              No expenses recorded yet. Click <strong>+ Add expense</strong> to log ingredients, salaries, rent, or utilities.
            </p>
          ) : (
            <div className="mt-4 grid gap-3">
              {data.expenseByCategory.map((cat) => (
                <div key={cat.category}>
                  <div className="flex justify-between text-[13px]">
                    <span className="font-medium text-ink">{cat.category}</span>
                    <span className="font-mono font-semibold tabular-nums">{formatInr(cat.amountInr)}</span>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-stone">
                    <div
                      className="h-full rounded-full bg-red/80"
                      style={{ width: `${Math.max(4, Math.round((cat.amountInr / maxExpCat) * 100))}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="dg-card p-6">
          <h2 className="text-[16px] font-semibold text-ink">Top selling dishes</h2>
          {data.topDishes.length === 0 ? (
            <p className="mt-4 rounded-xl bg-paper px-4 py-3 text-[13px] text-muted">
              Paid dine-in orders will automatically rank your highest-earning dishes here.
            </p>
          ) : (
            <ul className="mt-3 divide-y divide-[#efeae3]">
              {data.topDishes.map((dish, i) => (
                <li key={dish.name} className="flex items-center justify-between gap-3 py-2.5 text-[13px]">
                  <span className="min-w-0 truncate font-medium text-ink">
                    <span className="mr-2 font-mono text-[11.5px] text-muted">{i + 1}.</span>
                    {dish.name}
                  </span>
                  <span className="shrink-0 font-mono text-[12.5px] text-muted tabular-nums">
                    {dish.quantity} sold · <strong className="text-ink">{formatInr(dish.revenueInr)}</strong>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Expense & Other Income Ledger (clean thin single-line rows) */}
      <section className="grid gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-1.5">
            {(['all', 'expense', 'income'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setLedgerFilter(f)}
                className={
                  ledgerFilter === f
                    ? 'rounded-full border border-ink bg-ink px-3 py-1 text-[12px] font-semibold text-white'
                    : 'rounded-full border border-line bg-white px-3 py-1 text-[12px] font-medium text-muted hover:text-ink'
                }
              >
                {f === 'all' ? 'All entries' : f === 'expense' ? 'Expenses' : 'Other income'}
              </button>
            ))}
          </div>

          <div className="relative min-w-[200px] max-w-xs flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search title, category, vendor…"
              className="dg-input py-1.5 pl-8 text-[13px]"
            />
          </div>
        </div>

        <div className="overflow-hidden rounded-xl border border-line bg-white">
          {visibleEntries.length === 0 ? (
            <p className="px-5 py-8 text-center text-[13px] text-muted">
              No ledger entries yet for this filter.
            </p>
          ) : (
            <div className="no-scrollbar overflow-x-auto">
              <table className="w-full border-collapse text-[13px]">
                <thead>
                  <tr className="border-b border-line bg-paper/70 text-[10px] font-semibold uppercase tracking-[0.09em] text-muted">
                    <th className="py-2 pl-4 pr-3 text-left font-semibold">Date</th>
                    <th className="px-3 py-2 text-left font-semibold">Description</th>
                    <th className="hidden px-3 py-2 text-left font-semibold md:table-cell">Category</th>
                    <th className="hidden px-3 py-2 text-left font-semibold lg:table-cell">Vendor</th>
                    <th className="px-3 py-2 text-left font-semibold">Mode</th>
                    <th className="px-3 py-2 text-right font-semibold">Amount</th>
                    <th className="py-2 pl-2 pr-4 text-right font-semibold">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#efeae3]">
                  {visibleEntries.map((entry) => (
                    <tr key={entry.id} className="h-11 hover:bg-[#faf8f5]">
                      <td className="whitespace-nowrap py-2 pl-4 pr-3 font-mono text-[12px] text-muted">
                        {entry.entryDate}
                      </td>
                      <td className="max-w-[220px] truncate whitespace-nowrap px-3 py-2 font-medium text-ink">
                        {entry.title}
                      </td>
                      <td className="hidden whitespace-nowrap px-3 py-2 text-[12px] text-muted md:table-cell">
                        {entry.category}
                      </td>
                      <td className="hidden max-w-[160px] truncate whitespace-nowrap px-3 py-2 text-[12px] text-muted lg:table-cell">
                        {entry.vendor || '—'}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2 text-[11.5px] uppercase text-muted">
                        {entry.paymentMode.replace('_', ' ')}
                      </td>
                      <td
                        className={cn(
                          'whitespace-nowrap px-3 py-2 text-right font-mono text-[12.5px] font-semibold tabular-nums',
                          entry.type === 'income' ? 'text-[#224d28]' : 'text-red',
                        )}
                      >
                        {entry.type === 'income' ? '+' : '−'}
                        {formatInr(entry.amountInr)}
                      </td>
                      <td className="whitespace-nowrap py-2 pl-2 pr-4 text-right">
                        <button
                          type="button"
                          disabled={busyId === entry.id}
                          onClick={() => deleteEntry(entry.id)}
                          className="inline-flex size-7 items-center justify-center rounded-full text-muted hover:bg-pink hover:text-red"
                          aria-label={`Delete ${entry.title}`}
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      {/* Add Expense / Income Centered Modal */}
      {dialogType ? (
        <Modal
          eyebrow={dialogType === 'expense' ? 'New expense' : 'Other income'}
          title={dialogType === 'expense' ? 'Log restaurant expense' : 'Log extra income'}
          subtitle="Updates your net profit, daily chart, and CSV export immediately."
          onClose={() => setDialogType(null)}
          widthClass="max-w-md"
        >
          <form onSubmit={saveEntry} className="grid gap-4">
            <label className="block">
              <span className="mb-1.5 block text-[13px] font-semibold">Description *</span>
              <input
                className="dg-input"
                required
                autoFocus
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={dialogType === 'expense' ? 'e.g. Fresh paneer & vegetables' : 'e.g. Sunday private catering'}
              />
            </label>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1.5 block text-[13px] font-semibold">Amount (₹) *</span>
                <input
                  type="number"
                  min={1}
                  required
                  className="dg-input font-mono"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="2500"
                />
              </label>
              <label className="block">
                <span className="mb-1.5 block text-[13px] font-semibold">Date *</span>
                <input
                  type="date"
                  required
                  className="dg-input font-mono"
                  value={entryDate}
                  onChange={(e) => setEntryDate(e.target.value)}
                />
              </label>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <SelectMenu
                label="Category"
                options={(dialogType === 'expense' ? EXPENSE_CATEGORIES : INCOME_CATEGORIES).map((c) => ({
                  value: c,
                  label: c,
                }))}
                defaultValue={category}
                onChange={setCategory}
              />
              <SelectMenu
                label="Payment mode"
                options={MODE_OPTIONS}
                defaultValue={mode}
                onChange={setMode}
              />
            </div>

            <label className="block">
              <span className="mb-1.5 block text-[13px] font-semibold">
                Vendor / source <span className="font-normal text-muted">(optional)</span>
              </span>
              <input
                className="dg-input"
                value={vendor}
                onChange={(e) => setVendor(e.target.value)}
                placeholder={dialogType === 'expense' ? 'e.g. Metro Cash & Carry' : 'e.g. Zomato payout'}
              />
            </label>

            <label className="block">
              <span className="mb-1.5 block text-[13px] font-semibold">
                Notes <span className="font-normal text-muted">(optional)</span>
              </span>
              <input
                className="dg-input"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Bill ref or remark…"
              />
            </label>

            {formError ? <p className="text-[12.5px] font-medium text-red">{formError}</p> : null}

            <div className="flex justify-end gap-2 border-t border-line pt-4">
              <button type="button" onClick={() => setDialogType(null)} className="dg-btn dg-btn-outline dg-btn-sm">
                Cancel
              </button>
              <button type="submit" disabled={saving} className="dg-btn dg-btn-primary dg-btn-sm">
                {saving ? 'Saving…' : dialogType === 'expense' ? 'Save expense' : 'Save income'}
              </button>
            </div>
          </form>
        </Modal>
      ) : null}
    </div>
  )
}
