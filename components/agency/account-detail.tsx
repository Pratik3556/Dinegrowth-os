'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Circle,
  Copy,
  Download,
  ExternalLink,
  Mail,
  Save,
  Trash2,
  Upload,
} from 'lucide-react'
import { RestoreBackupModal } from '@/components/agency/restore-backup-modal'
import { toast } from '@/components/ui/toast'
import { DatePicker } from '@/components/ui/date-picker'
import { Modal } from '@/components/ui/modal'
import { SelectMenu } from '@/components/ui/select-menu'
import { PLANS, type PlanKey } from '@/lib/billing'
import type { AgencySubAccountDetail, WipeScope } from '@/lib/agency/service'
import { formatDateTimeIST, formatInr } from '@/lib/format'
import type { AccountStatus } from '@/lib/db/schema'

const FEATURE_TOGGLES: Array<{
  key: keyof Pick<
    AgencySubAccountDetail['orderConfig'],
    | 'enable3dFloorMap'
    | 'enableFloorMap'
    | 'enableTableBookings'
    | 'enableDineInOrdering'
    | 'enableWaiterPortal'
    | 'enableKitchenPortal'
    | 'enableVouchers'
    | 'enablePrivateDining'
    | 'enableQrStudio'
    | 'enableReviews'
    | 'enableFinance'
    | 'enablePayments'
    | 'enableStaffPortal'
    | 'enableLinks'
    | 'enableAutomation'
    | 'enableAnalytics'
  >
  label: string
  description: string
  highlight?: boolean
}> = [
  {
    key: 'enable3dFloorMap',
    label: '3D Live Floor Map',
    description: 'Off shows normal 2D map only. Enable to unlock realistic 3D view.',
    highlight: true,
  },
  { key: 'enableFloorMap', label: 'Floor Map', description: 'Live table status grid (2D by default)' },
  { key: 'enableTableBookings', label: 'Table Bookings', description: 'Direct online reservations & host stand' },
  { key: 'enableDineInOrdering', label: 'Dine-in QR Ordering', description: 'Table QR menu & live cart checkout' },
  { key: 'enableWaiterPortal', label: 'Waiter Portal', description: 'Order verification, alerts & bill desk' },
  { key: 'enableKitchenPortal', label: 'Kitchen KDS', description: 'Real-time cooking queue & stock toggles' },
  { key: 'enableVouchers', label: 'Vouchers & Offers', description: 'Digital gift cards & redemption desk' },
  { key: 'enablePrivateDining', label: 'Private Dining', description: 'Event & catering enquiry funnel' },
  { key: 'enableQrStudio', label: 'QR Studio', description: 'Custom QR posters & table downloads' },
  { key: 'enableReviews', label: 'Reviews', description: 'Feedback capture & Google review flow' },
  { key: 'enableFinance', label: 'Finances', description: 'Daily ledger, expenses & settlements' },
  { key: 'enablePayments', label: 'Payments (UPI)', description: 'UPI merchant QR setup & split payments' },
  { key: 'enableStaffPortal', label: 'My Staff & Shifts', description: 'Staff accounts, invites & shift hours' },
  { key: 'enableLinks', label: 'Tracking Links', description: 'Attribution links & click tracking' },
  { key: 'enableAutomation', label: 'Automations', description: 'WhatsApp rules & reminders' },
  { key: 'enableAnalytics', label: 'Analytics', description: 'Revenue, covers & guest reports' },
]

const WIPE_OPTIONS: Array<{ key: WipeScope; label: string; description: string }> = [
  {
    key: 'orders',
    label: 'Orders, table sessions & floor alerts',
    description: 'Orders, line items, order history, active table sessions & waiter pings',
  },
  {
    key: 'menu',
    label: 'Menu categories & dishes',
    description: 'All menu items, pricing, descriptions & categories',
  },
  {
    key: 'tables',
    label: 'Tables, floor layout & QR states',
    description: 'Table list, saved 3D floor decor & active table QR states',
  },
  {
    key: 'guests',
    label: 'Guests, bookings & enquiries',
    description: 'Guest directory, table reservations & private dining enquiries',
  },
  {
    key: 'reviews',
    label: 'Reviews & vouchers',
    description: 'Guest feedback responses & digital vouchers',
  },
  {
    key: 'finance',
    label: 'Finance ledger',
    description: 'Income, expense & settlement entries',
  },
  {
    key: 'marketing',
    label: 'Links, rules & message logs',
    description: 'Tracked links, click events, WhatsApp rules & outlet email logs',
  },
  {
    key: 'staff',
    label: 'Staff, invites & shifts',
    description: 'Non-owner team members, pending invites, shifts & orphaned staff logins',
  },
  {
    key: 'branding',
    label: 'Uploaded images, QR design & UPI config',
    description: 'Logo, cover photo, saved QR design, UPI setup & all R2 files',
  },
]

const ALL_WIPE_SCOPES: WipeScope[] = WIPE_OPTIONS.map((opt) => opt.key)

type SubAccountExtras = {
  checklist: Array<{ label: string; done: boolean }>
  recentOrders: Array<{
    id: string
    orderNumber: string
    tableLabel: string
    totalInr: number
    status: string
    createdAt: string
  }>
  recentEmails: Array<{
    id: string
    kind: string
    toAddress: string
    status: string
    subject: string | null
    error: string | null
    createdAt: string
  }>
}

export function AgencyAccountDetail({
  initialAccount,
  extras,
  primaryColor,
  appDomain,
  canDelete,
}: {
  initialAccount: AgencySubAccountDetail
  extras: SubAccountExtras
  primaryColor: string
  appDomain: string
  canDelete: boolean
}) {
  const router = useRouter()
  const [account, setAccount] = useState(initialAccount)
  const [status, setStatus] = useState<AccountStatus>(initialAccount.accountStatus)
  const [plan, setPlan] = useState<PlanKey>(initialAccount.subscription.plan)
  const [amountInr, setAmountInr] = useState(String(initialAccount.subscription.amountInr))
  const [periodEnd, setPeriodEnd] = useState(
    initialAccount.subscription.currentPeriodEnd
      ? initialAccount.subscription.currentPeriodEnd.slice(0, 10)
      : '',
  )
  const [notes, setNotes] = useState(initialAccount.agencyNotes ?? '')
  const [toggles, setToggles] = useState({
    enable3dFloorMap: Boolean(initialAccount.orderConfig.enable3dFloorMap),
    enableFloorMap: initialAccount.orderConfig.enableFloorMap ?? true,
    enableTableBookings: initialAccount.orderConfig.enableTableBookings,
    enableDineInOrdering: initialAccount.orderConfig.enableDineInOrdering,
    enableWaiterPortal: initialAccount.orderConfig.enableWaiterPortal,
    enableKitchenPortal: initialAccount.orderConfig.enableKitchenPortal,
    enableVouchers: initialAccount.orderConfig.enableVouchers,
    enablePrivateDining: initialAccount.orderConfig.enablePrivateDining,
    enableQrStudio: initialAccount.orderConfig.enableQrStudio ?? true,
    enableReviews: initialAccount.orderConfig.enableReviews ?? true,
    enableFinance: initialAccount.orderConfig.enableFinance ?? true,
    enablePayments: initialAccount.orderConfig.enablePayments ?? true,
    enableStaffPortal: initialAccount.orderConfig.enableStaffPortal ?? true,
    enableLinks: initialAccount.orderConfig.enableLinks ?? true,
    enableAutomation: initialAccount.orderConfig.enableAutomation ?? true,
    enableAnalytics: initialAccount.orderConfig.enableAnalytics ?? true,
  })
  const [saving, setSaving] = useState(false)
  const [switching, setSwitching] = useState(false)
  const [sendingWelcome, setSendingWelcome] = useState(false)
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null)

  const [showDelete, setShowDelete] = useState<'wipe_data' | 'delete_account' | null>(null)
  const [selectedScopes, setSelectedScopes] = useState<WipeScope[]>(ALL_WIPE_SCOPES)
  const [confirmSlug, setConfirmSlug] = useState('')
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [showRestore, setShowRestore] = useState(false)
  const [downloadingBackup, setDownloadingBackup] = useState(false)
  const [backupInfo, setBackupInfo] = useState<{ filename: string; bytes: number } | null>(null)
  const [skipBackupConfirmed, setSkipBackupConfirmed] = useState(false)

  function toggleScope(scope: WipeScope) {
    setSelectedScopes((prev) =>
      prev.includes(scope) ? prev.filter((item) => item !== scope) : [...prev, scope],
    )
  }

  async function downloadBackup() {
    setDownloadingBackup(true)
    try {
      const res = await fetch(`/api/agency/accounts/${account.id}/backup`)
      if (!res.ok) {
        const json = (await res.json().catch(() => ({}))) as { error?: string }
        toast.error(json.error ?? 'Could not generate backup.')
        return
      }
      const blob = await res.blob()
      const disposition = res.headers.get('content-disposition') ?? ''
      const match = /filename="([^"]+)"/.exec(disposition)
      const filename =
        match?.[1] ?? `dinegrowth-backup-${account.slug}-${new Date().toISOString().slice(0, 10)}.json`
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = filename
      document.body.appendChild(anchor)
      anchor.click()
      anchor.remove()
      URL.revokeObjectURL(url)
      setBackupInfo({ filename, bytes: blob.size })
      toast.success(`Backup downloaded: ${filename}`, 4500)
    } catch {
      toast.error('Network error while downloading backup.')
    } finally {
      setDownloadingBackup(false)
    }
  }

  async function reloadAccountDetail() {
    const refreshRes = await fetch(`/api/agency/accounts/${account.id}`)
    const refreshJson = (await refreshRes.json().catch(() => ({}))) as {
      ok?: boolean
      account?: AgencySubAccountDetail
    }
    if (refreshRes.ok && refreshJson.account) setAccount(refreshJson.account)
    router.refresh()
  }

  async function saveChanges() {
    setSaving(true)
    try {
      const res = await fetch(`/api/agency/accounts/${account.id}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          accountStatus: status,
          plan,
          amountInr: Number(amountInr) || 0,
          currentPeriodEnd: periodEnd || null,
          agencyNotes: notes.trim() || null,
          orderConfig: toggles,
        }),
      })
      const json = (await res.json()) as {
        ok?: boolean
        error?: string
        account?: AgencySubAccountDetail
      }
      if (!res.ok || !json.ok) {
        toast.error(json.error ?? 'Could not save changes.')
        return
      }
      if (json.account) setAccount(json.account)
      toast.success('Sub-account configuration saved.')
      router.refresh()
    } catch {
      toast.error('Network error while saving.')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!showDelete) return
    setDeleting(true)
    setDeleteError(null)
    try {
      const res = await fetch(`/api/agency/accounts/${account.id}`, {
        method: 'DELETE',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          confirmSlug,
          mode: showDelete,
          ...(showDelete === 'wipe_data' ? { scopes: selectedScopes } : {}),
        }),
      })
      const json = (await res.json()) as {
        ok?: boolean
        error?: string
        deletedFiles?: number
        deletedStaffCount?: number
        deletedUsersCount?: number
        clearedScopes?: WipeScope[]
      }
      if (!res.ok || !json.ok) {
        setDeleteError(json.error ?? 'Could not complete action.')
        return
      }
      if (showDelete === 'wipe_data') {
        setShowDelete(null)
        setConfirmSlug('')
        const parts = [`${json.clearedScopes?.length ?? selectedScopes.length} categories cleared`]
        if ((json.deletedStaffCount ?? 0) > 0) parts.push(`${json.deletedStaffCount} staff removed`)
        if ((json.deletedUsersCount ?? 0) > 0) parts.push(`${json.deletedUsersCount} orphan logins deleted`)
        if ((json.deletedFiles ?? 0) > 0) parts.push(`${json.deletedFiles} R2 files removed`)
        toast.success(`Reset complete for ${account.slug}: ${parts.join(', ')}.`, 5500)
        const refreshRes = await fetch(`/api/agency/accounts/${account.id}`)
        const refreshJson = (await refreshRes.json().catch(() => ({}))) as {
          ok?: boolean
          account?: AgencySubAccountDetail
        }
        if (refreshRes.ok && refreshJson.account) setAccount(refreshJson.account)
        router.refresh()
        return
      }
      const userNote =
        (json.deletedUsersCount ?? 0) > 0 ? `, ${json.deletedUsersCount} orphan logins` : ''
      toast.success(
        `Deleted ${account.slug}${userNote} and ${json.deletedFiles ?? 0} stored files permanently.`,
        4500,
      )
      router.replace('/agency')
      router.refresh()
    } catch {
      setDeleteError('Network error. Please try again.')
    } finally {
      setDeleting(false)
    }
  }

  function copyLink(url: string) {
    void navigator.clipboard.writeText(url)
    setCopiedUrl(url)
    setTimeout(() => setCopiedUrl(null), 1800)
  }

  const publicLinks = [
    { label: 'Public Menu', url: `https://${appDomain}/r/${account.slug}` },
    { label: 'Dine-In Table QR Hub', url: `https://${appDomain}/r/${account.slug}/dine` },
    { label: 'Review Funnel', url: `https://${appDomain}/r/${account.slug}/review` },
    { label: 'Client Sign-In', url: `https://${appDomain}/login` },
  ]

  async function resendWelcomeEmail() {
    setSendingWelcome(true)
    try {
      const res = await fetch(`/api/agency/accounts/${account.id}/welcome`, { method: 'POST' })
      const json = (await res.json()) as { ok?: boolean; error?: string; sentTo?: string; status?: string }
      if (!res.ok || !json.ok) {
        toast.error(json.error ?? 'Could not send welcome email.')
        return
      }
      toast.success(`Welcome email (${json.status}) sent to ${json.sentTo}.`)
    } catch {
      toast.error('Network error while sending email.')
    } finally {
      setSendingWelcome(false)
    }
  }

  async function openSubAccount() {
    setSwitching(true)
    try {
      const res = await fetch('/api/agency/switch', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ restaurantId: account.id }),
      })
      if (res.ok) window.location.href = '/dashboard'
    } finally {
      setSwitching(false)
    }
  }

  return (
    <div className="grid w-full min-w-0 gap-5">
      <div>
        <Link
          href="/agency"
          className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-muted transition-colors hover:text-ink"
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          Sub-Accounts
        </Link>
      </div>

      <div className="flex flex-col gap-3 border-b border-line pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-[20px] font-semibold tracking-tight text-ink">{account.name}</h1>
          <p className="mt-0.5 text-[12.5px] text-muted">
            {account.city} · /{account.slug} · Created {formatDateTimeIST(account.createdAt)}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={openSubAccount}
            disabled={switching}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-ink px-3.5 text-[12.5px] font-medium text-white transition-opacity hover:opacity-85 disabled:opacity-50"
          >
            {switching ? 'Opening…' : 'Open dashboard'}
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={saveChanges}
            disabled={saving}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg px-3.5 text-[12.5px] font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-50"
            style={{ backgroundColor: primaryColor }}
          >
            <Save className="size-3.5" aria-hidden="true" />
            {saving ? 'Saving…' : 'Save'}
          </button>
        </div>
      </div>

      {/* Compact Snapshot Strip */}
      <div className="grid grid-cols-2 divide-y divide-line overflow-hidden rounded-xl border border-line bg-white sm:grid-cols-5 sm:divide-x sm:divide-y-0">
        {[
          { label: 'Orders (30d)', value: String(account.stats.orders30d) },
          { label: 'Revenue (30d)', value: formatInr(account.stats.revenue30dInr) },
          { label: 'Guests', value: String(account.stats.guestsCount) },
          { label: 'Staff', value: String(account.stats.staffCount) },
          { label: 'Open Tables', value: String(account.stats.openSessionsCount) },
        ].map((s) => (
          <div key={s.label} className="px-4 py-3">
            <p className="text-[11px] text-muted">{s.label}</p>
            <p className="mt-0.5 text-[20px] font-semibold tracking-tight text-ink tabular-nums">
              {s.value}
            </p>
          </div>
        ))}
      </div>

      <div className="grid min-w-0 gap-5 xl:grid-cols-3">
        {/* Left 2 columns: Controls */}
        <div className="grid min-w-0 gap-5 xl:col-span-2">
          {/* Status & Billing */}
          <section className="min-w-0 rounded-xl border border-line bg-white p-4 sm:p-5">
            <h2 className="text-[14.5px] font-semibold text-ink">Status &amp; Plan</h2>
            <p className="mt-0.5 text-[12px] text-muted">
              Suspending pauses dashboard access on {appDomain} without exposing agency info.
            </p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <SelectMenu
                label="Account status"
                defaultValue={status}
                onChange={(v) => setStatus(v as AccountStatus)}
                options={[
                  { value: 'active', label: 'Active' },
                  { value: 'trial', label: 'Trial' },
                  { value: 'suspended', label: 'Suspended (paused)' },
                ]}
              />
              <SelectMenu
                label="Subscription plan"
                defaultValue={plan}
                onChange={(v) => setPlan(v as PlanKey)}
                options={PLANS.map((p) => ({ value: p.key, label: p.name }))}
              />
              <label className="grid gap-1">
                <span className="text-[13px] font-semibold text-ink">Monthly fee (₹)</span>
                <input
                  type="number"
                  min={0}
                  value={amountInr}
                  onChange={(e) => setAmountInr(e.target.value)}
                  className="dg-input"
                />
              </label>
              <DatePicker
                label="Renewal / Trial End"
                value={periodEnd}
                onChange={setPeriodEnd}
                placeholder="No expiry"
              />
            </div>
          </section>

          {/* SaaS Feature Flags */}
          <section className="min-w-0 rounded-xl border border-line bg-white p-4 sm:p-5">
            <h2 className="text-[14.5px] font-semibold text-ink">Enabled Features</h2>
            <p className="mt-0.5 text-[12px] text-muted">
              Toggle features per outlet. Disabled modules are hidden silently from the client dashboard. 3D Floor Map stays off until enabled here.
            </p>
            <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
              {FEATURE_TOGGLES.map((item) => {
                const checked = toggles[item.key]
                return (
                  <button
                    key={item.key}
                    type="button"
                    role="switch"
                    aria-checked={checked}
                    onClick={() =>
                      setToggles((prev) => ({ ...prev, [item.key]: !prev[item.key] }))
                    }
                    className={`flex cursor-pointer items-center justify-between gap-3 rounded-xl border p-3.5 text-left transition-colors ${
                      item.highlight
                        ? checked
                          ? 'border-red/40 bg-red/[0.04]'
                          : 'border-amber-300/70 bg-amber-50/40'
                        : 'border-line bg-paper/45 hover:border-ink/30'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-[13px] font-semibold text-ink">{item.label}</p>
                      <p className="mt-0.5 text-[11.5px] text-muted">{item.description}</p>
                    </div>
                    <span
                      aria-hidden="true"
                      className={`relative inline-flex h-5 w-9 shrink-0 rounded-full transition-colors ${
                        checked ? 'bg-red' : 'bg-line'
                      }`}
                    >
                      <span
                        className={`pointer-events-none absolute top-0.5 size-4 rounded-full bg-white shadow-sm transition-transform ${
                          checked ? 'translate-x-4' : 'translate-x-0.5'
                        }`}
                      />
                    </span>
                  </button>
                )
              })}
            </div>
          </section>

          {/* Private Agency Notes */}
          <section className="min-w-0 rounded-xl border border-line bg-white p-4 sm:p-5">
            <h2 className="text-[14.5px] font-semibold text-ink">Private Agency Notes</h2>
            <p className="mt-0.5 text-[12px] text-muted">
              Visible only inside {agencyDomainLabel()}. Clients never see this.
            </p>
            <textarea
              rows={4}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Contract notes, renewal reminders, onboarding status, contact preferences…"
              className="dg-input mt-3 min-h-[100px] py-2.5"
            />
          </section>

          {/* Recent Orders & Emails */}
          <section className="min-w-0 overflow-hidden rounded-xl border border-line bg-white">
            <div className="border-b border-line px-4 py-3 sm:px-5">
              <h2 className="text-[14.5px] font-semibold text-ink">Recent Orders</h2>
            </div>
            <div className="w-full overflow-hidden">
              <table className="w-full table-fixed border-collapse text-left text-[12px]">
                <tbody className="divide-y divide-line/70">
                  {extras.recentOrders.length === 0 ? (
                    <tr>
                      <td className="px-4 py-6 text-center text-muted">No orders yet.</td>
                    </tr>
                  ) : (
                    extras.recentOrders.map((o) => (
                      <tr key={o.id} className="h-10">
                        <td className="w-[20%] truncate px-4 font-mono text-[11px] text-ink">#{o.orderNumber}</td>
                        <td className="w-[14%] truncate px-2 text-muted">{o.tableLabel}</td>
                        <td className="w-[24%] truncate px-2 capitalize text-muted">{o.status.replace(/_/g, ' ')}</td>
                        <td className="w-[18%] truncate px-2 text-right font-medium tabular-nums text-ink">
                          {formatInr(o.totalInr)}
                        </td>
                        <td className="hidden w-[24%] truncate px-4 text-right text-muted sm:table-cell">
                          {formatDateTimeIST(o.createdAt)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <section className="min-w-0 overflow-hidden rounded-xl border border-line bg-white">
            <div className="border-b border-line px-4 py-3 sm:px-5">
              <h2 className="text-[14.5px] font-semibold text-ink">Recent Emails</h2>
            </div>
            <div className="w-full overflow-hidden">
              <table className="w-full table-fixed border-collapse text-left text-[12px]">
                <tbody className="divide-y divide-line/70">
                  {extras.recentEmails.length === 0 ? (
                    <tr>
                      <td className="px-4 py-6 text-center text-muted">No emails logged yet.</td>
                    </tr>
                  ) : (
                    extras.recentEmails.map((m) => (
                      <tr key={m.id} className="h-10">
                        <td className="w-[24%] truncate px-4 font-mono text-[11px] text-muted" title={m.kind}>
                          {m.kind}
                        </td>
                        <td className="w-[38%] truncate px-2 text-ink" title={m.toAddress}>
                          {m.toAddress}
                        </td>
                        <td
                          className={`w-[14%] truncate px-2 text-[11.5px] font-medium ${
                            m.status === 'sent'
                              ? 'text-[#1f6a32]'
                              : m.status === 'failed'
                                ? 'text-red'
                                : 'text-amber-700'
                          }`}
                        >
                          {m.status}
                        </td>
                        <td className="hidden w-[24%] truncate px-4 text-right text-muted sm:table-cell">
                          {formatDateTimeIST(m.createdAt)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>

        {/* Right Column: Owner, Links & Danger Zone */}
        <div className="grid min-w-0 content-start gap-5">
          <section className="min-w-0 rounded-xl border border-line bg-white p-4 sm:p-5">
            <h2 className="text-[14.5px] font-semibold text-ink">Launch Checklist</h2>
            <ul className="mt-3 grid gap-2">
              {extras.checklist.map((item) => (
                <li key={item.label} className="flex items-center gap-2 text-[12.5px]">
                  {item.done ? (
                    <CheckCircle2 className="size-4 shrink-0 text-[#1f6a32]" aria-hidden="true" />
                  ) : (
                    <Circle className="size-4 shrink-0 text-line" aria-hidden="true" />
                  )}
                  <span className={item.done ? 'text-ink' : 'text-muted'}>{item.label}</span>
                </li>
              ))}
            </ul>
          </section>

          <section className="min-w-0 rounded-xl border border-line bg-white p-4 sm:p-5">
            <h2 className="text-[14.5px] font-semibold text-ink">Client Owner</h2>
            <div className="mt-3 grid min-w-0 gap-2 text-[12.5px]">
              <div className="flex min-w-0 items-center justify-between gap-2">
                <span className="shrink-0 text-muted">Name</span>
                <span className="truncate font-semibold text-ink">{account.owner?.name ?? '—'}</span>
              </div>
              <div className="flex min-w-0 items-center justify-between gap-2">
                <span className="shrink-0 text-muted">Email</span>
                <span className="truncate font-medium text-ink" title={account.owner?.email ?? ''}>
                  {account.owner?.email ?? '—'}
                </span>
              </div>
              <div className="flex min-w-0 items-center justify-between gap-2">
                <span className="shrink-0 text-muted">Phone</span>
                <span className="truncate font-medium text-ink">{account.phone}</span>
              </div>
              <div className="flex min-w-0 items-center justify-between gap-2">
                <span className="shrink-0 text-muted">Email OTP</span>
                {account.owner?.emailVerifiedAt ? (
                  <span className="shrink-0 text-[12px] font-medium text-[#1f6a32]">Verified</span>
                ) : (
                  <span className="shrink-0 text-[12px] font-medium text-amber-700">Pending login</span>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={resendWelcomeEmail}
              disabled={sendingWelcome}
              className="mt-3 inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-lg border border-line bg-paper/50 text-[12px] font-medium text-ink transition-colors hover:border-ink/30 hover:bg-white disabled:opacity-50"
            >
              <Mail className="size-3.5 text-muted" aria-hidden="true" />
              {sendingWelcome ? 'Sending…' : 'Send / resend welcome email'}
            </button>
            <button
              type="button"
              onClick={async () => {
                const res = await fetch(`/api/agency/accounts/${account.id}/onboarding-link`, { method: 'POST' })
                const json = (await res.json()) as { ok?: boolean; url?: string; error?: string }
                if (res.ok && json.url) {
                  await navigator.clipboard.writeText(json.url).catch(() => undefined)
                  toast.success(`Copied onboarding link: ${json.url}`)
                } else {
                  toast.error(json.error ?? 'Could not create onboarding link.')
                }
              }}
              className="mt-2 inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-lg border border-line bg-white text-[12px] font-medium text-ink transition-colors hover:border-ink/30"
            >
              <Copy className="size-3.5 text-muted" aria-hidden="true" />
              Copy onboarding checklist link
            </button>
          </section>

          <section className="min-w-0 rounded-xl border border-line bg-white p-4 sm:p-5">
            <h2 className="text-[14.5px] font-semibold text-ink">Quick Links</h2>
            <div className="mt-3 grid min-w-0 gap-2">
              {publicLinks.map((link) => (
                <div
                  key={link.url}
                  className="flex w-full min-w-0 items-center justify-between gap-2 overflow-hidden rounded-lg border border-line bg-paper/45 px-3 py-2"
                >
                  <div className="min-w-0 flex-1 overflow-hidden">
                    <p className="truncate text-[12px] font-semibold text-ink">{link.label}</p>
                    <p className="truncate text-[11px] text-muted" title={link.url}>
                      {link.url}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => copyLink(link.url)}
                      className="inline-flex size-7 items-center justify-center rounded-md border border-line bg-white text-muted hover:text-ink"
                      title="Copy link"
                    >
                      {copiedUrl === link.url ? (
                        <CheckCircle2 className="size-3.5 text-[#2a7a3b]" />
                      ) : (
                        <Copy className="size-3.5" />
                      )}
                    </button>
                    <a
                      href={link.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex size-7 items-center justify-center rounded-md border border-line bg-white text-muted hover:text-ink"
                      title="Open"
                    >
                      <ExternalLink className="size-3.5" />
                    </a>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {canDelete ? (
            <section className="rounded-xl border border-red/20 bg-white p-5">
              <h2 className="text-[14px] font-semibold text-red">Backup, reset or delete data</h2>
              <p className="mt-1 text-[12px] text-muted">
                Download a complete restorable backup (.json with database records, staff logins &amp; R2 images), restore from a saved file, wipe selected data, or delete the outlet.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={downloadingBackup}
                  onClick={() => void downloadBackup()}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md border border-line bg-paper px-3 text-[12px] font-medium text-ink transition-colors hover:border-ink/40 disabled:opacity-50"
                >
                  <Download className="size-3.5" aria-hidden="true" />
                  {downloadingBackup ? 'Preparing backup…' : 'Download Backup'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowRestore(true)}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md border border-line bg-paper px-3 text-[12px] font-medium text-ink transition-colors hover:border-ink/40"
                >
                  <Upload className="size-3.5" aria-hidden="true" />
                  Restore Backup
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmSlug('')
                    setDeleteError(null)
                    setBackupInfo(null)
                    setSkipBackupConfirmed(false)
                    setSelectedScopes(ALL_WIPE_SCOPES)
                    setShowDelete('wipe_data')
                  }}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md border border-amber-300 bg-amber-50 px-3 text-[12px] font-medium text-amber-900 transition-colors hover:border-amber-500"
                >
                  <Trash2 className="size-3.5" aria-hidden="true" />
                  Delete All Data (Reset)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmSlug('')
                    setDeleteError(null)
                    setBackupInfo(null)
                    setSkipBackupConfirmed(false)
                    setShowDelete('delete_account')
                  }}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md border border-red/30 px-3 text-[12px] font-medium text-red transition-colors hover:bg-red hover:text-white"
                >
                  <Trash2 className="size-3.5" aria-hidden="true" />
                  Delete Sub-Account
                </button>
              </div>
            </section>
          ) : null}
        </div>
      </div>

      {showRestore ? (
        <RestoreBackupModal
          targetAccount={{ id: account.id, slug: account.slug, name: account.name }}
          onClose={() => setShowRestore(false)}
          onRestored={() => {
            setShowRestore(false)
            void reloadAccountDetail()
          }}
        />
      ) : null}

      {showDelete ? (
        <Modal
          eyebrow={showDelete === 'wipe_data' ? 'Selective data reset · R2 + Database' : 'Irreversible action'}
          title={
            showDelete === 'wipe_data'
              ? `Reset data for ${account.name}?`
              : `Delete ${account.name}?`
          }
          onClose={() => setShowDelete(null)}
          widthClass="max-w-lg"
        >
          {/* Step 1: Backup prompt before any deletion */}
          <div className="mb-4 rounded-xl border border-line bg-paper/70 p-3">
            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="text-[12.5px] font-semibold text-ink">
                  {backupInfo ? 'Backup downloaded' : 'Step 1 · Download a backup first'}
                </p>
                <p className="mt-0.5 text-[11.5px] leading-snug text-muted">
                  {backupInfo
                    ? `${backupInfo.filename} (${Math.max(1, Math.round(backupInfo.bytes / 1024))} KB) — upload anytime in Agency to restore everything.`
                    : 'Saves menus, tables, floor map, QR & UPI config, orders, guests, reviews, finance, staff logins & images so you can restore later.'}
                </p>
              </div>
              <button
                type="button"
                disabled={downloadingBackup}
                onClick={() => void downloadBackup()}
                className="inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-line bg-white px-3 text-[12px] font-medium text-ink transition-colors hover:border-ink/40 disabled:opacity-50"
              >
                {backupInfo ? (
                  <CheckCircle2 className="size-3.5 text-[#1f6a32]" aria-hidden="true" />
                ) : (
                  <Download className="size-3.5" aria-hidden="true" />
                )}
                {downloadingBackup
                  ? 'Downloading…'
                  : backupInfo
                    ? 'Download again'
                    : 'Download backup'}
              </button>
            </div>
            {!backupInfo ? (
              <label className="mt-2.5 flex cursor-pointer items-center gap-2 border-t border-line pt-2 text-[11.5px] text-muted">
                <input
                  type="checkbox"
                  checked={skipBackupConfirmed}
                  onChange={(e) => setSkipBackupConfirmed(e.target.checked)}
                  className="size-3.5 rounded border-line accent-ink"
                />
                <span>Continue without downloading a backup</span>
              </label>
            ) : null}
          </div>

          {showDelete === 'wipe_data' ? (
            <>
              <div className="flex items-center justify-between gap-2">
                <p className="text-[12.5px] font-medium text-ink">
                  Step 2 · Choose what to delete ({selectedScopes.length}/{WIPE_OPTIONS.length})
                </p>
                <div className="flex items-center gap-2 text-[12px]">
                  <button
                    type="button"
                    onClick={() => setSelectedScopes(ALL_WIPE_SCOPES)}
                    className="font-medium text-ink underline-offset-2 hover:underline"
                  >
                    Select all
                  </button>
                  <span className="text-line">·</span>
                  <button
                    type="button"
                    onClick={() => setSelectedScopes([])}
                    className="font-medium text-muted underline-offset-2 hover:text-ink hover:underline"
                  >
                    Clear all
                  </button>
                </div>
              </div>

              <div className="no-scrollbar mt-2.5 max-h-[240px] space-y-1.5 overflow-y-auto rounded-lg border border-line bg-paper/60 p-2">
                {WIPE_OPTIONS.map((opt) => {
                  const checked = selectedScopes.includes(opt.key)
                  return (
                    <label
                      key={opt.key}
                      className={`flex cursor-pointer items-start gap-2.5 rounded-md border px-2.5 py-2 transition-colors ${
                        checked
                          ? 'border-ink/25 bg-white text-ink'
                          : 'border-transparent bg-transparent text-muted hover:bg-white/60'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleScope(opt.key)}
                        className="mt-0.5 size-4 shrink-0 rounded border-line accent-ink"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block text-[12.5px] font-medium text-ink">{opt.label}</span>
                        <span className="block text-[11.5px] leading-snug text-muted">
                          {opt.description}
                        </span>
                      </span>
                    </label>
                  )
                })}
              </div>

              <p className="mt-2.5 text-[11.5px] leading-relaxed text-muted">
                Owner login &amp; agency invoices stay untouched during a reset. Checking{' '}
                <strong className="text-ink">Staff, invites &amp; shifts</strong> removes non-owner
                staff, invites, shifts, and any staff logins not linked to another outlet.
              </p>
            </>
          ) : (
            <p className="text-[13px] leading-relaxed text-muted">
              This permanently deletes the{' '}
              <strong className="text-ink">
                outlet account, all database records, all uploaded R2 images, and orphaned owner
                &amp; staff logins
              </strong>{' '}
              not linked to any other outlet.
            </p>
          )}

          <p className="mt-3 text-[12.5px] text-muted">
            Type <strong className="font-mono text-ink">{account.slug}</strong> below to confirm.
          </p>
          <input
            value={confirmSlug}
            onChange={(e) => setConfirmSlug(e.target.value)}
            placeholder={account.slug}
            className="dg-input mt-2 font-mono"
          />
          {deleteError ? (
            <p role="alert" className="mt-2 text-[12.5px] font-medium text-red">
              {deleteError}
            </p>
          ) : null}
          <div className="mt-5 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowDelete(null)}
              className="dg-btn dg-btn-outline dg-btn-sm"
              disabled={deleting}
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={
                deleting ||
                confirmSlug.trim() !== account.slug ||
                (!backupInfo && !skipBackupConfirmed) ||
                (showDelete === 'wipe_data' && selectedScopes.length === 0)
              }
              onClick={handleDelete}
              className="dg-btn dg-btn-primary dg-btn-sm"
            >
              {deleting
                ? showDelete === 'wipe_data'
                  ? 'Clearing data…'
                  : 'Deleting…'
                : showDelete === 'wipe_data'
                  ? selectedScopes.length === WIPE_OPTIONS.length
                    ? 'Delete all selected data'
                    : `Delete ${selectedScopes.length} selected`
                  : 'Permanently delete'}
            </button>
          </div>
        </Modal>
      ) : null}
    </div>
  )
}

function agencyDomainLabel() {
  return 'the Agency portal'
}
