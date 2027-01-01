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
  ExternalLink,
  Mail,
  Save,
  Trash2,
} from 'lucide-react'
import { toast } from '@/components/ui/toast'
import { DatePicker } from '@/components/ui/date-picker'
import { Modal } from '@/components/ui/modal'
import { SelectMenu } from '@/components/ui/select-menu'
import { PLANS, type PlanKey } from '@/lib/billing'
import type { AgencySubAccountDetail } from '@/lib/agency/service'
import { formatDateTimeIST, formatInr } from '@/lib/format'
import type { AccountStatus } from '@/lib/db/schema'

const FEATURE_TOGGLES: Array<{
  key: keyof Pick<
    AgencySubAccountDetail['orderConfig'],
    | 'enableTableBookings'
    | 'enableDineInOrdering'
    | 'enableWaiterPortal'
    | 'enableKitchenPortal'
    | 'enableVouchers'
    | 'enablePrivateDining'
  >
  label: string
  description: string
}> = [
  { key: 'enableTableBookings', label: 'Table Bookings', description: 'Direct online reservations & host stand' },
  { key: 'enableDineInOrdering', label: 'Dine-in QR Ordering', description: 'PIN-gated table QR menu & cart checkout' },
  { key: 'enableWaiterPortal', label: 'Waiter Portal', description: 'Order verification, alerts & bill desk' },
  { key: 'enableKitchenPortal', label: 'Kitchen KDS', description: 'Real-time cooking queue & 86 stock toggles' },
  { key: 'enableVouchers', label: 'Vouchers & Offers', description: 'Digital gift cards & redemption desk' },
  { key: 'enablePrivateDining', label: 'Private Dining', description: 'Event & catering enquiry funnel' },
]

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
    enableTableBookings: initialAccount.orderConfig.enableTableBookings,
    enableDineInOrdering: initialAccount.orderConfig.enableDineInOrdering,
    enableWaiterPortal: initialAccount.orderConfig.enableWaiterPortal,
    enableKitchenPortal: initialAccount.orderConfig.enableKitchenPortal,
    enableVouchers: initialAccount.orderConfig.enableVouchers,
    enablePrivateDining: initialAccount.orderConfig.enablePrivateDining,
  })
  const [saving, setSaving] = useState(false)
  const [switching, setSwitching] = useState(false)
  const [sendingWelcome, setSendingWelcome] = useState(false)
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null)

  const [showDelete, setShowDelete] = useState<'wipe_data' | 'delete_account' | null>(null)
  const [confirmSlug, setConfirmSlug] = useState('')
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)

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
        body: JSON.stringify({ confirmSlug, mode: showDelete }),
      })
      const json = (await res.json()) as {
        ok?: boolean
        error?: string
        deletedFiles?: number
      }
      if (!res.ok || !json.ok) {
        setDeleteError(json.error ?? 'Could not complete action.')
        return
      }
      if (showDelete === 'wipe_data') {
        setShowDelete(null)
        setConfirmSlug('')
        toast.success(
          `All data & ${json.deletedFiles ?? 0} uploaded files cleared for ${account.slug}. Account shell kept intact.`,
          5000,
        )
        const refreshRes = await fetch(`/api/agency/accounts/${account.id}`)
        const refreshJson = (await refreshRes.json().catch(() => ({}))) as {
          ok?: boolean
          account?: AgencySubAccountDetail
        }
        if (refreshRes.ok && refreshJson.account) setAccount(refreshJson.account)
        router.refresh()
        return
      }
      toast.success(
        `Deleted ${account.slug} and ${json.deletedFiles ?? 0} stored files permanently.`,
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
            <h2 className="text-[14.5px] font-semibold text-ink">Enabled Modules</h2>
            <p className="mt-0.5 text-[12px] text-muted">
              Toggle which portals this client outlet can access.
            </p>
            <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
              {FEATURE_TOGGLES.map((item) => {
                const checked = toggles[item.key]
                return (
                  <label
                    key={item.key}
                    className="flex cursor-pointer items-start justify-between gap-3 rounded-xl border border-line bg-paper/45 p-3.5 transition-colors hover:border-ink/30"
                  >
                    <div className="min-w-0">
                      <p className="text-[13px] font-semibold text-ink">{item.label}</p>
                      <p className="mt-0.5 text-[11.5px] text-muted">{item.description}</p>
                    </div>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) =>
                        setToggles((prev) => ({ ...prev, [item.key]: e.target.checked }))
                      }
                      className="mt-0.5 size-4 shrink-0 accent-red"
                    />
                  </label>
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
              <h2 className="text-[14px] font-semibold text-red">Reset or delete data</h2>
              <p className="mt-1 text-[12px] text-muted">
                Clear all menus, orders, guests, bookings, finances &amp; uploaded R2 media — or delete the entire outlet permanently.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setConfirmSlug('')
                    setDeleteError(null)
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

      {showDelete ? (
        <Modal
          eyebrow={showDelete === 'wipe_data' ? 'Data reset · R2 + Database' : 'Irreversible action'}
          title={
            showDelete === 'wipe_data'
              ? `Delete all data for ${account.name}?`
              : `Delete ${account.name}?`
          }
          onClose={() => setShowDelete(null)}
          widthClass="max-w-md"
        >
          <p className="text-[13.5px] leading-relaxed text-muted">
            {showDelete === 'wipe_data' ? (
              <>
                This clears <strong className="text-ink">all menus, tables, orders, guests, bookings, enquiries, reviews, vouchers, finances, links, and uploaded R2 images</strong>, while keeping the login and outlet shell intact.
              </>
            ) : (
              <>
                This permanently deletes the <strong className="text-ink">outlet account, all database records, and all uploaded R2 images</strong>.
              </>
            )}{' '}
            Type <strong className="font-mono text-ink">{account.slug}</strong> below to confirm.
          </p>
          <input
            value={confirmSlug}
            onChange={(e) => setConfirmSlug(e.target.value)}
            placeholder={account.slug}
            className="dg-input mt-3 font-mono"
          />
          {deleteError ? (
            <p className="mt-2 rounded-lg border border-red/25 bg-red/[0.06] px-3 py-2 text-[12.5px] font-medium text-red">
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
              disabled={deleting || confirmSlug.trim() !== account.slug}
              onClick={handleDelete}
              className="dg-btn dg-btn-primary dg-btn-sm"
            >
              {deleting
                ? showDelete === 'wipe_data'
                  ? 'Clearing data…'
                  : 'Deleting…'
                : showDelete === 'wipe_data'
                  ? 'Delete all data'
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
