'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'

type Step = 'details' | 'code'

export function SignupForm() {
  const router = useRouter()
  const [step, setStep] = useState<Step>('details')
  const [fullName, setFullName] = useState('')
  const [restaurantName, setRestaurantName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [city, setCity] = useState('')
  const [code, setCode] = useState('')
  const [devCode, setDevCode] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  async function submitDetails(event: React.FormEvent) {
    event.preventDefault()
    setError('')
    const trimmedEmail = email.trim().toLowerCase()
    if (fullName.trim().length < 2) {
      setError('Please enter your full name.')
      return
    }
    if (restaurantName.trim().length < 2) {
      setError('Please enter your restaurant name.')
      return
    }
    if (!/^\S+@\S+\.\S+$/.test(trimmedEmail)) {
      setError('Enter a valid work email address.')
      return
    }
    const digits = phone.replace(/\D/g, '')
    if (digits.length < 10) {
      setError('Enter a valid 10-digit mobile number.')
      return
    }
    if (city.trim().length < 2) {
      setError('Please enter your city.')
      return
    }

    setPending(true)
    try {
      const response = await fetch('/api/auth/otp/request', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: trimmedEmail }),
      })
      const data = (await response.json()) as {
        error?: string
        devCode?: string
        expiresMinutes?: number
      }
      if (!response.ok) {
        setError(data.error ?? 'Could not send verification code.')
        return
      }
      try {
        sessionStorage.setItem(
          'dg_signup_draft',
          JSON.stringify({
            name: restaurantName.trim(),
            city: city.trim(),
            phone: digits.slice(-10),
          }),
        )
      } catch {
        /* ignore storage restrictions */
      }
      setDevCode(data.devCode ?? '')
      setStep('code')
      setCode('')
      setNotice(`We sent a 6-digit verification code to ${trimmedEmail}.`)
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
      const digits = phone.replace(/\D/g, '').slice(-10)
      const response = await fetch('/api/auth/otp/verify', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          code,
          profile: {
            name: fullName.trim(),
            phone: `+91${digits}`,
          },
        }),
      })
      const data = (await response.json()) as { error?: string; next?: string }
      if (!response.ok) {
        setError(data.error ?? 'Could not verify that code.')
        return
      }
      router.replace('/onboarding')
      router.refresh()
    } catch {
      setError('Network error. Check your connection and try again.')
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="dg-card p-7 sm:p-8">
      <div className="mb-6 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.09em]">
        <span className={step === 'details' ? 'text-red' : 'text-muted'}>01 · Details</span>
        <span aria-hidden="true" className="h-px w-6 bg-line" />
        <span className={step === 'code' ? 'text-red' : 'text-muted'}>02 · Verify</span>
        <span aria-hidden="true" className="h-px w-6 bg-line" />
        <span className="text-muted">03 · Brand</span>
      </div>

      {step === 'details' ? (
        <form onSubmit={submitDetails} noValidate className="grid gap-4">
          <div>
            <h1 className="font-display text-[30px] leading-[1.08] text-ink">Create your account</h1>
            <p className="mt-1.5 text-[13.5px] text-muted">
              Tell us the basics first. Next, you&apos;ll upload your logo &amp; cover and choose your theme.
            </p>
          </div>

          <div className="grid gap-3.5 sm:grid-cols-2">
            <label className="block sm:col-span-2">
              <span className="mb-1 block text-[12.5px] font-semibold">Full name</span>
              <input
                className="dg-input"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Your name"
                autoComplete="name"
                required
              />
            </label>

            <label className="block sm:col-span-2">
              <span className="mb-1 block text-[12.5px] font-semibold">Restaurant / café name</span>
              <input
                className="dg-input"
                value={restaurantName}
                onChange={(e) => setRestaurantName(e.target.value)}
                placeholder="e.g. The Spice Room"
                required
              />
            </label>

            <label className="block sm:col-span-2">
              <span className="mb-1 block text-[12.5px] font-semibold">Work email</span>
              <input
                className="dg-input"
                type="email"
                inputMode="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="owner@yourrestaurant.in"
                required
              />
            </label>

            <label className="block">
              <span className="mb-1 block text-[12.5px] font-semibold">Mobile (+91)</span>
              <input
                className="dg-input"
                type="tel"
                inputMode="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="98450 12345"
                required
              />
            </label>

            <label className="block">
              <span className="mb-1 block text-[12.5px] font-semibold">City</span>
              <input
                className="dg-input"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="Bengaluru"
                required
              />
            </label>
          </div>

          {error ? (
            <p role="alert" className="rounded-xl border border-pink-line bg-pink px-3.5 py-2.5 text-[13px] font-medium text-ink">
              {error}
            </p>
          ) : null}

          <button type="submit" disabled={pending} className="dg-btn dg-btn-primary mt-1 w-full">
            {pending ? 'Sending verification code…' : 'Continue & verify email'}
          </button>

          <p className="text-center text-[13px] text-muted">
            Already registered?{' '}
            <Link href="/login" className="font-semibold text-red underline-offset-4 hover:underline">
              Log in
            </Link>
          </p>
        </form>
      ) : (
        <form onSubmit={verifyCode} noValidate>
          <h1 className="font-display text-[30px] leading-[1.08] text-ink">Verify your email</h1>
          <p className="mt-2 text-[14px] text-muted" role="status">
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

          <label htmlFor="signup-code" className="mt-5 block text-[13px] font-semibold">
            6-digit code
          </label>
          <input
            id="signup-code"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
            placeholder="••••••"
            className="dg-input mt-1.5 text-center font-mono text-[24px] tracking-[0.4em]"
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
            {pending ? 'Creating workspace…' : 'Verify & complete profile'}
          </button>

          <button
            type="button"
            onClick={() => {
              setStep('details')
              setError('')
            }}
            className="mt-4 w-full text-center text-[13px] font-semibold text-muted underline underline-offset-4 hover:text-ink"
          >
            ← Back to details
          </button>
        </form>
      )}
    </div>
  )
}
