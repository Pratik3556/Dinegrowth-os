'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Loader2 } from 'lucide-react'

type Step = 'email' | 'code'

export function LoginForm({
  initialEmail = '',
  initialError = '',
}: {
  initialEmail?: string
  initialError?: string
}) {
  const router = useRouter()
  const [step, setStep] = useState<Step>('email')
  const [email, setEmail] = useState(initialEmail)
  const [code, setCode] = useState('')
  const [pending, setPending] = useState(false)
  const [redirecting, setRedirecting] = useState(false)
  const [error, setError] = useState(initialError)
  const [devCode, setDevCode] = useState('')
  const [notice, setNotice] = useState('')

  async function requestCode(event?: React.FormEvent) {
    event?.preventDefault()
    setError('')
    setNotice('')
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      setError('Enter a valid email address.')
      return
    }
    setPending(true)
    try {
      const response = await fetch('/api/auth/otp/request', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: email.trim().toLowerCase() }),
      })
      const data = (await response.json()) as {
        error?: string
        devCode?: string
        expiresMinutes?: number
      }
      if (!response.ok) {
        setError(data.error ?? 'Could not send the code. Please try again.')
        return
      }
      setDevCode(data.devCode ?? '')
      setStep('code')
      setCode('')
      setNotice(`We sent a 6-digit verification code to ${email.trim().toLowerCase()}. It expires in ${data.expiresMinutes ?? 10} minutes.`)
    } catch {
      setError('Network error. Check your connection and try again.')
    } finally {
      setPending(false)
    }
  }

  async function verifyCode(event: React.FormEvent) {
    event.preventDefault()
    setError('')
    if (!/^\d{6}$/.test(code)) {
      setError('Enter the 6-digit code from your email.')
      return
    }
    setPending(true)
    try {
      const response = await fetch('/api/auth/otp/verify', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: email.trim().toLowerCase(), code }),
      })
      const data = (await response.json()) as { error?: string; next?: string }
      if (!response.ok) {
        setError(data.error ?? 'Could not verify that code.')
        setPending(false)
        return
      }
      setRedirecting(true)
      router.replace(data.next ?? '/auth/continue')
      router.refresh()
    } catch {
      setError('Network error. Check your connection and try again.')
      setPending(false)
    }
  }

  return (
    <div className="dg-card p-7 sm:p-8">
      <div className="mb-6 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.09em]">
        <span className={step === 'email' ? 'text-red' : 'text-muted'}>01 · Email</span>
        <span aria-hidden="true" className="h-px w-6 bg-line" />
        <span className={step === 'code' ? 'text-red' : 'text-muted'}>02 · Verify</span>
      </div>

      {step === 'email' ? (
        <form onSubmit={requestCode} noValidate>
          <h1 className="font-display text-[32px] leading-[1.08] text-ink">Log in to DineGrowth</h1>
          <p className="mt-2 text-[14px] leading-relaxed text-muted">
            Enter your work email to receive a one-time 6-digit login code.
          </p>

          <label htmlFor="login-email" className="mt-6 block text-[13px] font-semibold">
            Work email
          </label>
          <input
            id="login-email"
            name="email"
            type="email"
            inputMode="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="name@yourrestaurant.in"
            className="dg-input mt-1.5"
            aria-invalid={error ? true : undefined}
          />

          {error ? (
            <p role="alert" className="mt-3 rounded-xl border border-pink-line bg-pink px-3.5 py-2.5 text-[13px] font-medium text-ink">
              {error}
            </p>
          ) : null}

          <button type="submit" disabled={pending} className="dg-btn dg-btn-primary mt-5 w-full">
            {pending ? (
              <>
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                Sending code…
              </>
            ) : (
              'Send login code'
            )}
          </button>

          <p className="mt-5 text-center text-[13px] text-muted">
            Setting up a new restaurant?{' '}
            <Link href="/signup" className="font-semibold text-red underline-offset-4 hover:underline">
              Create an account
            </Link>
          </p>
        </form>
      ) : (
        <form onSubmit={verifyCode} noValidate>
          <h1 className="font-display text-[32px] leading-[1.08] text-ink">Check your inbox</h1>
          <p className="mt-2 text-[14px] leading-relaxed text-muted" role="status">
            {notice}
          </p>

          {devCode ? (
            <div className="mt-4 rounded-xl border border-line bg-paper p-3.5">
              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
                Local dev code
              </p>
              <div className="mt-1.5 flex items-center justify-between gap-2">
                <strong className="font-mono text-[20px] tracking-[0.18em]">{devCode}</strong>
                <button
                  type="button"
                  className="dg-btn dg-btn-outline dg-btn-sm"
                  onClick={() => setCode(devCode)}
                >
                  Apply
                </button>
              </div>
            </div>
          ) : null}

          <label htmlFor="login-code" className="mt-5 block text-[13px] font-semibold">
            6-digit code
          </label>
          <input
            id="login-code"
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            required
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
            placeholder="••••••"
            className="dg-input mt-1.5 text-center font-mono text-[24px] tracking-[0.4em]"
            aria-invalid={error ? true : undefined}
          />

          {error ? (
            <p role="alert" className="mt-3 rounded-xl border border-pink-line bg-pink px-3.5 py-2.5 text-[13px] font-medium text-ink">
              {error}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={pending || redirecting || code.length !== 6}
            className="dg-btn dg-btn-primary mt-5 w-full"
          >
            {redirecting ? (
              <>
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                Signing you in…
              </>
            ) : pending ? (
              <>
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                Verifying…
              </>
            ) : (
              'Verify & log in'
            )}
          </button>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-[13px]">
            <button
              type="button"
              onClick={() => {
                setStep('email')
                setError('')
                setCode('')
              }}
              className="font-semibold text-muted underline underline-offset-4 hover:text-ink"
            >
              Change email
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={() => requestCode()}
              className="font-semibold text-red underline underline-offset-4 disabled:opacity-50"
            >
              Resend code
            </button>
          </div>
        </form>
      )}
    </div>
  )
}
