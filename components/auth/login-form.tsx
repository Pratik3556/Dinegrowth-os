'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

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
  const [error, setError] = useState(initialError)
  const [devCode, setDevCode] = useState('')
  const [devLink, setDevLink] = useState('')
  const [notice, setNotice] = useState('')

  async function requestCode(event?: React.FormEvent) {
    event?.preventDefault()
    setError('')
    setNotice('')
    if (!/^\S+@\S+\.\S+$/.test(email)) {
      setError('Enter a valid email address.')
      return
    }
    setPending(true)
    try {
      const response = await fetch('/api/auth/otp/request', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email }),
      })
      const data = (await response.json()) as {
        error?: string
        devCode?: string
        devLink?: string
        expiresMinutes?: number
      }
      if (!response.ok) {
        setError(data.error ?? 'Could not send the code. Please try again.')
        return
      }
      setDevCode(data.devCode ?? '')
      setDevLink(data.devLink ?? '')
      setStep('code')
      setCode('')
      setNotice(`We sent a 6-digit code to ${email}. It expires in ${data.expiresMinutes ?? 10} minutes.`)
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
        body: JSON.stringify({ email, code }),
      })
      const data = (await response.json()) as { error?: string; next?: string }
      if (!response.ok) {
        setError(data.error ?? 'Could not verify that code.')
        return
      }
      router.replace(data.next ?? '/auth/continue')
      router.refresh()
    } catch {
      setError('Network error. Check your connection and try again.')
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="dg-card p-6 sm:p-8">
      <div className="mb-6 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.09em]">
        <span className={step === 'email' ? 'text-red' : 'text-muted'}>01 · Email</span>
        <span aria-hidden="true" className="h-px w-6 bg-line" />
        <span className={step === 'code' ? 'text-red' : 'text-muted'}>02 · Code</span>
      </div>

      {step === 'email' ? (
        <form onSubmit={requestCode} noValidate>
          <h1 className="font-display text-[32px] leading-[1.08] text-ink">Sign in to DineGrowth</h1>
          <p className="mt-2 text-[14px] leading-relaxed text-muted">
            No passwords. We&apos;ll send a 6-digit code and one-tap sign-in link to your email.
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
            placeholder="you@restaurant.in"
            className="dg-input mt-1.5"
            aria-invalid={error ? true : undefined}
          />

          {error ? (
            <p role="alert" className="mt-3 rounded-xl border border-pink-line bg-pink px-3.5 py-2.5 text-[13px] font-medium text-ink">
              {error}
            </p>
          ) : null}

          <button type="submit" disabled={pending} className="dg-btn dg-btn-primary mt-5 w-full">
            {pending ? 'Sending code…' : 'Send sign-in code'}
          </button>
          <div className="mt-5 flex flex-col gap-2.5 rounded-xl border border-line bg-paper p-3.5 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-[12px] leading-snug text-muted">
              Demo: <strong className="font-semibold text-ink">owner@saffroncourtyard.in</strong>
            </p>
            <button
              type="button"
              onClick={() => {
                setEmail('owner@saffroncourtyard.in')
                setError('')
              }}
              className="dg-btn dg-btn-outline dg-btn-sm shrink-0 bg-white"
            >
              Fill demo
            </button>
          </div>
        </form>
      ) : (
        <form onSubmit={verifyCode} noValidate>
          <h1 className="font-display text-[32px] leading-[1.08] text-ink">Check your inbox</h1>
          <p className="mt-2 text-[14px] leading-relaxed text-muted" role="status">
            {notice}
          </p>

          {devCode ? (
            <div className="mt-4 rounded-xl border border-line bg-paper p-4">
              <p className="eyebrow">Sandbox code</p>
              <p className="mt-2 text-[12.5px] text-muted">
                Brevo isn&apos;t connected in local preview. Use this code:
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-3">
                <strong className="font-mono text-[24px] tracking-[0.18em]">{devCode}</strong>
                <button
                  type="button"
                  className="dg-btn dg-btn-outline dg-btn-sm"
                  onClick={() => setCode(devCode)}
                >
                  Use this code
                </button>
                {devLink ? (
                  <a href={devLink} className="text-[13px] font-semibold text-red underline underline-offset-4">
                    Or sign in with the magic link
                  </a>
                ) : null}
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
            disabled={pending || code.length !== 6}
            className="dg-btn dg-btn-primary mt-5 w-full"
          >
            {pending ? 'Verifying…' : 'Verify and sign in'}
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
              Use a different email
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
