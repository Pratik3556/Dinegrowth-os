'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import {
  Check,
  Clock,
  Copy,
  ExternalLink,
  Mail,
  Minus,
  ShieldCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react'
import { Modal } from '@/components/ui/modal'
import { SelectMenu } from '@/components/ui/select-menu'
import { ActionButton } from '@/components/dashboard/action-button'
import { cancelInvite, inviteMember, removeMember, updateMemberRole } from '@/lib/actions/settings'
import {
  ROLE_DESCRIPTIONS,
  ROLE_LABELS,
  ROLE_OPTIONS,
  can,
  type Capability,
} from '@/lib/permissions'
import type { MemberRole } from '@/lib/db/schema'
import { formatDateLabel, formatDateTimeIST } from '@/lib/format'
import { cn } from '@/lib/utils'

type StaffMemberRow = {
  memberId: string
  userId: string
  name: string | null
  email: string
  role: MemberRole
  status: 'active' | 'on_break' | 'off_shift'
  todayWorkedLabel: string
  todayBreakLabel: string
  weekWorkedLabel: string
  activeOrdersCount: number
}

type InviteRow = {
  id: string
  email: string
  role: MemberRole
  expiresAt: string
}

type ShiftLogRow = {
  id: string
  userName: string
  role: string
  status: string
  startedAt: string
  endedAt: string | null
  workedLabel: string
  breakLabel: string
}

const ROLE_HINTS: Record<MemberRole, string> = {
  owner: 'Full control + billing',
  manager: 'Operations & reports',
  host: 'Bookings & vouchers',
  waiter: 'Orders & floor service',
  kitchen: 'KDS tickets & 86 stock',
}

const ROLE_OPTIONS_LIST = ROLE_OPTIONS.map((role) => ({
  value: role,
  label: ROLE_LABELS[role],
  hint: ROLE_HINTS[role],
}))

const ROLE_BADGE_STYLE: Record<MemberRole, string> = {
  owner: 'border-red/25 bg-red/[0.07] text-red',
  manager: 'border-ink/20 bg-stone text-ink',
  host: 'border-[#c6d6ea] bg-[#eef4fb] text-[#1f4d80]',
  waiter: 'border-[#e6d6c3] bg-[#fbf7f2] text-[#7a4b1f]',
  kitchen: 'border-[#cde0cc] bg-[#f3f8f2] text-[#224d28]',
}

const STATUS_STYLE = {
  active: { label: 'On shift', dot: 'bg-[#1f6a32]', cls: 'text-[#1f6a32]' },
  on_break: { label: 'On break', dot: 'bg-amber-500', cls: 'text-amber-700' },
  off_shift: { label: 'Off shift', dot: 'bg-line', cls: 'text-muted' },
} as const

const ACCESS_ROWS: Array<{ module: string; capability: Capability; portalUrl?: string }> = [
  { module: 'Home Dashboard', capability: 'dashboard:read', portalUrl: '/dashboard' },
  { module: 'Floor Map (Spatial / Live)', capability: 'orders:read', portalUrl: '/dashboard/floor' },
  { module: 'Bookings & Host Stand', capability: 'bookings:read', portalUrl: '/dashboard/bookings' },
  { module: 'Waiter Portal', capability: 'orders:verify', portalUrl: '/dashboard/waiter' },
  { module: 'Kitchen Display (KDS)', capability: 'kitchen:read', portalUrl: '/dashboard/kitchen' },
  { module: 'Menu Builder & Stock', capability: 'menu:write', portalUrl: '/dashboard/menu' },
  { module: 'Guests CRM & Export', capability: 'guests:export', portalUrl: '/dashboard/guests' },
  { module: 'Vouchers Desk', capability: 'vouchers:write', portalUrl: '/dashboard/vouchers' },
  { module: 'QR Studio & Links', capability: 'links:write', portalUrl: '/dashboard/qr' },
  { module: 'Analytics & Reports', capability: 'analytics:read', portalUrl: '/dashboard/analytics' },
  { module: 'My Staff & Shifts', capability: 'shifts:read', portalUrl: '/dashboard/staff' },
  { module: 'Finances & P&L', capability: 'finance:read', portalUrl: '/dashboard/finance' },
  { module: 'Roles & Team Access', capability: 'team:manage', portalUrl: '/dashboard/staff' },
  { module: 'Settings & Theme', capability: 'settings:write', portalUrl: '/dashboard/settings' },
  { module: 'Billing & Plans', capability: 'billing:manage', portalUrl: '/dashboard/billing' },
]

export function StaffHub({
  members,
  invites,
  recentShifts,
  canManage,
  currentUserId,
  appUrl,
}: {
  members: StaffMemberRow[]
  invites: InviteRow[]
  recentShifts: ShiftLogRow[]
  canManage: boolean
  currentUserId: string
  appUrl: string
}) {
  const router = useRouter()
  const [tab, setTab] = useState<'members' | 'roles' | 'shifts'>('members')
  const [roleFilter, setRoleFilter] = useState<'all' | MemberRole>('all')
  const [showInvite, setShowInvite] = useState(false)
  const [email, setEmail] = useState('')
  const [inviteRole, setInviteRole] = useState<MemberRole>('waiter')
  const [inviteError, setInviteError] = useState('')
  const [toast, setToast] = useState<string | null>(null)
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  const filteredMembers =
    roleFilter === 'all' ? members : members.filter((m) => m.role === roleFilter)

  function copyPortal(url: string) {
    const full = `${appUrl}${url}`
    void navigator.clipboard.writeText(full)
    setCopiedUrl(url)
    setTimeout(() => setCopiedUrl(null), 1500)
  }

  function handleInvite(e: React.FormEvent) {
    e.preventDefault()
    setInviteError('')
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      setInviteError('Enter a valid email address.')
      return
    }
    startTransition(async () => {
      const result = await inviteMember({ email: email.trim(), role: inviteRole })
      if (!result.ok) {
        setInviteError(result.error)
        return
      }
      const target = email.trim()
      setEmail('')
      setShowInvite(false)
      setToast(
        result.emailed
          ? `Invitation emailed to ${target} (${ROLE_LABELS[inviteRole]}).`
          : `Invite saved for ${target}. Ask them to sign in at /login with that email.`,
      )
      setTimeout(() => setToast(null), 5000)
      router.refresh()
    })
  }

  function handleRoleChange(memberId: string, nextRole: string) {
    startTransition(async () => {
      const res = await updateMemberRole({ memberId, role: nextRole as MemberRole })
      if (!res.ok) {
        window.alert(res.error)
      } else {
        setToast(`Role updated to ${ROLE_LABELS[nextRole as MemberRole]}.`)
        setTimeout(() => setToast(null), 3000)
      }
      router.refresh()
    })
  }

  const activeCount = members.filter((m) => m.status === 'active').length
  const breakCount = members.filter((m) => m.status === 'on_break').length

  return (
    <div className="grid gap-4">
      {/* Compact KPI Strip */}
      <div className="grid grid-cols-2 divide-y divide-line overflow-hidden rounded-xl border border-line bg-white sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        {[
          { label: 'Total Staff', value: String(members.length) },
          { label: 'On Shift Now', value: String(activeCount), tone: 'text-[#1f6a32]' },
          { label: 'On Break', value: String(breakCount), tone: 'text-amber-700' },
          { label: 'Pending Invites', value: String(invites.length) },
        ].map((kpi) => (
          <div key={kpi.label} className="px-4 py-2.5">
            <p className="text-[11px] font-medium text-muted">{kpi.label}</p>
            <p className={cn('mt-0.5 font-mono text-[20px] font-semibold tabular-nums text-ink', kpi.tone)}>
              {kpi.value}
            </p>
          </div>
        ))}
      </div>

      {toast ? (
        <div className="flex items-center justify-between gap-2 rounded-lg border border-[#b9dfc1] bg-[#edf7ef] px-3.5 py-2 text-[12.5px] font-medium text-[#1f6a32]">
          <span>{toast}</span>
          <button type="button" onClick={() => setToast(null)} className="text-[#1f6a32]/70 hover:text-[#1f6a32]">
            <X className="size-3.5" />
          </button>
        </div>
      ) : null}

      {/* Unified Tab + Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="inline-flex items-center gap-0.5 rounded-lg border border-line bg-white p-0.5">
          {[
            { id: 'members' as const, label: 'Members', icon: Users, count: members.length },
            { id: 'roles' as const, label: 'Roles & Access', icon: ShieldCheck },
            { id: 'shifts' as const, label: 'Recent Shifts', icon: Clock },
          ].map((t) => {
            const Icon = t.icon
            const active = tab === t.id
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={cn(
                  'inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-[12.5px] font-medium transition-colors',
                  active ? 'bg-ink text-white' : 'text-muted hover:text-ink',
                )}
              >
                <Icon className="size-3.5" />
                {t.label}
                {typeof t.count === 'number' ? (
                  <span className={cn('ml-0.5 text-[11px] tabular-nums', active ? 'text-white/75' : 'text-muted')}>
                    {t.count}
                  </span>
                ) : null}
              </button>
            )
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {tab === 'members' ? (
            <div className="flex flex-wrap items-center gap-1">
              {(['all', ...ROLE_OPTIONS] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRoleFilter(r)}
                  className={cn(
                    'h-7 rounded-md border px-2 text-[11px] font-medium transition-colors',
                    roleFilter === r
                      ? 'border-ink bg-ink text-white'
                      : 'border-line bg-white text-muted hover:text-ink',
                  )}
                >
                  {r === 'all' ? 'All' : ROLE_LABELS[r]}
                </button>
              ))}
            </div>
          ) : null}
          {canManage ? (
            <button
              type="button"
              onClick={() => {
                setInviteError('')
                setShowInvite(true)
              }}
              className="inline-flex h-8 items-center gap-1.5 rounded-md bg-red px-3 text-[12px] font-semibold text-white hover:bg-red-deep"
            >
              <UserPlus className="size-3.5" />
              Add Staff
            </button>
          ) : null}
        </div>
      </div>

      {/* TAB 1: MEMBERS & INVITES */}
      {tab === 'members' ? (
        <div className="grid gap-4">
          <div className="overflow-hidden rounded-xl border border-line bg-white">
            <div className="overflow-x-auto">
              <table className="dg-table">
                <thead>
                  <tr>
                    <th>Staff Member</th>
                    <th>Role &amp; Access</th>
                    <th>Live Status</th>
                    <th className="text-right">Orders</th>
                    <th className="text-right">Today</th>
                    <th className="text-right">7-Day</th>
                    {canManage ? <th className="text-right">Action</th> : null}
                  </tr>
                </thead>
                <tbody>
                  {filteredMembers.length === 0 ? (
                    <tr>
                      <td colSpan={canManage ? 7 : 6} className="py-8 text-center text-[13px] text-muted">
                        No staff members match this role filter.
                      </td>
                    </tr>
                  ) : (
                    filteredMembers.map((m) => {
                      const st = STATUS_STYLE[m.status]
                      return (
                        <tr key={m.memberId}>
                          <td>
                            <div className="flex items-center gap-2.5">
                              <span className="flex size-8 shrink-0 items-center justify-center rounded-full border border-line bg-paper text-[11px] font-bold uppercase text-ink">
                                {(m.name || m.email).slice(0, 2)}
                              </span>
                              <div className="min-w-0">
                                <p className="truncate text-[13px] font-semibold text-ink">
                                  {m.name || m.email.split('@')[0]}
                                  {m.userId === currentUserId ? (
                                    <span className="ml-1.5 text-[11px] font-normal text-muted">(you)</span>
                                  ) : null}
                                </p>
                                <p className="truncate text-[11.5px] text-muted">{m.email}</p>
                              </div>
                            </div>
                          </td>
                          <td>
                            {canManage ? (
                              <SelectMenu
                                options={ROLE_OPTIONS_LIST}
                                defaultValue={m.role}
                                onChange={(val) => handleRoleChange(m.memberId, val)}
                                disabled={pending}
                                className="w-[156px]"
                              />
                            ) : (
                              <span className={cn('inline-flex rounded-md border px-2 py-0.5 text-[11.5px] font-semibold', ROLE_BADGE_STYLE[m.role])}>
                                {ROLE_LABELS[m.role]}
                              </span>
                            )}
                          </td>
                          <td>
                            <span className={cn('inline-flex items-center gap-1.5 text-[12px] font-medium', st.cls)}>
                              <span className={cn('size-1.5 rounded-full', st.dot)} />
                              {st.label}
                            </span>
                          </td>
                          <td className="text-right font-mono text-[12.5px] tabular-nums text-ink">
                            {m.activeOrdersCount}
                          </td>
                          <td className="text-right font-mono text-[12.5px] font-medium tabular-nums text-ink">
                            {m.todayWorkedLabel}
                          </td>
                          <td className="text-right font-mono text-[12.5px] tabular-nums text-muted">
                            {m.weekWorkedLabel}
                          </td>
                          {canManage ? (
                            <td className="text-right">
                              {m.userId !== currentUserId ? (
                                <ActionButton
                                  action={removeMember.bind(null, m.memberId)}
                                  label="Remove"
                                  pendingLabel="…"
                                  confirmText={`Remove ${m.name || m.email} from this outlet? They will lose portal access immediately.`}
                                  className="rounded-md border border-line px-2.5 py-1 text-[11.5px] font-medium text-muted hover:border-red hover:text-red"
                                />
                              ) : (
                                <span className="text-[11px] text-muted">—</span>
                              )}
                            </td>
                          ) : null}
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {invites.length > 0 ? (
            <div className="overflow-hidden rounded-xl border border-dashed border-line bg-white">
              <div className="flex items-center justify-between border-b border-line bg-[#faf8f5] px-4 py-2">
                <h2 className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-muted">
                  Pending Invitations ({invites.length})
                </h2>
              </div>
              <ul className="divide-y divide-line/70">
                {invites.map((inv) => (
                  <li key={inv.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-[12.5px]">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <Mail className="size-3.5 shrink-0 text-muted" />
                      <span className="truncate font-medium text-ink">{inv.email}</span>
                      <span className={cn('rounded border px-1.5 py-0.5 text-[10.5px] font-semibold', ROLE_BADGE_STYLE[inv.role])}>
                        {ROLE_LABELS[inv.role]}
                      </span>
                      <span className="text-[11px] text-muted">
                        expires {formatDateLabel(inv.expiresAt.slice(0, 10), { year: true })}
                      </span>
                    </div>
                    {canManage ? (
                      <ActionButton
                        action={cancelInvite.bind(null, inv.id)}
                        label="Cancel"
                        pendingLabel="…"
                        confirmText={`Cancel invitation for ${inv.email}?`}
                        className="rounded-md border border-line px-2 py-1 text-[11px] font-medium text-muted hover:border-red hover:text-red"
                      />
                    ) : null}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      ) : null}

      {/* TAB 2: ROLES & ACCESS MATRIX */}
      {tab === 'roles' ? (
        <div className="grid gap-4">
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
            {ROLE_OPTIONS.map((role) => (
              <div key={role} className="rounded-xl border border-line bg-white p-3.5">
                <span className={cn('inline-flex rounded-md border px-2 py-0.5 text-[11px] font-semibold', ROLE_BADGE_STYLE[role])}>
                  {ROLE_LABELS[role]}
                </span>
                <p className="mt-2 text-[11.5px] leading-relaxed text-muted">
                  {ROLE_DESCRIPTIONS[role]}
                </p>
              </div>
            ))}
          </div>

          <div className="overflow-hidden rounded-xl border border-line bg-white">
            <div className="overflow-x-auto">
              <table className="dg-table">
                <thead>
                  <tr>
                    <th className="w-[34%]">Module / Permission</th>
                    {ROLE_OPTIONS.map((role) => (
                      <th key={role} className="text-center">
                        {ROLE_LABELS[role]}
                      </th>
                    ))}
                    <th className="text-right">Portal Link</th>
                  </tr>
                </thead>
                <tbody>
                  {ACCESS_ROWS.map((row) => (
                    <tr key={row.module}>
                      <td className="font-medium text-ink">{row.module}</td>
                      {ROLE_OPTIONS.map((role) => {
                        const allowed = can(role, row.capability)
                        return (
                          <td key={role} className="text-center">
                            {allowed ? (
                              <span className="inline-flex size-5 items-center justify-center rounded-full bg-[#edf7ef] text-[#1f6a32]">
                                <Check className="size-3" strokeWidth={2.5} />
                              </span>
                            ) : (
                              <span className="inline-flex size-5 items-center justify-center text-line">
                                <Minus className="size-3" />
                              </span>
                            )}
                          </td>
                        )
                      })}
                      <td className="text-right whitespace-nowrap">
                        {row.portalUrl ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => copyPortal(row.portalUrl!)}
                              className="inline-flex h-6 items-center gap-1 rounded border border-line bg-white px-2 text-[10.5px] font-medium text-muted hover:border-ink/30 hover:text-ink"
                            >
                              {copiedUrl === row.portalUrl ? (
                                <>
                                  <Check className="size-3 text-[#1f6a32]" /> Copied
                                </>
                              ) : (
                                <>
                                  <Copy className="size-3" /> Copy
                                </>
                              )}
                            </button>
                            <a
                              href={row.portalUrl}
                              className="inline-flex size-6 items-center justify-center rounded border border-line bg-white text-muted hover:text-ink"
                              title="Open"
                            >
                              <ExternalLink className="size-3" />
                            </a>
                          </div>
                        ) : (
                          '—'
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : null}

      {/* TAB 3: RECENT SHIFTS */}
      {tab === 'shifts' ? (
        <div className="overflow-hidden rounded-xl border border-line bg-white">
          <div className="overflow-x-auto">
            <table className="dg-table">
              <thead>
                <tr>
                  <th>Staff</th>
                  <th>Role</th>
                  <th>Clock In</th>
                  <th>Clock Out</th>
                  <th className="text-right">Worked</th>
                  <th className="text-right">Break</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {recentShifts.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-[13px] text-muted">
                      No shifts logged over the last 7 days.
                    </td>
                  </tr>
                ) : (
                  recentShifts.map((s) => (
                    <tr key={s.id}>
                      <td className="font-semibold text-ink">{s.userName}</td>
                      <td className="capitalize text-muted">{s.role}</td>
                      <td className="whitespace-nowrap font-mono text-[12px]">{formatDateTimeIST(s.startedAt)}</td>
                      <td className="whitespace-nowrap font-mono text-[12px] text-muted">
                        {s.endedAt ? formatDateTimeIST(s.endedAt) : '—'}
                      </td>
                      <td className="text-right font-mono text-[12.5px] font-semibold tabular-nums">
                        {s.workedLabel}
                      </td>
                      <td className="text-right font-mono text-[12.5px] tabular-nums text-muted">
                        {s.breakLabel}
                      </td>
                      <td>
                        <span className={cn('text-[12px] font-medium capitalize', s.status === 'active' ? 'text-[#1f6a32]' : s.status === 'on_break' ? 'text-amber-700' : 'text-muted')}>
                          {s.status === 'ended' ? 'Completed' : s.status.replace('_', ' ')}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {/* Add / Invite Staff Modal */}
      {showInvite ? (
        <Modal
          title="Add Staff Member"
          subtitle="They sign in with their email using a one-time OTP code — no passwords needed."
          onClose={() => setShowInvite(false)}
          widthClass="max-w-md"
        >
          <form onSubmit={handleInvite} className="grid gap-3.5">
            <label className="grid gap-1">
              <span className="text-[12.5px] font-semibold text-ink">Email Address *</span>
              <input
                type="email"
                required
                autoFocus
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="waiter@yourrestaurant.in"
                className="dg-input"
              />
            </label>
            <SelectMenu
              label="Role & Portal Access"
              options={ROLE_OPTIONS_LIST}
              defaultValue={inviteRole}
              onChange={(v) => setInviteRole(v as MemberRole)}
            />
            <p className="rounded-lg border border-line bg-paper px-3 py-2 text-[12px] text-muted">
              {ROLE_DESCRIPTIONS[inviteRole]}
            </p>
            {inviteError ? <p className="text-[12px] font-medium text-red">{inviteError}</p> : null}
            <div className="flex items-center justify-end gap-2 pt-1">
              <button type="button" onClick={() => setShowInvite(false)} className="dg-btn dg-btn-outline dg-btn-sm">
                Cancel
              </button>
              <button type="submit" disabled={pending} className="dg-btn dg-btn-primary dg-btn-sm">
                {pending ? 'Sending…' : 'Send Invite'}
              </button>
            </div>
          </form>
        </Modal>
      ) : null}
    </div>
  )
}
