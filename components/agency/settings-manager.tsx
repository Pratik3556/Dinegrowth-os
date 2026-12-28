'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { CheckCircle2, KeyRound, Save } from 'lucide-react'
import { SelectMenu } from '@/components/ui/select-menu'
import { PLANS, type PlanKey } from '@/lib/billing'
import { formatDateTimeIST } from '@/lib/format'
import type { AgencySettings } from '@/lib/db/schema'

type AuthorizedRow = {
  email: string
  name: string
  hasPin: boolean
  pinUpdatedAt: string | null
  lastLoginAt: string | null
  isCurrent: boolean
}

export function AgencySettingsManager({
  initialSettings,
  authorizedEmails,
  currentEmail,
  teamDomain,
}: {
  initialSettings: Omit<AgencySettings, 'updatedAt'>
  authorizedEmails: AuthorizedRow[]
  currentEmail: string
  teamDomain: string
}) {
  const router = useRouter()
  const [settings, setSettings] = useState(initialSettings)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null)

  const [currentPin, setCurrentPin] = useState('')
  const [newPin, setNewPin] = useState('')
  const [confirmPin, setConfirmPin] = useState('')
  const [pinBusy, setPinBusy] = useState(false)
  const [pinMessage, setPinMessage] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null)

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

  async function handleChangePin(e: React.FormEvent) {
    e.preventDefault()
    if (newPin !== confirmPin) {
      setPinMessage({ kind: 'err', text: 'New PINs do not match.' })
      return
    }
    setPinBusy(true)
    setPinMessage(null)
    try {
      const res = await fetch('/api/agency/auth/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'change_pin', currentPin, newPin }),
      })
      const json = (await res.json()) as { ok?: boolean; error?: string }
      if (!res.ok || !json.ok) {
        setPinMessage({ kind: 'err', text: json.error ?? 'Could not update PIN.' })
        return
      }
      setCurrentPin('')
      setNewPin('')
      setConfirmPin('')
      setPinMessage({ kind: 'ok', text: `6-digit PIN updated for ${currentEmail}.` })
      router.refresh()
    } catch {
      setPinMessage({ kind: 'err', text: 'Network error. Please try again.' })
    } finally {
      setPinBusy(false)
    }
  }

  return (
    <div className="grid gap-5">
      <div>
        <h1 className="text-[20px] font-semibold tracking-tight text-ink">Settings</h1>
        <p className="mt-0.5 text-[13px] text-muted">
          Agency branding, domains, personal 6-digit PIN, and Zero Trust access.
        </p>
      </div>

      {message ? (
        <div
          className={`flex items-center gap-2 rounded-lg border px-4 py-2 text-[12.5px] font-medium ${
            message.kind === 'ok'
              ? 'border-[#b9dfc1] bg-[#edf7ef] text-[#1f6a32]'
              : 'border-red/25 bg-red/[0.06] text-red'
          }`}
        >
          <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
          {message.text}
        </div>
      ) : null}

      <form onSubmit={saveSettings} className="grid gap-4 rounded-xl border border-line bg-white p-5">
        <h2 className="text-[14.5px] font-semibold text-ink">Branding &amp; Defaults</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="grid gap-1">
            <span className="text-[12px] font-medium text-ink">Agency name</span>
            <input
              required
              value={settings.agencyName}
              onChange={(e) => setSettings((s) => ({ ...s, agencyName: e.target.value }))}
              className="dg-input"
            />
          </label>
          <label className="grid gap-1">
            <span className="text-[12px] font-medium text-ink">Support email</span>
            <input
              type="email"
              required
              value={settings.supportEmail}
              onChange={(e) => setSettings((s) => ({ ...s, supportEmail: e.target.value }))}
              className="dg-input"
            />
          </label>
          <label className="grid gap-1">
            <span className="text-[12px] font-medium text-ink">Client app domain</span>
            <input
              required
              value={settings.appDomain}
              onChange={(e) => setSettings((s) => ({ ...s, appDomain: e.target.value }))}
              className="dg-input"
            />
          </label>
          <label className="grid gap-1">
            <span className="text-[12px] font-medium text-ink">Agency portal domain</span>
            <input
              required
              value={settings.agencyDomain}
              onChange={(e) => setSettings((s) => ({ ...s, agencyDomain: e.target.value }))}
              className="dg-input"
            />
          </label>
          <label className="grid gap-1">
            <span className="text-[12px] font-medium text-ink">Primary brand color</span>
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
        <div className="flex justify-end pt-1">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg px-4 text-[12.5px] font-medium text-white disabled:opacity-50"
            style={{ backgroundColor: settings.primaryColor }}
          >
            <Save className="size-3.5" aria-hidden="true" />
            {saving ? 'Saving…' : 'Save settings'}
          </button>
        </div>
      </form>

      {/* Personal 6-digit PIN Change */}
      <form onSubmit={handleChangePin} className="grid gap-4 rounded-xl border border-line bg-white p-5">
        <div>
          <h2 className="text-[14.5px] font-semibold text-ink">Change my 6-digit PIN</h2>
          <p className="mt-0.5 text-[12px] text-muted">
            Updates only the PIN for <span className="font-medium text-ink">{currentEmail}</span>.
          </p>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="grid gap-1">
            <span className="text-[12px] font-medium text-ink">Current PIN</span>
            <input
              type="password"
              inputMode="numeric"
              maxLength={6}
              required
              value={currentPin}
              onChange={(e) => setCurrentPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="••••••"
              className="dg-input font-mono tracking-[0.3em]"
            />
          </label>
          <label className="grid gap-1">
            <span className="text-[12px] font-medium text-ink">New PIN</span>
            <input
              type="password"
              inputMode="numeric"
              maxLength={6}
              required
              value={newPin}
              onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="••••••"
              className="dg-input font-mono tracking-[0.3em]"
            />
          </label>
          <label className="grid gap-1">
            <span className="text-[12px] font-medium text-ink">Confirm new PIN</span>
            <input
              type="password"
              inputMode="numeric"
              maxLength={6}
              required
              value={confirmPin}
              onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="••••••"
              className="dg-input font-mono tracking-[0.3em]"
            />
          </label>
        </div>
        {pinMessage ? (
          <p
            className={`text-[12.5px] font-medium ${
              pinMessage.kind === 'ok' ? 'text-[#1f6a32]' : 'text-red'
            }`}
          >
            {pinMessage.text}
          </p>
        ) : null}
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={pinBusy || currentPin.length !== 6 || newPin.length !== 6 || confirmPin.length !== 6}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-ink px-4 text-[12.5px] font-medium text-white disabled:opacity-50"
          >
            <KeyRound className="size-3.5" aria-hidden="true" />
            {pinBusy ? 'Updating…' : 'Update PIN'}
          </button>
        </div>
      </form>

      {/* Authorized Zero Trust Emails */}
      <section className="overflow-hidden rounded-xl border border-line bg-white">
        <div className="flex flex-col gap-1 border-b border-line px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-[14.5px] font-semibold text-ink">Authorized Zero Trust Access</h2>
            <p className="text-[12px] text-muted">
              Protected by <span className="font-mono">{teamDomain}</span> with individual 6-digit
              PINs per email.
            </p>
          </div>
          <span className="text-[11.5px] font-medium text-muted">
            {authorizedEmails.length} allowed emails
          </span>
        </div>
        <div className="no-scrollbar overflow-x-auto">
          <table className="w-full min-w-[560px] border-collapse text-left">
            <thead>
              <tr className="border-b border-line bg-paper/50 text-[11px] font-medium text-muted">
                <th className="px-5 py-2.5">Email</th>
                <th className="px-3 py-2.5">PIN status</th>
                <th className="px-3 py-2.5">PIN updated</th>
                <th className="px-5 py-2.5">Last unlocked</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line/70 text-[13px]">
              {authorizedEmails.map((row) => (
                <tr key={row.email} className="h-11 bg-white">
                  <td className="px-5 py-2 font-medium text-ink">
                    {row.email}
                    {row.isCurrent ? (
                      <span className="ml-2 text-[11px] font-normal text-muted">(you)</span>
                    ) : null}
                  </td>
                  <td className="px-3 py-2">
                    <span
                      className={`text-[12px] font-medium ${
                        row.hasPin ? 'text-[#1f6a32]' : 'text-amber-700'
                      }`}
                    >
                      {row.hasPin ? 'PIN active' : 'Not set yet'}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-muted">{formatDateTimeIST(row.pinUpdatedAt)}</td>
                  <td className="px-5 py-2 text-muted">{formatDateTimeIST(row.lastLoginAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
