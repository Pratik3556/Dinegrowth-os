'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { CheckCircle2, KeyRound, Save } from 'lucide-react'
import { AgencySnapshotsManager } from '@/components/agency/snapshots-manager'
import { AgencyToolsDashboard } from '@/components/agency/tools-dashboard'
import { EmailTemplatesViewer } from '@/components/agency/email-templates-viewer'
import { AppearanceSettingsPanel } from '@/components/ui/appearance-settings-panel'
import { ColorPicker } from '@/components/ui/color-picker'
import { SelectMenu } from '@/components/ui/select-menu'
import type { CodeEmailTemplate } from '@/lib/agency/email-catalog'
import { PLANS, type PlanKey } from '@/lib/billing'
import type { AgencySettings } from '@/lib/db/schema'
import { formatDateTimeIST } from '@/lib/format'
import { cn } from '@/lib/utils'

type TabKey = 'general' | 'appearance' | 'security' | 'snapshots' | 'emails' | 'tools'

type AuthorizedRow = {
  email: string
  name: string
  hasPin: boolean
  pinUpdatedAt: string | null
  lastLoginAt: string | null
  isCurrent: boolean
}

type SnapshotRow = {
  id: string
  name: string
  description: string | null
  category: string
  categoriesCount: number
  itemsCount: number
  createdAt: string
}

const TABS: Array<{ key: TabKey; label: string }> = [
  { key: 'general', label: 'General' },
  { key: 'appearance', label: 'Appearance' },
  { key: 'security', label: 'Security & PIN' },
  { key: 'snapshots', label: 'Snapshots' },
  { key: 'emails', label: 'Email Templates' },
  { key: 'tools', label: 'System & Tools' },
]

export function AgencySettingsHub({
  initialTab,
  initialSettings,
  authorizedEmails,
  currentEmail,
  teamDomain,
  snapshots,
  outlets,
  emailTemplates,
  healthChecks,
  counts,
}: {
  initialTab: TabKey
  initialSettings: Omit<AgencySettings, 'updatedAt'>
  authorizedEmails: AuthorizedRow[]
  currentEmail: string
  teamDomain: string
  snapshots: SnapshotRow[]
  outlets: Array<{ id: string; name: string }>
  emailTemplates: CodeEmailTemplate[]
  healthChecks: Array<{ label: string; ok: boolean; detail: string }>
  counts: { restaurants: number; orders: number; guests: number; hotLogs: number }
}) {
  const router = useRouter()
  const [tab, setTab] = useState<TabKey>(initialTab)
  const [settings, setSettings] = useState(initialSettings)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null)

  const [currentPin, setCurrentPin] = useState('')
  const [newPin, setNewPin] = useState('')
  const [confirmPin, setConfirmPin] = useState('')
  const [pinBusy, setPinBusy] = useState(false)
  const [pinMessage, setPinMessage] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null)

  function switchTab(next: TabKey) {
    setTab(next)
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href)
      url.searchParams.set('tab', next)
      window.history.replaceState({}, '', url.toString())
    }
  }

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
    <div className="grid w-full min-w-0 gap-4">
      <div>
        <h1 className="text-[19px] font-semibold tracking-tight text-ink">Settings</h1>
        <p className="text-[12.5px] text-muted">
          Branding, GST invoicing details, security, snapshots, email templates, and system tools.
        </p>
      </div>

      {/* Consolidated Settings Sub-Tabs */}
      <div className="no-scrollbar flex items-center gap-1 overflow-x-auto border-b border-line pb-2">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => switchTab(t.key)}
            className={cn(
              'shrink-0 rounded-md px-3 py-1.5 text-[12.5px] font-medium transition-colors',
              tab === t.key ? 'bg-red text-white' : 'text-muted hover:bg-white hover:text-ink',
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'general' ? (
        <form onSubmit={saveSettings} className="grid w-full min-w-0 gap-4 rounded-xl border border-line bg-white p-5">
          {message ? (
            <div
              className={`flex items-center gap-2 rounded-lg border px-3.5 py-2 text-[12.5px] font-medium ${
                message.kind === 'ok'
                  ? 'border-[#b9dfc1] bg-[#edf7ef] text-[#1f6a32]'
                  : 'border-red/25 bg-red/[0.06] text-red'
              }`}
            >
              <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
              {message.text}
            </div>
          ) : null}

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
            <ColorPicker
              label="Primary brand color"
              value={settings.primaryColor}
              onChange={(hex) => setSettings((s) => ({ ...s, primaryColor: hex }))}
            />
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

          <div className="border-t border-line pt-4">
            <h2 className="text-[14.5px] font-semibold text-ink">Legal &amp; GST Invoice Details</h2>
            <p className="mt-0.5 text-[12px] text-muted">
              Printed on every client subscription invoice generated from Billing.
            </p>
            <div className="mt-3 grid gap-4 sm:grid-cols-2">
              <label className="grid gap-1">
                <span className="text-[12px] font-medium text-ink">Legal business name</span>
                <input
                  value={settings.legalName ?? ''}
                  onChange={(e) => setSettings((s) => ({ ...s, legalName: e.target.value }))}
                  placeholder="DineGrowth Technologies"
                  className="dg-input"
                />
              </label>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="grid gap-1">
                  <span className="text-[12px] font-medium text-ink">GSTIN</span>
                  <input
                    value={settings.gstin ?? ''}
                    onChange={(e) => setSettings((s) => ({ ...s, gstin: e.target.value.toUpperCase() }))}
                    placeholder="27ABCDE1234F1Z5"
                    className="dg-input font-mono"
                  />
                </label>
                <label className="grid gap-1">
                  <span className="text-[12px] font-medium text-ink">Invoice prefix</span>
                  <input
                    value={settings.invoicePrefix}
                    onChange={(e) =>
                      setSettings((s) => ({ ...s, invoicePrefix: e.target.value.toUpperCase() }))
                    }
                    placeholder="DG-INV"
                    className="dg-input font-mono"
                  />
                </label>
              </div>
              <label className="grid gap-1 sm:col-span-2">
                <span className="text-[12px] font-medium text-ink">Registered address</span>
                <input
                  value={settings.address ?? ''}
                  onChange={(e) => setSettings((s) => ({ ...s, address: e.target.value }))}
                  placeholder="Mumbai, Maharashtra, India"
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
      ) : tab === 'appearance' ? (
        <AppearanceSettingsPanel
          title="Agency appearance"
          description="Choose how the Agency Control Center looks — Light or Matte Dark mode, surface tones, accent colour, font style, and corner shape."
        />
      ) : tab === 'security' ? (
        <div className="grid w-full min-w-0 gap-4">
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
              <p className={`text-[12.5px] font-medium ${pinMessage.kind === 'ok' ? 'text-[#1f6a32]' : 'text-red'}`}>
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

          <section className="overflow-hidden rounded-xl border border-line bg-white">
            <div className="flex flex-col gap-1 border-b border-line px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-[14.5px] font-semibold text-ink">Authorized Zero Trust Access</h2>
                <p className="text-[12px] text-muted">
                  Protected by <span className="font-mono">{teamDomain}</span> with individual 6-digit PINs per email.
                </p>
              </div>
              <span className="text-[11.5px] font-medium text-muted">
                {authorizedEmails.length} allowed emails
              </span>
            </div>
            <div className="w-full overflow-hidden">
              <table className="w-full table-fixed border-collapse text-left">
                <thead>
                  <tr className="border-b border-line bg-paper/50 text-[11px] font-medium text-muted">
                    <th className="w-[44%] px-4 py-2.5 sm:w-[36%]">Email</th>
                    <th className="w-[26%] px-2.5 py-2.5 sm:w-[18%]">PIN status</th>
                    <th className="hidden w-[23%] px-2.5 py-2.5 md:table-cell">PIN updated</th>
                    <th className="w-[30%] px-4 py-2.5 text-right sm:w-[23%]">Last unlocked</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/70 text-[12.5px]">
                  {authorizedEmails.map((row) => (
                    <tr key={row.email} className="h-11 bg-white">
                      <td className="truncate px-4 py-2 font-medium text-ink" title={row.email}>
                        {row.email}
                        {row.isCurrent ? (
                          <span className="ml-1.5 text-[10.5px] font-normal text-muted">(you)</span>
                        ) : null}
                      </td>
                      <td className="truncate px-2.5 py-2">
                        <span className={`text-[12px] font-medium ${row.hasPin ? 'text-[#1f6a32]' : 'text-amber-700'}`}>
                          {row.hasPin ? 'PIN active' : 'Not set yet'}
                        </span>
                      </td>
                      <td className="hidden truncate px-2.5 py-2 text-muted md:table-cell">
                        {formatDateTimeIST(row.pinUpdatedAt)}
                      </td>
                      <td className="truncate px-4 py-2 text-right text-muted">
                        {formatDateTimeIST(row.lastLoginAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      ) : tab === 'snapshots' ? (
        <AgencySnapshotsManager
          initialSnapshots={snapshots}
          outlets={outlets}
          primaryColor={settings.primaryColor}
        />
      ) : tab === 'emails' ? (
        <EmailTemplatesViewer
          templates={emailTemplates}
          defaultRecipient={currentEmail}
          primaryColor={settings.primaryColor}
        />
      ) : (
        <AgencyToolsDashboard
          checks={healthChecks}
          counts={counts}
          primaryColor={settings.primaryColor}
        />
      )}
    </div>
  )
}
