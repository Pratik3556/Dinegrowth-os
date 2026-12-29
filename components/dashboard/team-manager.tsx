'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { SelectMenu } from '@/components/ui/select-menu'
import { ActionButton } from '@/components/dashboard/action-button'
import { ROLE_DESCRIPTIONS, ROLE_LABELS, ROLE_OPTIONS } from '@/lib/permissions'
import { cancelInvite, inviteMember, removeMember, updateMemberRole } from '@/lib/actions/settings'
import type { MemberRole } from '@/lib/db/schema'
import { formatDateLabel } from '@/lib/format'

export type TeamMember = {
  memberId: string
  userId: string
  name: string | null
  email: string
  role: MemberRole
}

export type PendingInvite = {
  id: string
  email: string
  role: MemberRole
  expiresAt: string
}

const ROLE_OPTIONS_LIST = ROLE_OPTIONS.map((role) => ({
  value: role,
  label: ROLE_LABELS[role],
  hint:
    role === 'owner'
      ? 'Full access'
      : role === 'manager'
        ? 'Runs the floor'
        : role === 'waiter'
          ? 'Orders & floor'
          : role === 'kitchen'
            ? 'Kitchen KDS'
            : 'Host stand only',
}))

export function TeamManager({
  members,
  invites,
  canManage,
  currentUserId,
}: {
  members: TeamMember[]
  invites: PendingInvite[]
  canManage: boolean
  currentUserId: string
}) {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [inviteRole, setInviteRole] = useState<MemberRole>('host')
  const [inviteError, setInviteError] = useState('')
  const [inviteMessage, setInviteMessage] = useState('')
  const [pending, startTransition] = useTransition()

  function submitInvite(event: React.FormEvent) {
    event.preventDefault()
    setInviteError('')
    setInviteMessage('')
    if (!/^\S+@\S+\.\S+$/.test(email)) {
      setInviteError('Enter a valid email address.')
      return
    }
    startTransition(async () => {
      const result = await inviteMember({ email, role: inviteRole })
      if (!result.ok) {
        setInviteError(result.error)
        return
      }
      setEmail('')
      setInviteMessage(
        result.emailed
          ? `Invitation emailed to ${email}. They sign in with a one-time code — no password.`
          : `Invitation created for ${email}. Ask them to sign in at /login with this email address to accept.`,
      )
      router.refresh()
    })
  }

  function changeRole(memberId: string, role: string) {
    startTransition(async () => {
      const result = await updateMemberRole({ memberId, role: role as MemberRole })
      if (!result.ok) {
        window.alert(result.error)
      }
      router.refresh()
    })
  }

  return (
    <div className="grid gap-5">
      <ul className="grid gap-2">
        {members.map((member) => (
          <li
            key={member.memberId}
            className="flex flex-col gap-3 rounded-2xl border border-line bg-paper p-4 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-peach text-[14px] font-bold uppercase">
                {(member.name || member.email).slice(0, 2)}
              </span>
              <span className="min-w-0">
                <span className="block truncate text-[14px] font-semibold">
                  {member.name || member.email.split('@')[0]}
                  {member.userId === currentUserId ? <span className="ml-2 text-[12px] font-normal text-muted">(you)</span> : null}
                </span>
                <span className="block truncate text-[12px] text-muted">{member.email}</span>
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {canManage ? (
                <>
                  <SelectMenu
                    options={ROLE_OPTIONS_LIST}
                    defaultValue={member.role}
                    onChange={(value) => changeRole(member.memberId, value)}
                    disabled={pending}
                    className="w-[150px]"
                  />
                  <ActionButton
                    action={removeMember.bind(null, member.memberId)}
                    label="Remove"
                    pendingLabel="Removing…"
                    confirmText={`Remove ${member.name || member.email} from ${'this outlet'}? They will lose access immediately.`}
                    className="rounded-full border border-line px-3 py-1.5 text-[12px] font-semibold text-muted hover:border-red hover:text-red"
                  />
                </>
              ) : (
                <span className="dg-chip border-line bg-white">{ROLE_LABELS[member.role]}</span>
              )}
            </div>
          </li>
        ))}
      </ul>

      {invites.length > 0 ? (
        <div>
          <h3 className="text-[13px] font-bold uppercase tracking-[0.055em] text-muted">Pending invitations</h3>
          <ul className="mt-2 grid gap-2">
            {invites.map((invite) => (
              <li
                key={invite.id}
                className="flex flex-col gap-2 rounded-2xl border border-dashed border-line bg-white p-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <span className="min-w-0">
                  <span className="block truncate text-[14px] font-semibold">{invite.email}</span>
                  <span className="block text-[12px] text-muted">
                    {ROLE_LABELS[invite.role]} · expires {formatDateLabel(invite.expiresAt.slice(0, 10), { year: true })}
                  </span>
                </span>
                {canManage ? (
                  <ActionButton
                    action={cancelInvite.bind(null, invite.id)}
                    label="Cancel invite"
                    pendingLabel="Cancelling…"
                    confirmText={`Cancel the invitation for ${invite.email}?`}
                    className="rounded-full border border-line px-3 py-1.5 text-[12px] font-semibold text-muted hover:border-red hover:text-red"
                  />
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {canManage ? (
        <form onSubmit={submitInvite} noValidate className="rounded-2xl border border-line bg-paper p-4">
          <h3 className="text-[16px] font-bold tracking-[-0.02em]">Invite a team member</h3>
          <p className="mt-1 text-[13px] text-muted">
            Invitations are matched to the email address when they sign in with a one-time code.
          </p>
          <div className="mt-3 grid gap-3 sm:grid-cols-[1.4fr_1fr_auto] sm:items-end">
            <label className="block">
              <span className="mb-1.5 block text-[13px] font-semibold">Email</span>
              <input
                className="dg-input"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="manager@restaurant.in"
              />
            </label>
            <SelectMenu
              label="Role"
              options={ROLE_OPTIONS_LIST}
              defaultValue={inviteRole}
              onChange={(v) => setInviteRole(v as MemberRole)}
            />
            <button type="submit" disabled={pending} className="dg-btn dg-btn-primary h-[44px]">
              {pending ? 'Sending…' : 'Send invite'}
            </button>
          </div>
          <p className="mt-3 text-[12px] leading-relaxed text-muted">
            {ROLE_DESCRIPTIONS[inviteRole]}
          </p>
          {inviteError ? (
            <p role="alert" className="mt-3 rounded-xl border border-pink-line bg-pink px-3.5 py-2.5 text-[13px] font-medium">
              {inviteError}
            </p>
          ) : null}
          {inviteMessage ? (
            <p role="status" className="mt-3 rounded-xl border border-green-line bg-green px-3.5 py-2.5 text-[13px] font-semibold">
              {inviteMessage}
            </p>
          ) : null}
        </form>
      ) : (
        <p className="rounded-2xl border border-peach-line bg-peach px-4 py-3 text-[13px]">
          Only the owner can invite or change team roles.
        </p>
      )}
    </div>
  )
}
