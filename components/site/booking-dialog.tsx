'use client'

import { useEffect, useRef, useState } from 'react'
import useSWR from 'swr'
import { DatePicker } from '@/components/ui/date-picker'
import { WhatsAppIcon } from '@/components/ui/whatsapp-icon'
import { formatTimeLabel } from '@/lib/format'

export type BookingDateOption = { value: string; weekday: string; day: string; month: string }

type Slot = {
  time: string
  label: string
  windowName: string
  available: boolean
  remainingCovers: number
}

type SlotsResponse = {
  slots: Slot[]
  accepting: boolean
  error?: string
}

const OCCASIONS = ['No occasion', 'Birthday', 'Anniversary', 'Family get-together', 'Business meal', 'Date night']

async function fetcher(url: string): Promise<SlotsResponse> {
  const response = await fetch(url)
  const data = (await response.json()) as SlotsResponse
  if (!response.ok) throw new Error(data.error ?? 'Could not load slots.')
  return data
}

export function BookingDialog({
  open,
  onClose,
  slug,
  restaurantName,
  phone,
  dateOptions,
  minDate,
  maxDate,
  minPartySize,
  maxPartySize,
  accepting,
  linkCode,
}: {
  open: boolean
  onClose: () => void
  slug: string
  restaurantName: string
  phone: string
  dateOptions: BookingDateOption[]
  minDate: string
  maxDate: string
  minPartySize: number
  maxPartySize: number
  accepting: boolean
  linkCode?: string
}) {
  const [step, setStep] = useState(1)
  const [partySize, setPartySize] = useState(Math.min(Math.max(2, minPartySize), maxPartySize))
  const [occasion, setOccasion] = useState('No occasion')
  const [date, setDate] = useState(dateOptions[0]?.value ?? minDate)
  const [time, setTime] = useState('')
  const [guestName, setGuestName] = useState('')
  const [phoneInput, setPhoneInput] = useState('')
  const [email, setEmail] = useState('')
  const [notes, setNotes] = useState('')
  const [optIn, setOptIn] = useState(false)
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [confirmed, setConfirmed] = useState<{
    code: string
    date: string
    time: string
    partySize: number
  } | null>(null)

  const dialogRef = useRef<HTMLDivElement>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const onCloseRef = useRef(onClose)

  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  const { data, error: slotsError, isLoading } = useSWR<SlotsResponse>(
    open && !confirmed && date ? `/api/public/${slug}/slots?date=${date}&partySize=${partySize}` : null,
    fetcher,
    { revalidateOnFocus: false, dedupingInterval: 10_000 },
  )

  const slots = data?.slots ?? []
  const activeTime = slots.some((s) => s.time === time && s.available) ? time : ''
  const windows = Array.from(new Set(slots.map((s) => s.windowName)))

  useEffect(() => {
    if (!open) return
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    headingRef.current?.focus()
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onCloseRef.current()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = previous
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  useEffect(() => {
    if (open) {
      setError('')
      headingRef.current?.focus()
    }
  }, [step, open])

  function reset() {
    setStep(1)
    setTime('')
    setOccasion('No occasion')
    setConfirmed(null)
    setError('')
  }

  function close() {
    onClose()
    // Let the exit run before wiping state for the next open.
    window.setTimeout(reset, 200)
  }

  if (!open) return null

  const selectedDateLabel = (() => {
    const option = dateOptions.find((d) => d.value === date)
    if (option) return `${option.weekday}, ${option.day} ${option.month}`
    return date
  })()

  async function submit() {
    setError('')
    if (guestName.trim().length < 2) {
      setError('Please tell us your name.')
      return
    }
    const digits = phoneInput.replace(/\D/g, '')
    if (!/^[6-9]\d{9}$/.test(digits.length === 12 && digits.startsWith('91') ? digits.slice(2) : digits)) {
      setError('Enter a valid 10-digit Indian mobile number.')
      return
    }
    if (!activeTime) {
      setError('Please pick an available slot.')
      setStep(2)
      return
    }
    setSubmitting(true)
    try {
      const response = await fetch(`/api/public/${slug}/bookings`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          guestName,
          phone: phoneInput,
          email: email.trim() || undefined,
          partySize,
          date,
          time: activeTime,
          occasion: occasion === 'No occasion' ? undefined : occasion,
          notes: notes.trim() || undefined,
          marketingOptIn: optIn,
          source: 'website',
          linkCode: linkCode || undefined,
        }),
      })
      const result = (await response.json()) as {
        error?: string
        booking?: { code: string; date: string; time: string; partySize: number }
      }
      if (!response.ok || !result.booking) {
        setError(result.error ?? 'That slot may have just filled. Please pick another time.')
        return
      }
      setConfirmed({
        code: result.booking.code,
        date: result.booking.date,
        time: result.booking.time,
        partySize: result.booking.partySize,
      })
    } catch {
      setError('Network error. Please try again or call the restaurant.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-[120] flex items-end justify-center bg-black/45 backdrop-blur-md sm:items-center sm:p-4">
      <button
        type="button"
        aria-label="Close booking dialog"
        className="absolute inset-0 cursor-default"
        onClick={close}
        tabIndex={-1}
      />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="booking-dialog-title"
        className="dg-sheet-up relative z-10 flex max-h-[80dvh] w-full flex-col overflow-hidden rounded-t-[28px] border border-line bg-white shadow-[0_-16px_48px_rgba(0,0,0,0.28)] sm:max-h-[88dvh] sm:max-w-lg sm:rounded-2xl sm:shadow-[0_24px_64px_rgba(30,16,15,0.22)]"
      >
        {/* Mobile bottom-sheet grab handle */}
        <div className="flex shrink-0 justify-center pt-2.5 sm:hidden" aria-hidden="true">
          <span className="h-1 w-10 rounded-full bg-neutral-300 dark:bg-neutral-600" />
        </div>

        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-line px-5 pb-3.5 pt-3 sm:py-4">
          <div>
            <p className="text-[10.5px] font-semibold uppercase tracking-[0.1em] text-muted">Book a table</p>
            <p className="font-display text-[22px] leading-tight text-ink">{restaurantName}</p>
          </div>
          <button
            type="button"
            onClick={close}
            aria-label="Close booking dialog"
            className="text-muted transition-colors hover:text-ink"
          >
            <svg viewBox="0 0 16 16" className="size-4.5" aria-hidden="true">
              <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
          </button>
        </div>

        <div className="no-scrollbar flex-1 overflow-y-auto px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-5">
          {confirmed ? (
            <div className="py-4 text-center">
              <div className="mx-auto flex size-14 items-center justify-center rounded-full bg-green">
                <svg viewBox="0 0 24 24" className="size-7 text-[#0b7a34]" aria-hidden="true">
                  <path d="M5 12.5l4.2 4L19 7" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </div>
              <h2 id="booking-dialog-title" tabIndex={-1} ref={headingRef} className="mt-4 text-[26px] outline-none">
                Table confirmed
              </h2>
              <p className="mt-2 text-[14px] text-muted">
                Show this reference at the door. We&apos;ve sent the details to your phone
                {email.trim() ? ' and email' : ''}.
              </p>
              <div className="mx-auto mt-5 max-w-xs rounded-2xl border border-line bg-white p-4 text-left">
                <div className="flex items-center justify-between border-b border-dashed border-line pb-3">
                  <span className="text-[12px] font-semibold uppercase tracking-[0.06em] text-muted">Reference</span>
                  <span className="text-[16px] font-bold tracking-[0.04em]">{confirmed.code}</span>
                </div>
                <dl className="mt-3 grid grid-cols-2 gap-3 text-[13px]">
                  <div>
                    <dt className="text-muted">Date</dt>
                    <dd className="font-semibold">{selectedDateLabel}</dd>
                  </div>
                  <div>
                    <dt className="text-muted">Time</dt>
                    <dd className="font-semibold">{formatTimeLabel(confirmed.time)}</dd>
                  </div>
                  <div>
                    <dt className="text-muted">Guests</dt>
                    <dd className="font-semibold">{confirmed.partySize}</dd>
                  </div>
                  <div>
                    <dt className="text-muted">Occasion</dt>
                    <dd className="font-semibold">{occasion === 'No occasion' ? '—' : occasion}</dd>
                  </div>
                </dl>
              </div>
              <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-center">
                <a href={`tel:${phone}`} className="dg-btn dg-btn-outline">
                  Call the restaurant
                </a>
                <button type="button" onClick={close} className="dg-btn dg-btn-primary">
                  Done
                </button>
              </div>
            </div>
          ) : !accepting ? (
            <div className="py-6 text-center">
              <h2 id="booking-dialog-title" tabIndex={-1} ref={headingRef} className="text-[24px] outline-none">
                Online bookings are paused
              </h2>
              <p className="mt-2 text-[14px] text-muted">
                Please call us to reserve a table tonight — we&apos;ll sort you out.
              </p>
              <a href={`tel:${phone}`} className="dg-btn dg-btn-primary mt-5">
                Call {phone}
              </a>
            </div>
          ) : (
            <>
              <ol className="mb-5 flex items-center gap-2 text-[12px] font-semibold" aria-label="Booking progress">
                {(['Guests', 'Date & time', 'Your details'] as const).map((label, index) => {
                  const number = index + 1
                  return (
                    <li key={label} className="flex flex-1 items-center gap-2">
                      <span className={number === step ? 'text-red' : number < step ? 'text-ink' : 'text-muted'}>
                        {number}. {label}
                      </span>
                      {number < 3 ? <span aria-hidden="true" className="h-px flex-1 bg-line" /> : null}
                    </li>
                  )
                })}
              </ol>

              {step === 1 ? (
                <div>
                  <h2 id="booking-dialog-title" tabIndex={-1} ref={headingRef} className="text-[24px] outline-none">
                    How many guests?
                  </h2>
                  <div className="mt-4 flex items-center justify-between rounded-2xl border border-line bg-white p-3">
                    <button
                      type="button"
                      aria-label="Fewer guests"
                      onClick={() => setPartySize((n) => Math.max(minPartySize, n - 1))}
                      disabled={partySize <= minPartySize}
                      className="flex size-11 items-center justify-center rounded-full border border-line text-[22px] font-semibold disabled:opacity-40"
                    >
                      −
                    </button>
                    <div className="text-center" aria-live="polite">
                      <span className="text-[34px] font-bold leading-none tracking-[-0.04em]">{partySize}</span>
                      <span className="ml-2 text-[14px] text-muted">{partySize === 1 ? 'guest' : 'guests'}</span>
                    </div>
                    <button
                      type="button"
                      aria-label="More guests"
                      onClick={() => setPartySize((n) => Math.min(maxPartySize, n + 1))}
                      disabled={partySize >= maxPartySize}
                      className="flex size-11 items-center justify-center rounded-full border border-line text-[22px] font-semibold disabled:opacity-40"
                    >
                      +
                    </button>
                  </div>
                  <p className="mt-2 text-[12px] text-muted">
                    Up to {maxPartySize} guests online. Larger groups?{' '}
                    <a
                      href={`https://wa.me/${phone.replace(/\D/g, '')}`}
                      className="inline-flex items-center gap-1.5 font-semibold text-red underline underline-offset-4"
                    >
                      <WhatsAppIcon className="size-4" />
                      Message us on WhatsApp
                    </a>
                    .
                  </p>

                  <p className="mt-5 mb-2 text-[13px] font-semibold">Any occasion?</p>
                  <div className="flex flex-wrap gap-2">
                    {OCCASIONS.map((item) => (
                      <button
                        key={item}
                        type="button"
                        aria-pressed={occasion === item}
                        onClick={() => setOccasion(item)}
                        className={
                          occasion === item
                            ? 'rounded-full border border-red bg-red px-3.5 py-1.5 text-[13px] font-semibold text-white'
                            : 'rounded-full border border-line bg-white px-3.5 py-1.5 text-[13px] font-semibold text-ink hover:border-rose'
                        }
                      >
                        {item}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    className="dg-btn dg-btn-primary mt-6 w-full"
                  >
                    Choose a date & time
                  </button>
                </div>
              ) : null}

              {step === 2 ? (
                <div>
                  <h2 id="booking-dialog-title" tabIndex={-1} ref={headingRef} className="text-[24px] outline-none">
                    Pick a date and time
                  </h2>
                  <div className="-mx-1 mt-4 flex gap-2 overflow-x-auto px-1 pb-2">
                    {dateOptions.map((option) => (
                      <button
                        key={option.value}
                        type="button"
                        aria-pressed={date === option.value}
                        onClick={() => setDate(option.value)}
                        className={
                          date === option.value
                            ? 'flex min-w-[64px] shrink-0 flex-col items-center rounded-2xl border border-red bg-red px-3 py-2 text-white'
                            : 'flex min-w-[64px] shrink-0 flex-col items-center rounded-2xl border border-line bg-white px-3 py-2 text-ink hover:border-rose'
                        }
                      >
                        <span className="text-[11px] font-semibold uppercase tracking-[0.04em] opacity-80">
                          {option.weekday}
                        </span>
                        <span className="text-[18px] font-bold leading-tight">{option.day}</span>
                        <span className="text-[11px] font-semibold uppercase tracking-[0.04em] opacity-80">
                          {option.month}
                        </span>
                      </button>
                    ))}
                  </div>
                  <div className="mt-2 flex items-center gap-2 text-[13px] text-muted">
                    <span className="font-semibold text-ink">Another date</span>
                    <DatePicker
                      value={date}
                      min={minDate}
                      max={maxDate}
                      clearable={false}
                      compact
                      onChange={(next) => {
                        if (next) setDate(next)
                      }}
                      className="w-[175px]"
                    />
                  </div>

                  {slotsError ? (
                    <p role="alert" className="mt-4 rounded-xl border border-pink-line bg-pink px-3.5 py-2.5 text-[13px] font-medium">
                      Could not load slots. Please try again.
                    </p>
                  ) : isLoading ? (
                    <div className="mt-5 grid grid-cols-3 gap-2" aria-hidden="true">
                      {Array.from({ length: 6 }).map((_, index) => (
                        <div key={index} className="h-11 animate-pulse rounded-xl bg-line/60" />
                      ))}
                    </div>
                  ) : slots.length === 0 ? (
                    <p className="mt-5 rounded-xl border border-peach-line bg-peach px-4 py-3 text-[13px]">
                      We&apos;re not taking online bookings for this date. Pick another day or call us on{' '}
                      <a href={`tel:${phone}`} className="font-semibold underline underline-offset-4">{phone}</a>.
                    </p>
                  ) : (
                    <div className="mt-4 grid gap-4">
                      {windows.map((windowName) => (
                        <fieldset key={windowName}>
                          <legend className="mb-2 text-[12px] font-bold uppercase tracking-[0.055em] text-muted">
                            {windowName}
                          </legend>
                          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                            {slots
                              .filter((slot) => slot.windowName === windowName)
                              .map((slot) => {
                                const selected = activeTime === slot.time
                                return (
                                  <button
                                    key={slot.time}
                                    type="button"
                                    disabled={!slot.available}
                                    aria-pressed={selected}
                                    onClick={() => setTime(slot.time)}
                                    className={
                                      selected
                                        ? 'rounded-xl border border-red bg-red px-2 py-2 text-[13px] font-semibold text-white'
                                        : slot.available
                                          ? 'rounded-xl border border-line bg-white px-2 py-2 text-[13px] font-semibold text-ink hover:border-rose'
                                          : 'cursor-not-allowed rounded-xl border border-line bg-paper px-2 py-2 text-[13px] font-medium text-muted/60 line-through'
                                    }
                                  >
                                    {slot.label}
                                  </button>
                                )
                              })}
                          </div>
                        </fieldset>
                      ))}
                    </div>
                  )}

                  <div className="mt-6 flex gap-2">
                    <button type="button" onClick={() => setStep(1)} className="dg-btn dg-btn-outline flex-1">
                      Back
                    </button>
                    <button
                      type="button"
                      disabled={!activeTime}
                      onClick={() => setStep(3)}
                      className="dg-btn dg-btn-primary flex-[1.4]"
                    >
                      {activeTime ? `Continue · ${formatTimeLabel(activeTime)}` : 'Pick a time'}
                    </button>
                  </div>
                </div>
              ) : null}

              {step === 3 ? (
                <form
                  noValidate
                  onSubmit={(event) => {
                    event.preventDefault()
                    void submit()
                  }}
                >
                  <h2 id="booking-dialog-title" tabIndex={-1} ref={headingRef} className="text-[24px] outline-none">
                    Almost done
                  </h2>
                  <p className="mt-1 text-[13px] text-muted">
                    {partySize} {partySize === 1 ? 'guest' : 'guests'} · {selectedDateLabel} ·{' '}
                    {activeTime ? formatTimeLabel(activeTime) : '—'}
                  </p>

                  <div className="mt-4 grid gap-3.5">
                    <label className="block">
                      <span className="mb-1.5 block text-[13px] font-semibold">Your name</span>
                      <input
                        className="dg-input"
                        value={guestName}
                        onChange={(e) => setGuestName(e.target.value)}
                        autoComplete="name"
                        placeholder="e.g. Ananya Rao"
                        required
                      />
                    </label>
                    <div className="grid gap-3.5 sm:grid-cols-2">
                      <label className="block">
                        <span className="mb-1.5 block text-[13px] font-semibold">Mobile number</span>
                        <div className="flex items-center overflow-hidden rounded-xl border border-line bg-white focus-within:border-rose focus-within:ring-[3px] focus-within:ring-red/10">
                          <span className="border-r border-line bg-paper px-3 py-2.5 text-[14px] text-muted">+91</span>
                          <input
                            className="min-w-0 flex-1 px-3 py-2.5 text-[15px] outline-none"
                            inputMode="tel"
                            autoComplete="tel-national"
                            value={phoneInput}
                            onChange={(e) => setPhoneInput(e.target.value)}
                            placeholder="98450 12345"
                            required
                          />
                        </div>
                      </label>
                      <label className="block">
                        <span className="mb-1.5 block text-[13px] font-semibold">
                          Email <span className="font-normal text-muted">(optional)</span>
                        </span>
                        <input
                          className="dg-input"
                          type="email"
                          inputMode="email"
                          autoComplete="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="you@email.com"
                        />
                      </label>
                    </div>
                    <label className="block">
                      <span className="mb-1.5 block text-[13px] font-semibold">
                        Anything we should know? <span className="font-normal text-muted">(optional)</span>
                      </span>
                      <textarea
                        className="dg-input min-h-20 resize-y"
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        maxLength={500}
                        placeholder="Jain meal, high chair, wheelchair access, birthday cake…"
                      />
                    </label>
                    <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-line bg-white p-3.5">
                      <input
                        type="checkbox"
                        checked={optIn}
                        onChange={(e) => setOptIn(e.target.checked)}
                        className="mt-0.5 size-4 accent-[#880e16]"
                      />
                      <span className="text-[13px] leading-snug text-muted">
                        Send me booking updates and occasional offers from {restaurantName} on WhatsApp and
                        email. I can opt out anytime. (Optional)
                      </span>
                    </label>
                  </div>

                  {error ? (
                    <p role="alert" className="mt-4 rounded-xl border border-pink-line bg-pink px-3.5 py-2.5 text-[13px] font-medium">
                      {error}
                    </p>
                  ) : null}

                  <div className="mt-5 flex gap-2">
                    <button type="button" onClick={() => setStep(2)} className="dg-btn dg-btn-outline flex-1">
                      Back
                    </button>
                    <button type="submit" disabled={submitting} className="dg-btn dg-btn-primary flex-[1.4]">
                      {submitting ? 'Reserving…' : 'Confirm booking'}
                    </button>
                  </div>
                  <p className="mt-3 text-center text-[12px] text-muted">
                    No card needed. You&apos;ll get a confirmation reference instantly.
                  </p>
                </form>
              ) : null}
            </>
          )}
        </div>
      </div>
    </div>
  )
}
