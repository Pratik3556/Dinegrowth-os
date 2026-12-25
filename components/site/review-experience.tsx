'use client'

import { useState } from 'react'
import Link from 'next/link'
import { BrandMark } from '@/components/ui/brand'

type Phase = 'rate' | 'comment' | 'thanks' | 'google'

export function ReviewExperience({
  slug,
  restaurantName,
  googleConfigured,
  bookingCode,
}: {
  slug: string
  restaurantName: string
  googleConfigured: boolean
  bookingCode?: string
}) {
  const [rating, setRating] = useState(0)
  const [hover, setHover] = useState(0)
  const [phase, setPhase] = useState<Phase>('rate')
  const [comment, setComment] = useState('')
  const [guestName, setGuestName] = useState('')
  const [phone, setPhone] = useState('')
  const [googleUrl, setGoogleUrl] = useState('')
  const [escalated, setEscalated] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')

  async function postFeedback(payload: Record<string, unknown>) {
    const response = await fetch(`/api/public/${slug}/feedback`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
    })
    const data = (await response.json()) as { error?: string; googleUrl?: string | null; escalated?: boolean }
    if (!response.ok) throw new Error(data.error ?? 'Something went wrong.')
    return data
  }

  async function pickRating(value: number) {
    setRating(value)
    setError('')
    if (value <= 3) {
      setPhase('comment')
      return
    }
    setPending(true)
    try {
      const data = await postFeedback({
        rating: value,
        bookingCode: bookingCode || undefined,
        channel: 'public',
      })
      if (data.googleUrl) {
        setGoogleUrl(data.googleUrl)
        setPhase('google')
      } else {
        setPhase('thanks')
      }
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setPending(false)
    }
  }

  async function submitPrivate(event: React.FormEvent) {
    event.preventDefault()
    setError('')
    setPending(true)
    try {
      const data = await postFeedback({
        rating,
        comment: comment.trim(),
        guestName: guestName.trim() || undefined,
        phone: phone.trim() || undefined,
        bookingCode: bookingCode || undefined,
      })
      setEscalated(Boolean(data.escalated))
      setPhase('thanks')
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setPending(false)
    }
  }

  return (
    <main className="flex min-h-screen flex-col items-center bg-paper px-5 py-8 sm:py-12">
      <div className="w-full max-w-md">
        <div className="mb-6 flex items-center justify-between">
          <span className="flex items-center gap-2.5">
            <span className="flex size-9 items-center justify-center rounded-[10px] bg-red text-[15px] font-bold text-white">
              {restaurantName.slice(0, 1)}
            </span>
            <span className="text-[15px] font-bold tracking-[-0.02em]">{restaurantName}</span>
          </span>
          <Link href={`/r/${slug}`} className="text-[13px] font-semibold text-muted underline underline-offset-4 hover:text-ink">
            View menu
          </Link>
        </div>

        <div className="dg-card p-6 sm:p-8">
          {phase === 'rate' ? (
            <>
              <p className="eyebrow mb-3">One quick question</p>
              <h1 className="text-balance text-[30px] leading-[1.06]">
                How was your visit to {restaurantName}?
              </h1>
              <p className="mt-3 text-[14px] leading-relaxed text-muted">
                Honest answers only — it takes one tap. Your rating decides what we show next.
              </p>

              <div className="mt-7 flex items-center justify-center gap-2" role="group" aria-label="Rate your visit from 1 to 5 stars">
                {[1, 2, 3, 4, 5].map((star) => {
                  const highlighted = star <= (hover || rating)
                  return (
                    <button
                      key={star}
                      type="button"
                      disabled={pending}
                      onMouseEnter={() => setHover(star)}
                      onMouseLeave={() => setHover(0)}
                      onFocus={() => setHover(star)}
                      onBlur={() => setHover(0)}
                      onClick={() => void pickRating(star)}
                      aria-label={`${star} ${star === 1 ? 'star' : 'stars'}`}
                      className="rounded-full p-1.5 transition-transform hover:scale-110 disabled:opacity-60"
                    >
                      <svg
                        viewBox="0 0 24 24"
                        className={highlighted ? 'size-10 fill-red text-red sm:size-11' : 'size-10 fill-none text-line sm:size-11'}
                        aria-hidden="true"
                      >
                        <path
                          d="M12 2.6l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.5 6.1 20.6l1.2-6.5L2.5 9.5l6.6-.9L12 2.6z"
                          stroke="currentColor"
                          strokeWidth="1.4"
                          strokeLinejoin="round"
                        />
                      </svg>
                    </button>
                  )
                })}
              </div>
              <p className="mt-3 text-center text-[12px] text-muted" aria-live="polite">
                {hover ? `${hover} of 5` : pending ? 'Saving…' : 'Tap a star to rate'}
              </p>
              {error ? (
                <p role="alert" className="mt-4 rounded-xl border border-pink-line bg-pink px-3.5 py-2.5 text-[13px] font-medium">
                  {error}
                </p>
              ) : null}
              <p className="mt-6 border-t border-line pt-4 text-center text-[12px] leading-relaxed text-muted">
                Your feedback goes straight to the owners. Nothing is posted publicly without your say.
              </p>
            </>
          ) : null}

          {phase === 'comment' ? (
            <form onSubmit={submitPrivate} noValidate>
              <p className="eyebrow mb-3">Private feedback · {rating} / 5</p>
              <h1 className="text-balance text-[26px] leading-[1.08]">
                Sorry we missed the mark. What went wrong?
              </h1>
              <p className="mt-2 text-[14px] leading-relaxed text-muted">
                This stays between you and {restaurantName}. The manager gets it immediately and can make
                it right.
              </p>
              <div className="mt-5 grid gap-3.5">
                <label className="block">
                  <span className="mb-1.5 block text-[13px] font-semibold">What happened?</span>
                  <textarea
                    className="dg-input min-h-28 resize-y"
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    maxLength={800}
                    required
                    placeholder="Tell us about the food, wait time, service or anything else…"
                  />
                </label>
                <div className="grid gap-3.5 sm:grid-cols-2">
                  <label className="block">
                    <span className="mb-1.5 block text-[13px] font-semibold">
                      Name <span className="font-normal text-muted">(optional)</span>
                    </span>
                    <input className="dg-input" value={guestName} onChange={(e) => setGuestName(e.target.value)} autoComplete="name" />
                  </label>
                  <label className="block">
                    <span className="mb-1.5 block text-[13px] font-semibold">
                      Mobile <span className="font-normal text-muted">(optional)</span>
                    </span>
                    <input
                      className="dg-input"
                      inputMode="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="So we can call you back"
                    />
                  </label>
                </div>
              </div>
              {error ? (
                <p role="alert" className="mt-4 rounded-xl border border-pink-line bg-pink px-3.5 py-2.5 text-[13px] font-medium">
                  {error}
                </p>
              ) : null}
              <button type="submit" disabled={pending} className="dg-btn dg-btn-primary mt-5 w-full">
                {pending ? 'Sending to the owner…' : 'Send private feedback'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setRating(0)
                  setPhase('rate')
                  setError('')
                }}
                className="mt-3 w-full text-center text-[13px] font-semibold text-muted underline underline-offset-4 hover:text-ink"
              >
                Change my rating
              </button>
            </form>
          ) : null}

          {phase === 'google' ? (
            <div className="text-center">
              <p className="eyebrow mb-3 justify-center">Thank you · {rating} / 5</p>
              <h1 className="text-balance text-[28px] leading-[1.08]">
                Glad you enjoyed it. Would you tell Google too?
              </h1>
              <p className="mt-3 text-[14px] leading-relaxed text-muted">
                Reviews help neighbours find {restaurantName}. It takes about 20 seconds and makes a real
                difference to a small kitchen.
              </p>
              <a
                href={googleUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="dg-btn dg-btn-primary mt-6 w-full"
              >
                Share on Google Maps
              </a>
              <Link href={`/r/${slug}`} className="dg-btn dg-btn-outline mt-3 w-full">
                Back to the menu
              </Link>
              <p className="mt-4 text-[12px] text-muted">
                {googleConfigured
                  ? 'You can edit or remove your Google review anytime.'
                  : 'Google review link is not configured for this outlet yet.'}
              </p>
            </div>
          ) : null}

          {phase === 'thanks' ? (
            <div className="text-center" role="status">
              <div className="mx-auto flex size-14 items-center justify-center rounded-full bg-green">
                <svg viewBox="0 0 24 24" className="size-7 text-[#0b7a34]" aria-hidden="true">
                  <path d="M5 12.5l4.2 4L19 7" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </div>
              <h1 className="mt-4 text-[26px] leading-tight">Thank you for telling us</h1>
              <p className="mt-2 text-[14px] leading-relaxed text-muted">
                {rating <= 3
                  ? escalated
                    ? `${restaurantName} has received your feedback and the manager will follow up. We're sorry the evening wasn't perfect.`
                    : `${restaurantName} has received your feedback. We're sorry the evening wasn't perfect.`
                  : `We're glad you enjoyed your visit to ${restaurantName}.`}
              </p>
              <Link href={`/r/${slug}`} className="dg-btn dg-btn-primary mt-6 w-full">
                Back to the menu
              </Link>
            </div>
          ) : null}
        </div>

        <div className="mt-6 flex justify-center">
          <BrandMark className="scale-90 opacity-70" />
        </div>
      </div>
    </main>
  )
}
