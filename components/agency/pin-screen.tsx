'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowLeft, KeyRound, Loader2, Lock } from 'lucide-react'
import { BrandMark } from '@/components/ui/brand'

export function AgencyPinScreen({
  mode,
  email,
  agencyName,
  primaryColor,
  devBypass,
}: {
  mode: 'setup' | 'unlock'
  email: string
  agencyName: string
  primaryColor: string
  devBypass?: boolean
}) {
  const router = useRouter()
  const [view, setView] = useState<'setup' | 'unlock' | 'forgot_sent'>(mode)
  const [pin, setPin] = useState('')
  const [confirmPin, setConfirmPin] = useState('')
  const [resetCode, setResetCode] = useState('')
  const [newPin, setNewPin] = useState('')
  const [devCode, setDevCode] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)

  async function submitUnlock(candidatePin: string) {
    setBusy(true)
    setError(null)
    try {
      const res = await fetch('/api/agency/auth/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'unlock_pin', pin: candidatePin }),
      })
      const data = (await res.json()) as { ok?: boolean; error?: string; redirect?: string }
      if (!res.ok || !data.ok) {
        setError(data.error ?? 'Incorrect PIN.')
        setPin('')
        setBusy(false)
        return
      }
      router.replace(data.redirect ?? '/agency')
      router.refresh()
    } catch {
      setError('Network error. Please try again.')
      setBusy(false)
    }
  }

  async function handleSetup(e: React.FormEvent) {
    e.preventDefault()
    if (pin.length !== 6) {
      setError('Enter a 6-digit PIN.')
      return
    }
    if (pin !== confirmPin) {
      setError('PINs do not match.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      const res = await fetch('/api/agency/auth/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'setup_pin', pin }),
      })
      const data = (await res.json()) as { ok?: boolean; error?: string; redirect?: string }
      if (!res.ok || !data.ok) {
        setError(data.error ?? 'Could not save PIN.')
        return
      }
      router.replace(data.redirect ?? '/agency')
      router.refresh()
    } catch {
      setError('Network error. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  async function handleUnlockSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (pin.length !== 6) return
    await submitUnlock(pin)
  }

  async function requestForgotPin() {
    setBusy(true)
    setError(null)
    setInfo(null)
    setDevCode(null)
    try {
      const res = await fetch('/api/agency/auth/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'forgot_request' }),
      })
      const data = (await res.json()) as { ok?: boolean; error?: string; devCode?: string }
      if (!res.ok || !data.ok) {
        setError(data.error ?? 'Could not send reset code.')
        return
      }
      if (data.devCode) setDevCode(data.devCode)
      setResetCode('')
      setNewPin('')
      setInfo(`Recovery code sent to ${email}.`)
      setView('forgot_sent')
    } catch {
      setError('Network error. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  async function handleForgotReset(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const res = await fetch('/api/agency/auth/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'forgot_reset', code: resetCode, newPin }),
      })
      const data = (await res.json()) as { ok?: boolean; error?: string; redirect?: string }
      if (!res.ok || !data.ok) {
        setError(data.error ?? 'Could not reset PIN.')
        return
      }
      router.replace(data.redirect ?? '/agency')
      router.refresh()
    } catch {
      setError('Network error. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-paper px-4 py-12">
      <div className="w-full max-w-[360px]">
        <div className="mb-6 flex flex-col items-center text-center">
          <BrandMark size="md" />
          <p className="mt-2 text-[12px] text-muted">
            {agencyName} · <span className="font-medium text-ink">{email}</span>
          </p>
          {devBypass ? (
            <p className="mt-1 text-[11px] text-amber-700">Local dev bypass active</p>
          ) : null}
        </div>

        <div className="rounded-xl border border-line bg-white p-6">
          {view === 'setup' ? (
            <form onSubmit={handleSetup} className="grid gap-3.5">
              <div>
                <h1 className="text-[18px] font-semibold tracking-tight text-ink">
                  Create your 6-digit PIN
                </h1>
                <p className="mt-0.5 text-[12.5px] text-muted">
                  Personal unlock PIN for <span className="font-medium text-ink">{email}</span>.
                </p>
              </div>

              <label className="grid gap-1">
                <span className="text-[12px] font-medium text-ink">New PIN</span>
                <input
                  type="password"
                  inputMode="numeric"
                  autoComplete="new-password"
                  maxLength={6}
                  required
                  autoFocus
                  value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="••••••"
                  className="dg-input text-center font-mono text-[22px] tracking-[0.4em]"
                />
              </label>

              <label className="grid gap-1">
                <span className="text-[12px] font-medium text-ink">Confirm PIN</span>
                <input
                  type="password"
                  inputMode="numeric"
                  autoComplete="new-password"
                  maxLength={6}
                  required
                  value={confirmPin}
                  onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="••••••"
                  className="dg-input text-center font-mono text-[22px] tracking-[0.4em]"
                />
              </label>

              {error ? (
                <p className="rounded-lg border border-red/25 bg-red/[0.06] px-3 py-2 text-[12px] text-red">
                  {error}
                </p>
              ) : null}

              <button
                type="submit"
                disabled={busy || pin.length !== 6 || confirmPin.length !== 6}
                className="mt-1 inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-lg text-[13px] font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-50"
                style={{ backgroundColor: primaryColor }}
              >
                <KeyRound className="size-4" aria-hidden="true" />
                {busy ? 'Saving…' : 'Set PIN & enter'}
              </button>
            </form>
          ) : view === 'unlock' ? (
            <form onSubmit={handleUnlockSubmit} className="grid gap-3.5">
              <div>
                <h1 className="text-[18px] font-semibold tracking-tight text-ink">Enter PIN</h1>
                <p className="mt-0.5 text-[12.5px] text-muted">
                  Unlock {agencyName} with your 6-digit PIN.
                </p>
              </div>

              <input
                type="password"
                inputMode="numeric"
                autoComplete="off"
                maxLength={6}
                required
                autoFocus
                disabled={busy}
                value={pin}
                onChange={(e) => {
                  const next = e.target.value.replace(/\D/g, '').slice(0, 6)
                  setPin(next)
                  if (next.length === 6) {
                    void submitUnlock(next)
                  }
                }}
                placeholder="••••••"
                className="dg-input text-center font-mono text-[24px] tracking-[0.45em]"
              />

              {error ? (
                <p className="rounded-lg border border-red/25 bg-red/[0.06] px-3 py-2 text-[12px] text-red">
                  {error}
                </p>
              ) : null}

              <button
                type="submit"
                disabled={busy || pin.length !== 6}
                className="mt-1 inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-lg text-[13px] font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-50"
                style={{ backgroundColor: primaryColor }}
              >
                {busy ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Lock className="size-4" aria-hidden="true" />
                )}
                {busy ? 'Unlocking…' : 'Unlock'}
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={requestForgotPin}
                className="text-center text-[12px] font-medium text-muted transition-colors hover:text-ink"
              >
                Forgot PIN? Send reset code to my email
              </button>
            </form>
          ) : (
            <form onSubmit={handleForgotReset} className="grid gap-3.5">
              <div>
                <h1 className="text-[18px] font-semibold tracking-tight text-ink">Reset PIN</h1>
                <p className="mt-0.5 text-[12.5px] text-muted">
                  {info ?? `Enter the 6-digit code emailed to ${email}.`}
                </p>
              </div>

              {devCode ? (
                <div className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-[12px] text-amber-900">
                  Local dev code: <strong className="font-mono tracking-widest">{devCode}</strong>
                </div>
              ) : null}

              <label className="grid gap-1">
                <span className="text-[12px] font-medium text-ink">Email recovery code</span>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  autoFocus
                  value={resetCode}
                  onChange={(e) => setResetCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="000000"
                  className="dg-input text-center font-mono text-[20px] tracking-[0.35em]"
                />
              </label>

              <label className="grid gap-1">
                <span className="text-[12px] font-medium text-ink">New 6-digit PIN</span>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  value={newPin}
                  onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="••••••"
                  className="dg-input text-center font-mono text-[20px] tracking-[0.35em]"
                />
              </label>

              {error ? (
                <p className="rounded-lg border border-red/25 bg-red/[0.06] px-3 py-2 text-[12px] text-red">
                  {error}
                </p>
              ) : null}

              <button
                type="submit"
                disabled={busy || resetCode.length !== 6 || newPin.length !== 6}
                className="mt-1 inline-flex h-10 w-full items-center justify-center rounded-lg text-[13px] font-medium text-white disabled:opacity-50"
                style={{ backgroundColor: primaryColor }}
              >
                {busy ? 'Resetting…' : 'Reset PIN & enter'}
              </button>

              <button
                type="button"
                onClick={() => {
                  setView('unlock')
                  setError(null)
                }}
                className="inline-flex items-center justify-center gap-1 text-[12px] font-medium text-muted hover:text-ink"
              >
                <ArrowLeft className="size-3.5" aria-hidden="true" />
                Back to PIN
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  )
}
