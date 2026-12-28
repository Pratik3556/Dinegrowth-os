'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowLeft, KeyRound, Lock, ShieldCheck } from 'lucide-react'
import { BrandMark } from '@/components/ui/brand'

export function AgencyLoginForm({
  needsSetup,
  setupKeyRequired,
  agencyName,
  primaryColor,
  supportEmail,
}: {
  needsSetup: boolean
  setupKeyRequired: boolean
  agencyName: string
  primaryColor: string
  supportEmail: string
}) {
  const router = useRouter()
  const [step, setStep] = useState<'setup' | 'password' | 'otp'>(needsSetup ? 'setup' : 'password')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [setupKey, setSetupKey] = useState('')
  const [code, setCode] = useState('')
  const [devCode, setDevCode] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSetup(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const res = await fetch('/api/agency/auth/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          action: 'setup',
          name,
          email,
          password,
          ...(setupKeyRequired ? { setupKey } : {}),
        }),
      })
      const data = (await res.json()) as { ok?: boolean; error?: string; redirect?: string }
      if (!res.ok || !data.ok) {
        setError(data.error ?? 'Could not complete agency setup.')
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

  async function handlePassword(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    setDevCode(null)
    try {
      const res = await fetch('/api/agency/auth/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'password', email, password }),
      })
      const data = (await res.json()) as {
        ok?: boolean
        error?: string
        step?: string
        devCode?: string
      }
      if (!res.ok || !data.ok) {
        setError(data.error ?? 'Invalid email or password.')
        return
      }
      if (data.devCode) setDevCode(data.devCode)
      setCode('')
      setStep('otp')
    } catch {
      setError('Network error. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const res = await fetch('/api/agency/auth/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'verify_otp', code: code.trim() }),
      })
      const data = (await res.json()) as { ok?: boolean; error?: string; redirect?: string }
      if (!res.ok || !data.ok) {
        setError(data.error ?? 'Invalid 6-digit code.')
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
      <div className="w-full max-w-[440px]">
        <div className="mb-7 flex flex-col items-center text-center">
          <BrandMark size="lg" />
          <span
            className="mt-3 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[10.5px] font-semibold uppercase tracking-[0.1em] text-white"
            style={{ backgroundColor: primaryColor }}
          >
            <ShieldCheck className="size-3" aria-hidden="true" />
            {agencyName}
          </span>
        </div>

        <div className="dg-card p-7 shadow-[0_18px_50px_rgba(36,21,20,0.06)]">
          {step === 'setup' ? (
            <form onSubmit={handleSetup} className="grid gap-4">
              <div>
                <p className="text-[10.5px] font-semibold uppercase tracking-[0.1em] text-muted">
                  First-time initialization
                </p>
                <h1 className="mt-1 font-display text-[28px] leading-tight text-ink">
                  Create Agency Owner
                </h1>
                <p className="mt-1.5 text-[13.5px] leading-relaxed text-muted">
                  Set up your isolated super-admin credentials. This screen locks permanently once
                  your first agency admin is created.
                </p>
              </div>

              <label className="grid gap-1.5">
                <span className="text-[12.5px] font-semibold text-ink">Full name</span>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Pratik Sharma"
                  className="dg-input"
                />
              </label>

              <label className="grid gap-1.5">
                <span className="text-[12.5px] font-semibold text-ink">Agency email</span>
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="owner@dinegrowth.in"
                  className="dg-input"
                />
              </label>

              <label className="grid gap-1.5">
                <span className="text-[12.5px] font-semibold text-ink">Password (min 10 chars)</span>
                <input
                  type="password"
                  required
                  minLength={10}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••"
                  className="dg-input"
                />
              </label>

              {setupKeyRequired ? (
                <label className="grid gap-1.5">
                  <span className="text-[12.5px] font-semibold text-ink">Agency setup key</span>
                  <input
                    type="password"
                    required
                    value={setupKey}
                    onChange={(e) => setSetupKey(e.target.value)}
                    placeholder="Enter AGENCY_SETUP_KEY"
                    className="dg-input"
                  />
                </label>
              ) : null}

              {error ? (
                <p className="rounded-lg border border-red/25 bg-red/[0.06] px-3 py-2 text-[12.5px] font-medium text-red">
                  {error}
                </p>
              ) : null}

              <button
                type="submit"
                disabled={busy}
                className="dg-btn dg-btn-primary mt-1 w-full justify-center"
                style={{ backgroundColor: primaryColor }}
              >
                <KeyRound className="size-4" aria-hidden="true" />
                {busy ? 'Creating agency owner…' : 'Initialize Agency Portal'}
              </button>
            </form>
          ) : step === 'password' ? (
            <form onSubmit={handlePassword} className="grid gap-4">
              <div>
                <p className="text-[10.5px] font-semibold uppercase tracking-[0.1em] text-muted">
                  Step 1 of 2 · Password
                </p>
                <h1 className="mt-1 font-display text-[28px] leading-tight text-ink">
                  Agency Sign In
                </h1>
                <p className="mt-1.5 text-[13.5px] leading-relaxed text-muted">
                  Separate from restaurant client accounts. We&apos;ll email a 6-digit OTP after
                  verifying your password.
                </p>
              </div>

              <label className="grid gap-1.5">
                <span className="text-[12.5px] font-semibold text-ink">Agency email</span>
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@dinegrowth.in"
                  className="dg-input"
                />
              </label>

              <label className="grid gap-1.5">
                <span className="text-[12.5px] font-semibold text-ink">Password</span>
                <input
                  type="password"
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••"
                  className="dg-input"
                />
              </label>

              {error ? (
                <p className="rounded-lg border border-red/25 bg-red/[0.06] px-3 py-2 text-[12.5px] font-medium text-red">
                  {error}
                </p>
              ) : null}

              <button
                type="submit"
                disabled={busy}
                className="dg-btn dg-btn-primary mt-1 w-full justify-center"
                style={{ backgroundColor: primaryColor }}
              >
                <Lock className="size-4" aria-hidden="true" />
                {busy ? 'Checking password…' : 'Continue to OTP'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerifyOtp} className="grid gap-4">
              <div>
                <p className="text-[10.5px] font-semibold uppercase tracking-[0.1em] text-muted">
                  Step 2 of 2 · Email OTP
                </p>
                <h1 className="mt-1 font-display text-[28px] leading-tight text-ink">
                  Enter 6-digit code
                </h1>
                <p className="mt-1.5 text-[13.5px] leading-relaxed text-muted">
                  We sent a verification code to <strong className="text-ink">{email}</strong>.
                </p>
              </div>

              {devCode ? (
                <div className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-[12.5px] text-amber-900">
                  Local dev preview code: <strong className="font-mono tracking-widest">{devCode}</strong>
                </div>
              ) : null}

              <label className="grid gap-1.5">
                <span className="text-[12.5px] font-semibold text-ink">One-time code</span>
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  required
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="000000"
                  className="dg-input text-center font-mono text-[22px] tracking-[0.35em]"
                />
              </label>

              {error ? (
                <p className="rounded-lg border border-red/25 bg-red/[0.06] px-3 py-2 text-[12.5px] font-medium text-red">
                  {error}
                </p>
              ) : null}

              <button
                type="submit"
                disabled={busy || code.length !== 6}
                className="dg-btn dg-btn-primary mt-1 w-full justify-center"
                style={{ backgroundColor: primaryColor }}
              >
                {busy ? 'Verifying…' : 'Verify & Open Command Center'}
              </button>

              <button
                type="button"
                onClick={() => {
                  setStep('password')
                  setError(null)
                }}
                className="inline-flex items-center justify-center gap-1.5 text-[12.5px] font-semibold text-muted transition-colors hover:text-ink"
              >
                <ArrowLeft className="size-3.5" aria-hidden="true" />
                Back to password
              </button>
            </form>
          )}
        </div>

        <p className="mt-5 text-center text-[12px] text-muted">
          Restricted workspace · Support:{' '}
          <a href={`mailto:${supportEmail}`} className="underline underline-offset-4 hover:text-ink">
            {supportEmail}
          </a>
        </p>
      </div>
    </div>
  )
}
