'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowRight, Download, Plus, Search, Settings2, Upload } from 'lucide-react'
import { RestoreBackupModal } from '@/components/agency/restore-backup-modal'
import { Modal } from '@/components/ui/modal'
import { SelectMenu } from '@/components/ui/select-menu'
import { toast as appToast } from '@/components/ui/toast'
import { formatInr } from '@/lib/format'
import { PLANS, type PlanKey } from '@/lib/billing'
import type { AgencyOverviewData, AgencySubAccountSummary } from '@/lib/agency/service'
import { cn } from '@/lib/utils'

const STATUS_FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'active', label: 'Active' },
  { key: 'trial', label: 'Trial' },
  { key: 'due_7d', label: 'Due in 7d' },
  { key: 'suspended', label: 'Paused' },
  { key: 'pending_otp', label: 'Pending OTP' },
] as const

function isDueSoon(endIso: string | null): boolean {
  if (!endIso) return false
  const ms = new Date(endIso).getTime() - Date.now()
  return ms >= -86_400_000 && ms <= 7 * 86_400_000
}

type StatusFilter = (typeof STATUS_FILTERS)[number]['key']

function StatusText({ status }: { status: AgencySubAccountSummary['accountStatus'] }) {
  if (status === 'active') {
    return <span className="text-[12px] font-medium text-[#1f6a32]">Active</span>
  }
  if (status === 'suspended') {
    return <span className="text-[12px] font-medium text-red">Paused</span>
  }
  return <span className="text-[12px] font-medium text-amber-700">Trial</span>
}

export function AgencyAccountsDashboard({
  initialData,
  defaultPlan,
  primaryColor,
  appDomain,
  canRestore = false,
}: {
  initialData: AgencyOverviewData
  defaultPlan: PlanKey
  primaryColor: string
  appDomain: string
  canRestore?: boolean
}) {
  const router = useRouter()
  const [data, setData] = useState(initialData)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [planFilter, setPlanFilter] = useState('all')
  const [switchingId, setSwitchingId] = useState<string | null>(null)
  const [showCreate, setShowCreate] = useState(false)
  const [showRestore, setShowRestore] = useState(false)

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
      if (statusFilter === 'due_7d' && !isDueSoon(a.subscription.currentPeriodEnd)) return false
      if (
        statusFilter !== 'all' &&
        statusFilter !== 'pending_otp' &&
        statusFilter !== 'due_7d' &&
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

  async function switchIntoAccount(restaurantId: string) {
    setSwitchingId(restaurantId)
    try {
      const res = await fetch('/api/agency/switch', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ restaurantId }),
      })
      if (res.ok) {
        window.location.href = '/dashboard'
      }
    } finally {
      setSwitchingId(null)
    }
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
      appToast.success(
        `Created ${json.slug} · ${
          json.welcomeEmailStatus === 'sent'
            ? 'Welcome email sent.'
            : 'Ready for owner OTP login.'
        }`,
        5000,
      )
      await refreshList()
      router.refresh()
    } catch {
      setCreateError('Network error. Please try again.')
    } finally {
      setCreating(false)
    }
  }

  return (
    <div className="grid gap-5">
      {/* Compact Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-[20px] font-semibold tracking-tight text-ink">Sub-Accounts</h1>
          <p className="mt-0.5 text-[13px] text-muted">
            Switch directly into any outlet dashboard or manage billing and access.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canRestore ? (
            <button
              type="button"
              onClick={() => setShowRestore(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line bg-white px-3 text-[12.5px] font-medium text-ink transition-colors hover:border-ink/30"
            >
              <Upload className="size-3.5 text-muted" aria-hidden="true" />
              Restore Backup
            </button>
          ) : null}
          <a
            href="/api/agency/export"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line bg-white px-3 text-[12.5px] font-medium text-ink transition-colors hover:border-ink/30"
          >
            <Download className="size-3.5 text-muted" aria-hidden="true" />
            Export CSV
          </a>
          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg px-3.5 text-[13px] font-medium text-white transition-opacity hover:opacity-90"
            style={{ backgroundColor: primaryColor }}
          >
            <Plus className="size-4" aria-hidden="true" />
            New Sub-Account
          </button>
        </div>
      </div>

      {/* Minimal Flat KPI Strip */}
      <div className="grid grid-cols-2 divide-y divide-line overflow-hidden rounded-xl border border-line bg-white sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        {[
          { label: 'Accounts', value: String(data.kpis.totalAccounts) },
          { label: 'MRR', value: formatInr(data.kpis.mrrInr) },
          { label: 'Orders (30d)', value: String(data.kpis.orders30d) },
          { label: 'Guests', value: String(data.kpis.totalGuests) },
        ].map((stat) => (
          <div key={stat.label} className="px-4 py-3.5">
            <p className="text-[11.5px] text-muted">{stat.label}</p>
            <p className="mt-1 text-[22px] font-semibold tracking-tight text-ink tabular-nums">
              {stat.value}
            </p>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1">
          {STATUS_FILTERS.map((f) => {
            const active = statusFilter === f.key
            const count =
              f.key === 'all'
                ? data.accounts.length
                : f.key === 'pending_otp'
                  ? data.accounts.filter((a) => !a.owner?.emailVerifiedAt).length
                  : f.key === 'due_7d'
                    ? data.accounts.filter((a) => isDueSoon(a.subscription.currentPeriodEnd)).length
                    : data.accounts.filter((a) => a.accountStatus === f.key).length
            return (
              <button
                key={f.key}
                type="button"
                onClick={() => setStatusFilter(f.key)}
                className={cn(
                  'rounded-md px-2.5 py-1 text-[12px] font-medium transition-colors',
                  active
                    ? 'bg-ink text-white'
                    : 'text-muted hover:bg-white hover:text-ink',
                )}
              >
                {f.label} <span className={cn('ml-0.5 tabular-nums', active ? 'text-white/70' : 'text-muted/70')}>{count}</span>
              </button>
            )
          })}
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative w-full sm:w-60">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, city, owner…"
              className="h-8.5 w-full rounded-lg border border-line bg-white pl-8 pr-3 text-[12.5px] text-ink placeholder:text-muted focus:border-ink/40 focus:outline-none"
            />
          </div>
          <div className="w-full sm:w-44">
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

      {/* Flat Clean Table */}
      <div className="w-full min-w-0 overflow-hidden rounded-xl border border-line bg-white">
        <div className="w-full overflow-x-auto no-scrollbar">
          <table className="w-full table-fixed border-collapse text-left">
            <thead>
              <tr className="border-b border-line bg-paper/50 text-[11px] font-medium text-muted">
                <th className="w-[28%] px-3.5 py-2.5 sm:w-[24%]">Outlet</th>
                <th className="hidden w-[22%] px-2.5 py-2.5 lg:table-cell">Owner</th>
                <th className="hidden w-[14%] px-2.5 py-2.5 md:table-cell">Plan</th>
                <th className="w-[14%] px-2.5 py-2.5 sm:w-[10%]">Status</th>
                <th className="hidden w-[9%] px-2.5 py-2.5 text-right sm:table-cell">Orders</th>
                <th className="hidden w-[11%] px-2.5 py-2.5 text-right sm:table-cell">Revenue</th>
                <th className="w-[34%] px-3.5 py-2.5 text-right sm:w-[16%]">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line/70 text-[12.5px]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-[13px] text-muted">
                    No sub-accounts found.
                  </td>
                </tr>
              ) : (
                filtered.map((acct) => (
                  <tr
                    key={acct.id}
                    className="h-12 bg-white transition-colors hover:bg-paper/45"
                  >
                    <td className="px-3.5 py-2">
                      <div className="flex min-w-0 items-center gap-2">
                        {acct.logoUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={acct.logoUrl}
                            alt=""
                            className="size-7 shrink-0 rounded-md border border-line object-cover"
                          />
                        ) : (
                          <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-stone text-[10px] font-semibold text-ink">
                            {acct.name.slice(0, 2).toUpperCase()}
                          </span>
                        )}
                        <div className="min-w-0 flex-1 overflow-hidden">
                          <p className="truncate font-medium text-ink" title={acct.name}>{acct.name}</p>
                          <p className="truncate text-[11px] text-muted">
                            {acct.city} · /{acct.slug}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="hidden truncate px-2.5 py-2 lg:table-cell" title={acct.owner?.email ?? ''}>
                      <span className="text-ink/85">{acct.owner?.email ?? '—'}</span>
                      {!acct.owner?.emailVerifiedAt ? (
                        <span className="ml-1 text-[10px] font-medium text-amber-700">· OTP</span>
                      ) : null}
                    </td>
                    <td className="hidden truncate px-2.5 py-2 text-muted md:table-cell">
                      {acct.subscription.planName}
                    </td>
                    <td className="truncate px-2.5 py-2">
                      <StatusText status={acct.accountStatus} />
                    </td>
                    <td className="hidden truncate px-2.5 py-2 text-right text-ink tabular-nums sm:table-cell">
                      {acct.stats.orders30d}
                    </td>
                    <td className="hidden truncate px-2.5 py-2 text-right text-ink tabular-nums sm:table-cell">
                      {formatInr(acct.stats.revenue30dInr)}
                    </td>
                    <td className="px-3.5 py-2 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <Link
                          href={`/agency/accounts/${acct.id}`}
                          className="inline-flex h-7 items-center gap-1 rounded-md border border-line bg-white px-2 text-[11.5px] font-medium text-muted transition-colors hover:border-ink/30 hover:text-ink"
                          title="Manage settings"
                        >
                          <Settings2 className="size-3" aria-hidden="true" />
                          <span className="hidden xl:inline">Manage</span>
                        </Link>
                        <button
                          type="button"
                          disabled={switchingId === acct.id}
                          onClick={() => switchIntoAccount(acct.id)}
                          className="inline-flex h-7 items-center gap-1 rounded-md bg-ink px-2.5 text-[11.5px] font-medium text-white transition-opacity hover:opacity-85 disabled:opacity-50"
                        >
                          {switchingId === acct.id ? '…' : 'Open'}
                          <ArrowRight className="size-3" aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Sub-Account Modal */}
      {showCreate ? (
        <Modal
          title="New sub-account"
          subtitle={`Owner verifies access via Email OTP at ${appDomain}/login. No password is shared.`}
          onClose={() => setShowCreate(false)}
          widthClass="max-w-xl"
        >
          <form onSubmit={handleCreate} className="grid gap-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="grid gap-1">
                <span className="text-[12px] font-medium text-ink">Restaurant name *</span>
                <input
                  required
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  placeholder="Spice Courtyard"
                  className="dg-input"
                />
              </label>
              <label className="grid gap-1">
                <span className="text-[12px] font-medium text-ink">Slug (optional)</span>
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
                <span className="text-[12px] font-medium text-ink">City *</span>
                <input
                  required
                  value={form.city}
                  onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))}
                  placeholder="Mumbai"
                  className="dg-input"
                />
              </label>
              <label className="grid gap-1">
                <span className="text-[12px] font-medium text-ink">Locality</span>
                <input
                  value={form.locality}
                  onChange={(e) => setForm((f) => ({ ...f, locality: e.target.value }))}
                  placeholder="Bandra West"
                  className="dg-input"
                />
              </label>
              <label className="grid gap-1">
                <span className="text-[12px] font-medium text-ink">Cuisine *</span>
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
                <span className="text-[12px] font-medium text-ink">Owner name *</span>
                <input
                  required
                  value={form.ownerName}
                  onChange={(e) => setForm((f) => ({ ...f, ownerName: e.target.value }))}
                  placeholder="Rohan Mehta"
                  className="dg-input"
                />
              </label>
              <label className="grid gap-1">
                <span className="text-[12px] font-medium text-ink">Owner phone *</span>
                <input
                  required
                  value={form.phone}
                  onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                  placeholder="+91 98765 43210"
                  className="dg-input"
                />
              </label>
              <label className="grid gap-1 sm:col-span-2">
                <span className="text-[12px] font-medium text-ink">Owner email *</span>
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
              <SelectMenu
                label="Status"
                defaultValue={form.accountStatus}
                onChange={(v) =>
                  setForm((f) => ({ ...f, accountStatus: v as 'trial' | 'active' }))
                }
                options={[
                  { value: 'trial', label: 'Trial' },
                  { value: 'active', label: 'Active' },
                ]}
              />
              <label className="grid gap-1">
                <span className="text-[13px] font-semibold text-ink">Fee (₹/mo)</span>
                <input
                  type="number"
                  min={0}
                  value={form.amountInr}
                  onChange={(e) => setForm((f) => ({ ...f, amountInr: e.target.value }))}
                  placeholder="Default"
                  className="dg-input"
                />
              </label>
            </div>

            <label className="grid gap-1">
              <span className="text-[12px] font-medium text-ink">Internal notes</span>
              <textarea
                rows={2}
                value={form.agencyNotes}
                onChange={(e) => setForm((f) => ({ ...f, agencyNotes: e.target.value }))}
                placeholder="Onboarding details or launch date…"
                className="dg-input min-h-[64px] py-2"
              />
            </label>

            <label className="flex items-center gap-2 text-[12.5px] text-ink">
              <input
                type="checkbox"
                checked={form.sendWelcomeEmail}
                onChange={(e) => setForm((f) => ({ ...f, sendWelcomeEmail: e.target.checked }))}
                className="size-4 accent-red"
              />
              Send welcome email with login link
            </label>

            {createError ? (
              <p className="rounded-lg border border-red/25 bg-red/[0.06] px-3 py-2 text-[12.5px] text-red">
                {createError}
              </p>
            ) : null}

            <div className="flex items-center justify-end gap-2 pt-1">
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
                className="inline-flex h-9 items-center rounded-lg px-4 text-[13px] font-medium text-white disabled:opacity-50"
                style={{ backgroundColor: primaryColor }}
              >
                {creating ? 'Creating…' : 'Create account'}
              </button>
            </div>
          </form>
        </Modal>
      ) : null}

      {showRestore ? (
        <RestoreBackupModal
          onClose={() => setShowRestore(false)}
          onRestored={() => {
            setShowRestore(false)
            void refreshList()
            router.refresh()
          }}
        />
      ) : null}
    </div>
  )
}
