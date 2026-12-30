'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowRight, Lock } from 'lucide-react'

export function AccessPinGate({
  mode,
}: {
  mode: 'login' | 'signup'
}) {
  const router = useRouter()
  const [pin, setPin] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const clean = pin.replace(/\D/g, '')
    if (clean.length < 4) {
      setError('Enter the 6-digit access PIN.')
      return
    }
    setBusy(true)
    setError('')
    try {
      const res = await fetch('/api/auth/access-pin', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ pin: clean }),
      })
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string }
      if (!res.ok || !json.ok) {
        setError(json.error ?? 'Incorrect access PIN.')
        setPin('')
        return
      }
      router.refresh()
    } catch {
      setError('Could not verify PIN right now. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="grid gap-5">
      <div className="flex size-11 items-center justify-center rounded-2xl border border-line bg-white text-red shadow-xs">
        <Lock className="size-5" aria-hidden="true" />
      </div>
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-red">
          Private early access
        </p>
        <h1 className="mt-2 font-display text-[32px] leading-[1.08] text-ink">
          {mode === 'signup' ? 'New signups are invite-only' : 'Enter access PIN'}
        </h1>
        <p className="mt-2 text-[14px] leading-relaxed text-muted">
          {mode === 'signup'
            ? 'Public signups are currently paused. Enter your 6-digit DineGrowth access PIN to continue creating your account.'
            : 'Enter your 6-digit DineGrowth access PIN to unlock sign-in.'}
        </p>
      </div>

      <form onSubmit={handleSubmit} className="grid gap-3.5">
        <label className="grid gap-1.5">
          <span className="text-[12.5px] font-semibold text-ink">Access PIN</span>
          <input
            type="password"
            inputMode="numeric"
            autoComplete="one-time-code"
            autoFocus
            maxLength={8}
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 8))}
            placeholder="••••••"
            className="dg-input py-3 text-center font-mono text-[22px] tracking-[0.45em]"
            required
          />
        </label>

        {error ? (
          <p role="alert" className="rounded-lg border border-pink-line bg-pink px-3 py-2 text-[12.5px] font-medium text-red">
            {error}
          </p>
        ) : null}

        <button
          type="submit"
          disabled={busy || pin.length < 4}
          className="dg-btn dg-btn-primary mt-1 w-full py-3"
        >
          {busy ? 'Checking PIN…' : mode === 'signup' ? 'Unlock sign up' : 'Unlock sign in'}
          <ArrowRight className="size-4" aria-hidden="true" />
        </button>
      </form>

      <p className="text-center text-[12.5px] text-muted">
        Need access for your restaurant?{' '}
        <a
          href="mailto:hello@dinegrowth.in?subject=DineGrowth%20OS%20Access%20Request"
          className="font-semibold text-red underline underline-offset-4"
        >
          Request an invite
        </a>
      </p>
    </div>
  )
}
