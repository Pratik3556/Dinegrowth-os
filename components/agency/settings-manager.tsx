'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { CheckCircle2, Plus, Save, Trash2, UserPlus } from 'lucide-react'
import { PageHeader } from '@/components/ui/brand'
import { Modal } from '@/components/ui/modal'
import { SelectMenu } from '@/components/ui/select-menu'
import { PLANS, type PlanKey } from '@/lib/billing'
import { formatDateTimeIST } from '@/lib/format'
import type { AgencyAdminRole, AgencySettings } from '@/lib/db/schema'

type SafeAdmin = {
  id: string
  email: string
  name: string
  role: AgencyAdminRole
  isActive: boolean
  lastLoginAt: string | null
  createdAt: string
}

export function AgencySettingsManager({
  initialSettings,
  initialAdmins,
  currentAdminId,
  isSuperAdmin,
}: {
  initialSettings: Omit<AgencySettings, 'updatedAt'>
  initialAdmins: SafeAdmin[]
  currentAdminId: string
  isSuperAdmin: boolean
}) {
  const router = useRouter()
  const [settings, setSettings] = useState(initialSettings)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null)

  const [admins, setAdmins] = useState(initialAdmins)
  const [showInvite, setShowInvite] = useState(false)
  const [newAdmin, setNewAdmin] = useState({
    name: '',
    email: '',
    password: '',
    role: 'member' as AgencyAdminRole,
  })
  const [inviting, setInviting] = useState(false)
  const [inviteError, setInviteError] = useState<string | null>(null)

  async function saveSettings(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    setMessage(null)
    try {
      const res = await fetch('/api/agency/settings', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(settings),
      })
      const json = (await res.json()) as { ok?: boolean; error?: string }
      if (!res.ok || !json.ok) {
        setMessage({ kind: 'err', text: json.error ?? 'Could not save agency settings.' })
        return
      }
      setMessage({ kind: 'ok', text: 'Agency settings saved.' })
      router.refresh()
    } catch {
      setMessage({ kind: 'err', text: 'Network error while saving settings.' })
    } finally {
      setSaving(false)
    }
  }

  async function addAdmin(e: React.FormEvent) {
    e.preventDefault()
    setInviting(true)
    setInviteError(null)
    try {
      const res = await fetch('/api/agency/admins', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(newAdmin),
      })
      const json = (await res.json()) as { ok?: boolean; error?: string; admin?: SafeAdmin }
      if (!res.ok || !json.ok || !json.admin) {
        setInviteError(json.error ?? 'Could not add agency member.')
        return
      }
      setAdmins((prev) => [json.admin!, ...prev])
      setShowInvite(false)
      setNewAdmin({ name: '', email: '', password: '', role: 'member' })
    } catch {
      setInviteError('Network error. Please try again.')
    } finally {
      setInviting(false)
    }
  }

  async function removeAdmin(id: string) {
    const res = await fetch('/api/agency/admins', {
      method: 'DELETE',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ adminId: id }),
    })
    if (res.ok) {
      setAdmins((prev) => prev.filter((a) => a.id !== id))
    }
  }

  return (
    <div className="grid gap-6">
      <PageHeader
        eyebrow="Agency configuration"
        title="Settings & Team"
        description="White-label agency branding, domains, default onboarding plan, and isolated agency administrator access."
      />

      {message ? (
        <div
          className={`flex items-center gap-2 rounded-xl border px-4 py-2.5 text-[13px] font-medium ${
            message.kind === 'ok'
              ? 'border-[#b9dfc1] bg-[#e8f5eb] text-[#1f6a32]'
              : 'border-red/25 bg-red/[0.06] text-red'
          }`}
        >
          <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
          {message.text}
        </div>
      ) : null}

      <form onSubmit={saveSettings} className="dg-card grid gap-4 p-6">
        <h2 className="font-display text-[22px] text-ink">Agency Branding &amp; Defaults</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="grid gap-1">
            <span className="text-[12.5px] font-semibold text-ink">Agency name</span>
            <input
              required
              value={settings.agencyName}
              onChange={(e) => setSettings((s) => ({ ...s, agencyName: e.target.value }))}
              className="dg-input"
            />
          </label>
          <label className="grid gap-1">
            <span className="text-[12.5px] font-semibold text-ink">Support email</span>
            <input
              type="email"
              required
              value={settings.supportEmail}
              onChange={(e) => setSettings((s) => ({ ...s, supportEmail: e.target.value }))}
              className="dg-input"
            />
          </label>
          <label className="grid gap-1">
            <span className="text-[12.5px] font-semibold text-ink">Client app domain</span>
            <input
              required
              value={settings.appDomain}
              onChange={(e) => setSettings((s) => ({ ...s, appDomain: e.target.value }))}
              className="dg-input"
            />
          </label>
          <label className="grid gap-1">
            <span className="text-[12.5px] font-semibold text-ink">Agency portal domain</span>
            <input
              required
              value={settings.agencyDomain}
              onChange={(e) => setSettings((s) => ({ ...s, agencyDomain: e.target.value }))}
              className="dg-input"
            />
          </label>
          <label className="grid gap-1">
            <span className="text-[12.5px] font-semibold text-ink">Primary brand color</span>
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={settings.primaryColor}
                onChange={(e) => setSettings((s) => ({ ...s, primaryColor: e.target.value }))}
                className="h-10 w-12 cursor-pointer rounded-lg border border-line bg-white p-1"
              />
              <input
                value={settings.primaryColor}
                onChange={(e) => setSettings((s) => ({ ...s, primaryColor: e.target.value }))}
                className="dg-input font-mono"
              />
            </div>
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <SelectMenu
              label="Default plan"
              defaultValue={settings.defaultPlan}
              onChange={(v) => setSettings((s) => ({ ...s, defaultPlan: v as PlanKey }))}
              options={PLANS.map((p) => ({ value: p.key, label: p.name }))}
            />
            <label className="grid gap-1">
              <span className="text-[13px] font-semibold text-ink">Trial days</span>
              <input
                type="number"
                min={1}
                max={90}
                value={settings.defaultTrialDays}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, defaultTrialDays: Number(e.target.value) || 14 }))
                }
                className="dg-input"
              />
            </label>
          </div>
        </div>
        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={saving}
            className="dg-btn dg-btn-primary dg-btn-sm"
            style={{ backgroundColor: settings.primaryColor }}
          >
            <Save className="size-3.5" aria-hidden="true" />
            {saving ? 'Saving…' : 'Save agency settings'}
          </button>
        </div>
      </form>

      {/* Isolated Agency Team */}
      <section className="dg-card overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-line p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-[22px] text-ink">Agency Admin Team</h2>
            <p className="mt-0.5 text-[12.5px] text-muted">
              Completely isolated from restaurant staff. Every admin signs in with password + Email
              OTP.
            </p>
          </div>
          {isSuperAdmin ? (
            <button
              type="button"
              onClick={() => {
                setInviteError(null)
                setShowInvite(true)
              }}
              className="dg-btn dg-btn-outline dg-btn-sm"
            >
              <Plus className="size-3.5" aria-hidden="true" />
              Add Admin
            </button>
          ) : null}
        </div>
        <div className="no-scrollbar overflow-x-auto">
          <table className="w-full min-w-[600px] border-collapse text-left">
            <thead>
              <tr className="border-b border-line bg-paper/70 text-[10.5px] font-semibold uppercase tracking-[0.09em] text-muted">
                <th className="px-5 py-2.5">Name</th>
                <th className="px-3 py-2.5">Email</th>
                <th className="px-3 py-2.5">Role</th>
                <th className="px-3 py-2.5">Last login</th>
                <th className="px-5 py-2.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line/80 text-[13px]">
              {admins.map((a) => (
                <tr key={a.id} className="h-11 bg-white">
                  <td className="px-5 py-2 font-semibold text-ink">{a.name}</td>
                  <td className="px-3 py-2 text-muted">{a.email}</td>
                  <td className="px-3 py-2">
                    <span className="rounded-full bg-stone px-2 py-0.5 text-[11px] font-semibold text-ink">
                      {a.role === 'super_admin' ? 'Super Admin' : 'Member'}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-muted">{formatDateTimeIST(a.lastLoginAt)}</td>
                  <td className="px-5 py-2 text-right">
                    {isSuperAdmin && a.id !== currentAdminId ? (
                      <button
                        type="button"
                        onClick={() => removeAdmin(a.id)}
                        className="inline-flex items-center gap-1 rounded-full border border-line px-2.5 py-1 text-[11px] font-semibold text-red hover:border-red/40 hover:bg-red/[0.05]"
                      >
                        <Trash2 className="size-3" aria-hidden="true" />
                        Remove
                      </button>
                    ) : (
                      <span className="text-[11px] text-muted">
                        {a.id === currentAdminId ? 'You' : '—'}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {showInvite ? (
        <Modal
          eyebrow="Agency access"
          title="Add agency admin"
          subtitle="Give a teammate access to this Agency Command Center. They will still verify a 6-digit email OTP on every login."
          onClose={() => setShowInvite(false)}
          widthClass="max-w-md"
        >
          <form onSubmit={addAdmin} className="grid gap-3.5">
            <label className="grid gap-1">
              <span className="text-[12.5px] font-semibold text-ink">Full name *</span>
              <input
                required
                value={newAdmin.name}
                onChange={(e) => setNewAdmin((a) => ({ ...a, name: e.target.value }))}
                className="dg-input"
              />
            </label>
            <label className="grid gap-1">
              <span className="text-[12.5px] font-semibold text-ink">Email *</span>
              <input
                type="email"
                required
                value={newAdmin.email}
                onChange={(e) => setNewAdmin((a) => ({ ...a, email: e.target.value }))}
                className="dg-input"
              />
            </label>
            <label className="grid gap-1">
              <span className="text-[12.5px] font-semibold text-ink">
                Initial password (min 10 chars) *
              </span>
              <input
                type="password"
                required
                minLength={10}
                value={newAdmin.password}
                onChange={(e) => setNewAdmin((a) => ({ ...a, password: e.target.value }))}
                className="dg-input"
              />
            </label>
            <SelectMenu
              label="Role"
              defaultValue={newAdmin.role}
              onChange={(v) => setNewAdmin((a) => ({ ...a, role: v as AgencyAdminRole }))}
              options={[
                { value: 'member', label: 'Team Member (manage clients)' },
                { value: 'super_admin', label: 'Super Admin (full access + delete)' },
              ]}
            />
            {inviteError ? (
              <p className="rounded-lg border border-red/25 bg-red/[0.06] px-3 py-2 text-[12.5px] font-medium text-red">
                {inviteError}
              </p>
            ) : null}
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowInvite(false)}
                className="dg-btn dg-btn-outline dg-btn-sm"
                disabled={inviting}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={inviting}
                className="dg-btn dg-btn-primary dg-btn-sm"
                style={{ backgroundColor: settings.primaryColor }}
              >
                <UserPlus className="size-3.5" aria-hidden="true" />
                {inviting ? 'Adding…' : 'Add Admin'}
              </button>
            </div>
          </form>
        </Modal>
      ) : null}
    </div>
  )
}
