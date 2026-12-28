'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import { BrandMark } from '@/components/ui/brand'

export function AgencyLoginForm({
  agencyName,
  primaryColor,
  supportEmail,
}: {
  agencyName: string
  primaryColor: string
  supportEmail: string
}) {
  const router = useRouter()
  const [step, setStep] = useState<'password' | 'otp'>('password')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [devCode, setDevCode] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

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
      <div className="w-full max-w-[380px]">
        <div className="mb-6 flex flex-col items-center text-center">
          <BrandMark size="md" />
          <p className="mt-2 text-[12.5px] font-medium text-muted">{agencyName}</p>
        </div>

        <div className="rounded-xl border border-line bg-white p-6">
          {step === 'password' ? (
            <form onSubmit={handlePassword} className="grid gap-3.5">
              <div>
                <h1 className="text-[19px] font-semibold tracking-tight text-ink">Sign in</h1>
                <p className="mt-0.5 text-[13px] text-muted">
                  Enter your credentials to receive a 6-digit OTP.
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
                className="mt-1 inline-flex h-10 w-full items-center justify-center rounded-lg text-[13.5px] font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-50"
                style={{ backgroundColor: primaryColor }}
              >
                {busy ? 'Checking…' : 'Continue'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerifyOtp} className="grid gap-3.5">
              <div>
                <h1 className="text-[19px] font-semibold tracking-tight text-ink">Enter OTP</h1>
                <p className="mt-0.5 text-[13px] text-muted">
                  Sent to <span className="font-medium text-ink">{email}</span>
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

        <p className="mt-4 text-center text-[11.5px] text-muted">
          <a href={`mailto:${supportEmail}`} className="hover:text-ink hover:underline">
            {supportEmail}
          </a>
        </p>
      </div>
    </div>
  )
}
