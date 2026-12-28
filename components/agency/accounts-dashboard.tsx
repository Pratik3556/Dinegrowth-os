'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  ArrowUpRight,
  Building2,
  CheckCircle2,
  Clock,
  IndianRupee,
  PauseCircle,
  Plus,
  Search,
  ShoppingBag,
  Users,
} from 'lucide-react'
import { PageHeader } from '@/components/ui/brand'
import { Modal } from '@/components/ui/modal'
import { SelectMenu } from '@/components/ui/select-menu'
import { formatInr } from '@/lib/format'
import { PLANS, type PlanKey } from '@/lib/billing'
import type { AgencyOverviewData, AgencySubAccountSummary } from '@/lib/agency/service'
import { cn } from '@/lib/utils'

const STATUS_FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'active', label: 'Active' },
  { key: 'trial', label: 'Trial' },
  { key: 'suspended', label: 'Suspended' },
  { key: 'pending_otp', label: 'Pending OTP' },
] as const

type StatusFilter = (typeof STATUS_FILTERS)[number]['key']

function StatusBadge({ status }: { status: AgencySubAccountSummary['accountStatus'] }) {
  if (status === 'active') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-[#e8f5eb] px-2.5 py-0.5 text-[11px] font-semibold text-[#1f6a32]">
        <span className="size-1.5 rounded-full bg-[#2a7a3b]" aria-hidden="true" />
        Active
      </span>
    )
  }
  if (status === 'suspended') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-red/[0.08] px-2.5 py-0.5 text-[11px] font-semibold text-red">
        <PauseCircle className="size-3" aria-hidden="true" />
        Suspended
      </span>
    )
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
      <Clock className="size-3" aria-hidden="true" />
      Trial
    </span>
  )
}

export function AgencyAccountsDashboard({
  initialData,
  defaultPlan,
  primaryColor,
  appDomain,
}: {
  initialData: AgencyOverviewData
  defaultPlan: PlanKey
  primaryColor: string
  appDomain: string
}) {
  const router = useRouter()
  const [data, setData] = useState(initialData)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [planFilter, setPlanFilter] = useState('all')
  const [showCreate, setShowCreate] = useState(false)
  const [toast, setToast] = useState<string | null>(null)

  // Create form state
  const [form, setForm] = useState({
    name: '',
    slug: '',
    city: '',
    locality: '',
    cuisine: '',
    format: 'Full-service restaurant',
    phone: '',
    ownerName: '',
    ownerEmail: '',
    plan: defaultPlan,
    accountStatus: 'trial' as 'trial' | 'active',
    amountInr: '',
    agencyNotes: '',
    sendWelcomeEmail: true,
  })
  const [creating, setCreating] = useState(false)
  const [createError, setCreateError] = useState<string | null>(null)

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return data.accounts.filter((a) => {
      if (statusFilter === 'pending_otp' && a.owner?.emailVerifiedAt) return false
      if (
        statusFilter !== 'all' &&
        statusFilter !== 'pending_otp' &&
        a.accountStatus !== statusFilter
      ) {
        return false
      }
      if (planFilter !== 'all' && a.subscription.plan !== planFilter) return false
      if (!q) return true
      return (
        a.name.toLowerCase().includes(q) ||
        a.slug.toLowerCase().includes(q) ||
        a.city.toLowerCase().includes(q) ||
        (a.owner?.email.toLowerCase().includes(q) ?? false) ||
        (a.owner?.name?.toLowerCase().includes(q) ?? false)
      )
    })
  }, [data.accounts, search, statusFilter, planFilter])

  async function refreshList() {
    const res = await fetch('/api/agency/accounts')
    if (!res.ok) return
    const next = (await res.json()) as { ok: boolean } & AgencyOverviewData
    if (next.ok) setData({ kpis: next.kpis, accounts: next.accounts })
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault()
    setCreating(true)
    setCreateError(null)
    try {
      const payload = {
        ...form,
        amountInr: form.amountInr.trim() ? Number(form.amountInr) : undefined,
      }
      const res = await fetch('/api/agency/accounts', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const json = (await res.json()) as {
        ok?: boolean
        error?: string
        slug?: string
        welcomeEmailStatus?: string
      }
      if (!res.ok || !json.ok) {
        setCreateError(json.error ?? 'Could not create sub-account.')
        return
      }
      setShowCreate(false)
      setForm({
        name: '',
        slug: '',
        city: '',
        locality: '',
        cuisine: '',
        format: 'Full-service restaurant',
        phone: '',
        ownerName: '',
        ownerEmail: '',
        plan: defaultPlan,
        accountStatus: 'trial',
        amountInr: '',
        agencyNotes: '',
        sendWelcomeEmail: true,
      })
      setToast(
        `Created "${json.slug}" · ${
          json.welcomeEmailStatus === 'sent'
            ? 'Welcome email sent (client verifies via OTP).'
            : 'Client can verify via Email OTP on login.'
        }`,
      )
      setTimeout(() => setToast(null), 5000)
      await refreshList()
      router.refresh()
    } catch {
      setCreateError('Network error. Please try again.')
    } finally {
      setCreating(false)
    }
  }

  const kpiCards = [
    {
      label: 'Sub-Accounts',
      value: String(data.kpis.totalAccounts),
      sub: `${data.kpis.activeAccounts} active · ${data.kpis.trialAccounts} trial · ${data.kpis.suspendedAccounts} paused`,
      icon: Building2,
    },
    {
      label: 'Agency MRR',
      value: formatInr(data.kpis.mrrInr),
      sub: 'From active sub-accounts',
      icon: IndianRupee,
    },
    {
      label: 'Orders (30d)',
      value: String(data.kpis.orders30d),
      sub: `${formatInr(data.kpis.revenue30dInr)} settled dine-in`,
      icon: ShoppingBag,
    },
    {
      label: 'Total Guests',
      value: String(data.kpis.totalGuests),
      sub: `${data.kpis.verifiedOwners}/${data.kpis.totalAccounts} owners OTP verified`,
      icon: Users,
    },
  ]

  return (
    <div className="grid gap-6">
      <PageHeader
        eyebrow="Agency Command Center"
        title="Restaurant sub-accounts"
        description={`Provision, configure, and monitor every client outlet from one place. Clients sign in separately at ${appDomain} using mandatory Email OTP.`}
        actions={
          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="dg-btn dg-btn-primary dg-btn-sm"
            style={{ backgroundColor: primaryColor }}
          >
            <Plus className="size-4" aria-hidden="true" />
            Create Sub-Account
          </button>
        }
      />

      {toast ? (
        <div className="flex items-center gap-2 rounded-xl border border-[#b9dfc1] bg-[#e8f5eb] px-4 py-2.5 text-[13px] font-medium text-[#1f6a32]">
          <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
          <span>{toast}</span>
        </div>
      ) : null}

      {/* KPI Strip */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {kpiCards.map((card) => {
          const Icon = card.icon
          return (
            <div key={card.label} className="dg-card p-5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-semibold uppercase tracking-[0.09em] text-muted">
                  {card.label}
                </p>
                <Icon className="size-4 text-muted" aria-hidden="true" />
              </div>
              <p className="mt-2 font-display text-[30px] leading-none text-ink tabular-nums">
                {card.value}
              </p>
              <p className="mt-2 text-[12px] text-muted">{card.sub}</p>
            </div>
          )
        })}
      </div>

      {/* Filters Toolbar */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          {STATUS_FILTERS.map((f) => {
            const active = statusFilter === f.key
            const count =
              f.key === 'all'
                ? data.accounts.length
                : f.key === 'pending_otp'
                  ? data.accounts.filter((a) => !a.owner?.emailVerifiedAt).length
                  : data.accounts.filter((a) => a.accountStatus === f.key).length
            return (
              <button
                key={f.key}
                type="button"
                onClick={() => setStatusFilter(f.key)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[12px] font-semibold transition-colors',
                  active
                    ? 'border-ink bg-ink text-white'
                    : 'border-line bg-white text-muted hover:border-ink/40 hover:text-ink',
                )}
              >
                {f.label}
                <span className={cn('tabular-nums text-[11px]', active ? 'text-white/75' : 'text-muted/80')}>
                  {count}
                </span>
              </button>
            )
          })}
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative w-full sm:w-64">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search outlet, slug, owner…"
              className="dg-input h-9.5 py-0 pl-8.5 text-[13px]"
            />
          </div>
          <div className="w-full sm:w-48">
            <SelectMenu
              defaultValue={planFilter}
              onChange={setPlanFilter}
              options={[
                { value: 'all', label: 'All plans' },
                ...PLANS.map((p) => ({ value: p.key, label: p.name })),
              ]}
            />
          </div>
        </div>
      </div>

      {/* Razor-thin Sub-Account Table */}
      <div className="dg-card overflow-hidden">
        <div className="no-scrollbar overflow-x-auto">
          <table className="w-full min-w-[820px] border-collapse text-left">
            <thead>
              <tr className="border-b border-line bg-paper/70 text-[10.5px] font-semibold uppercase tracking-[0.09em] text-muted">
                <th className="px-4 py-2.5">Outlet</th>
                <th className="px-3 py-2.5">Owner / OTP</th>
                <th className="px-3 py-2.5">Plan</th>
                <th className="px-3 py-2.5">Status</th>
                <th className="px-3 py-2.5 text-right">Orders 30d</th>
                <th className="px-3 py-2.5 text-right">Revenue 30d</th>
                <th className="px-3 py-2.5 text-right">Guests</th>
                <th className="px-4 py-2.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line/80 text-[13px]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-12 text-center text-[13.5px] text-muted">
                    No sub-accounts match your current filter.
                  </td>
                </tr>
              ) : (
                filtered.map((acct) => (
                  <tr
                    key={acct.id}
                    onClick={() => router.push(`/agency/accounts/${acct.id}`)}
                    className="h-12 cursor-pointer bg-white transition-colors hover:bg-paper/65"
                  >
                    <td className="px-4 py-2">
                      <div className="flex items-center gap-2.5">
                        {acct.logoUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={acct.logoUrl}
                            alt=""
                            className="size-7 shrink-0 rounded-md border border-line object-cover"
                          />
                        ) : (
                          <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-stone text-[10px] font-bold text-ink">
                            {acct.name.slice(0, 2).toUpperCase()}
                          </span>
                        )}
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-ink">{acct.name}</p>
                          <p className="truncate text-[11px] text-muted">
                            {acct.city} · /{acct.slug}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex items-center gap-2">
                        <span className="truncate max-w-[170px] text-ink/85">
                          {acct.owner?.email ?? '—'}
                        </span>
                        {acct.owner?.emailVerifiedAt ? (
                          <span className="shrink-0 rounded-full bg-[#e8f5eb] px-1.5 py-0.5 text-[10px] font-semibold text-[#1f6a32]">
                            Verified
                          </span>
                        ) : (
                          <span className="shrink-0 rounded-full bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                            Pending OTP
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      <span className="text-ink">{acct.subscription.planName}</span>
                      <span className="ml-1.5 text-[11px] text-muted tabular-nums">
                        {formatInr(acct.subscription.amountInr)}/mo
                      </span>
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      <StatusBadge status={acct.accountStatus} />
                    </td>
                    <td className="px-3 py-2 text-right font-medium text-ink tabular-nums">
                      {acct.stats.orders30d}
                    </td>
                    <td className="px-3 py-2 text-right font-medium text-ink tabular-nums">
                      {formatInr(acct.stats.revenue30dInr)}
                    </td>
                    <td className="px-3 py-2 text-right text-muted tabular-nums">
                      {acct.stats.guestsCount}
                    </td>
                    <td
                      className="px-4 py-2 text-right whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <Link
                        href={`/agency/accounts/${acct.id}`}
                        className="inline-flex items-center gap-1 rounded-full border border-line bg-white px-2.5 py-1 text-[11.5px] font-semibold text-ink transition-colors hover:border-ink/40"
                      >
                        Manage
                        <ArrowUpRight className="size-3" aria-hidden="true" />
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Client Sub-Account Modal */}
      {showCreate ? (
        <Modal
          eyebrow="Client provisioning"
          title="Create restaurant sub-account"
          subtitle="No password is shared. The owner receives a welcome email and verifies access using a 6-digit OTP at login."
          onClose={() => setShowCreate(false)}
          widthClass="max-w-xl"
        >
          <form onSubmit={handleCreate} className="grid gap-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="grid gap-1">
                <span className="text-[12.5px] font-semibold text-ink">Restaurant name *</span>
                <input
                  required
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  placeholder="Spice Courtyard"
                  className="dg-input"
                />
              </label>
              <label className="grid gap-1">
                <span className="text-[12.5px] font-semibold text-ink">Slug (optional)</span>
                <input
                  value={form.slug}
                  onChange={(e) => setForm((f) => ({ ...f, slug: e.target.value }))}
                  placeholder="auto-generated"
                  className="dg-input"
                />
              </label>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <label className="grid gap-1">
                <span className="text-[12.5px] font-semibold text-ink">City *</span>
                <input
                  required
                  value={form.city}
                  onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))}
                  placeholder="Mumbai"
                  className="dg-input"
                />
              </label>
              <label className="grid gap-1">
                <span className="text-[12.5px] font-semibold text-ink">Locality</span>
                <input
                  value={form.locality}
                  onChange={(e) => setForm((f) => ({ ...f, locality: e.target.value }))}
                  placeholder="Bandra West"
                  className="dg-input"
                />
              </label>
              <label className="grid gap-1">
                <span className="text-[12.5px] font-semibold text-ink">Cuisine *</span>
                <input
                  required
                  value={form.cuisine}
                  onChange={(e) => setForm((f) => ({ ...f, cuisine: e.target.value }))}
                  placeholder="North Indian"
                  className="dg-input"
                />
              </label>
            </div>

            <div className="grid gap-3 border-t border-line pt-4 sm:grid-cols-2">
              <label className="grid gap-1">
                <span className="text-[12.5px] font-semibold text-ink">Owner full name *</span>
                <input
                  required
                  value={form.ownerName}
                  onChange={(e) => setForm((f) => ({ ...f, ownerName: e.target.value }))}
                  placeholder="Rohan Mehta"
                  className="dg-input"
                />
              </label>
              <label className="grid gap-1">
                <span className="text-[12.5px] font-semibold text-ink">Owner phone *</span>
                <input
                  required
                  value={form.phone}
                  onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                  placeholder="+91 98765 43210"
                  className="dg-input"
                />
              </label>
              <label className="grid gap-1 sm:col-span-2">
                <span className="text-[12.5px] font-semibold text-ink">
                  Owner email (OTP verification) *
                </span>
                <input
                  type="email"
                  required
                  value={form.ownerEmail}
                  onChange={(e) => setForm((f) => ({ ...f, ownerEmail: e.target.value }))}
                  placeholder="rohan@restaurant.in"
                  className="dg-input"
                />
              </label>
            </div>

            <div className="grid gap-3 border-t border-line pt-4 sm:grid-cols-3">
              <div>
                <SelectMenu
                  label="Plan"
                  defaultValue={form.plan}
                  onChange={(v) => setForm((f) => ({ ...f, plan: v as PlanKey }))}
                  options={PLANS.map((p) => ({
                    value: p.key,
                    label: p.name,
                    hint: `${formatInr(p.priceInr)}/mo`,
                  }))}
                />
              </div>
              <div>
                <SelectMenu
                  label="Account status"
                  defaultValue={form.accountStatus}
                  onChange={(v) =>
                    setForm((f) => ({ ...f, accountStatus: v as 'trial' | 'active' }))
                  }
                  options={[
                    { value: 'trial', label: 'Trial' },
                    { value: 'active', label: 'Active (paid)' },
                  ]}
                />
              </div>
              <label className="grid gap-1">
                <span className="text-[13px] font-semibold text-ink">Monthly fee (₹)</span>
                <input
                  type="number"
                  min={0}
                  value={form.amountInr}
                  onChange={(e) => setForm((f) => ({ ...f, amountInr: e.target.value }))}
                  placeholder="Default plan"
                  className="dg-input"
                />
              </label>
            </div>

            <label className="grid gap-1">
              <span className="text-[12.5px] font-semibold text-ink">
                Internal agency notes (private)
              </span>
              <textarea
                rows={2}
                value={form.agencyNotes}
                onChange={(e) => setForm((f) => ({ ...f, agencyNotes: e.target.value }))}
                placeholder="Onboarding checklist, sales owner, promised launch date…"
                className="dg-input min-h-[68px] py-2"
              />
            </label>

            <label className="flex items-center gap-2 text-[13px] text-ink">
              <input
                type="checkbox"
                checked={form.sendWelcomeEmail}
                onChange={(e) => setForm((f) => ({ ...f, sendWelcomeEmail: e.target.checked }))}
                className="size-4 accent-red"
              />
              Send welcome email instructing owner to verify Email OTP at {appDomain}/login
            </label>

            {createError ? (
              <p className="rounded-lg border border-red/25 bg-red/[0.06] px-3 py-2 text-[12.5px] font-medium text-red">
                {createError}
              </p>
            ) : null}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="dg-btn dg-btn-outline dg-btn-sm"
                disabled={creating}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={creating}
                className="dg-btn dg-btn-primary dg-btn-sm"
                style={{ backgroundColor: primaryColor }}
              >
                {creating ? 'Provisioning…' : 'Create Sub-Account'}
              </button>
            </div>
          </form>
        </Modal>
      ) : null}
    </div>
  )
}
