'use client'

import { useState } from 'react'
import { DatePicker } from '@/components/ui/date-picker'
import { SelectMenu } from '@/components/ui/select-menu'
import { WhatsAppIcon } from '@/components/ui/whatsapp-icon'

const KINDS = ['Private dining', 'Catering', 'Large party', 'Corporate event', 'Other']

export function EnquirySection({
  slug,
  restaurantName,
  whatsappHref,
  linkCode,
}: {
  slug: string
  restaurantName: string
  whatsappHref: string
  linkCode?: string
}) {
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [kind, setKind] = useState('Private dining')
  const [preferredDate, setPreferredDate] = useState('')
  const [partySize, setPartySize] = useState('')
  const [message, setMessage] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [sent, setSent] = useState(false)

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    setError('')
    if (name.trim().length < 2) return setError('Please tell us your name.')
    const digits = phone.replace(/\D/g, '')
    if (!/^[6-9]\d{9}$/.test(digits.length === 12 && digits.startsWith('91') ? digits.slice(2) : digits)) {
      return setError('Enter a valid 10-digit Indian mobile number.')
    }
    if (message.trim().length < 5) return setError('Tell us a little about the event (5+ characters).')

    setPending(true)
    try {
      const response = await fetch(`/api/public/${slug}/enquiries`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          name,
          phone,
          email: email.trim() || undefined,
          kind,
          preferredDate: preferredDate || undefined,
          partySize: partySize ? Number(partySize) : undefined,
          message,
          linkCode: linkCode || undefined,
        }),
      })
      const result = (await response.json()) as { error?: string }
      if (!response.ok) {
        setError(result.error ?? 'Could not send that enquiry. Please WhatsApp us instead.')
        return
      }
      setSent(true)
    } catch {
      setError('Network error. Please try again or WhatsApp us.')
    } finally {
      setPending(false)
    }
  }

  return (
    <section id="private-dining" className="scroll-mt-20 border-t border-line bg-peach">
      <div className="grid w-full gap-8 px-5 py-12 sm:px-8 lg:grid-cols-[0.85fr_1.15fr] lg:gap-12 lg:px-12 xl:px-16">
        <div>
          <p className="eyebrow mb-4">Private dining &amp; catering</p>
          <h2 className="text-balance text-[32px] leading-[1.05] sm:text-[38px]">
            Birthdays, office dinners, 100-guest catering — tell us the plan.
          </h2>
          <p className="mt-4 text-pretty text-[15px] leading-relaxed text-muted">
            Send an enquiry and the team at {restaurantName} will reply on WhatsApp or call you back,
            usually within the day. No forms lost in a generic inbox.
          </p>
          <a
            href={whatsappHref}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-5 inline-flex items-center gap-1.5 text-[14px] font-bold text-red underline underline-offset-4"
          >
            <WhatsAppIcon className="size-4" />
            Prefer WhatsApp? Message us directly →
          </a>
        </div>

        <div className="dg-card p-5 sm:p-7">
          {sent ? (
            <div className="py-6 text-center" role="status">
              <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-green">
                <svg viewBox="0 0 24 24" className="size-6 text-[#0b7a34]" aria-hidden="true">
                  <path d="M5 12.5l4.2 4L19 7" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </div>
              <h3 className="mt-4 text-[24px]">Enquiry received</h3>
              <p className="mx-auto mt-2 max-w-sm text-[14px] text-muted">
                Thank you, {name.split(' ')[0]}. {restaurantName} has your details and will reach out on{' '}
                {phone} shortly.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSent(false)
                  setMessage('')
                }}
                className="dg-btn dg-btn-outline mt-5"
              >
                Send another enquiry
              </button>
            </div>
          ) : (
            <form onSubmit={submit} noValidate>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1.5 block text-[13px] font-semibold">Your name</span>
                  <input className="dg-input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" placeholder="e.g. Ritu Malhotra" />
                </label>
                <label className="block">
                  <span className="mb-1.5 block text-[13px] font-semibold">Mobile number</span>
                  <div className="flex items-center overflow-hidden rounded-xl border border-line bg-white focus-within:border-rose focus-within:ring-[3px] focus-within:ring-red/10">
                    <span className="border-r border-line bg-paper px-3 py-2.5 text-[14px] text-muted">+91</span>
                    <input
                      className="min-w-0 flex-1 px-3 py-2.5 text-[15px] outline-none"
                      inputMode="tel"
                      autoComplete="tel-national"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="98450 12345"
                    />
                  </div>
                </label>
                <label className="block">
                  <span className="mb-1.5 block text-[13px] font-semibold">
                    Email <span className="font-normal text-muted">(optional)</span>
                  </span>
                  <input className="dg-input" type="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@email.com" />
                </label>
                <SelectMenu
                  label="What is it for?"
                  options={KINDS.map((value) => ({ value, label: value }))}
                  defaultValue={kind}
                  onChange={setKind}
                />
                <div>
                  <span className="mb-1.5 block text-[13px] font-semibold">
                    Preferred date <span className="font-normal text-muted">(optional)</span>
                  </span>
                  <DatePicker
                    value={preferredDate}
                    onChange={setPreferredDate}
                    placeholder="Pick a date"
                  />
                </div>
                <label className="block">
                  <span className="mb-1.5 block text-[13px] font-semibold">
                    Approx. guests <span className="font-normal text-muted">(optional)</span>
                  </span>
                  <input
                    className="dg-input"
                    type="number"
                    min={1}
                    max={2000}
                    inputMode="numeric"
                    value={partySize}
                    onChange={(e) => setPartySize(e.target.value)}
                    placeholder="24"
                  />
                </label>
                <label className="block sm:col-span-2">
                  <span className="mb-1.5 block text-[13px] font-semibold">Tell us about the event</span>
                  <textarea
                    className="dg-input min-h-28 resize-y"
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    maxLength={1000}
                    placeholder="Date, menu preference (veg / Jain / non-veg), budget per head, décor or AV needs…"
                  />
                </label>
              </div>

              {error ? (
                <p role="alert" className="mt-4 rounded-xl border border-pink-line bg-pink px-3.5 py-2.5 text-[13px] font-medium">
                  {error}
                </p>
              ) : null}

              <button type="submit" disabled={pending} className="dg-btn dg-btn-primary mt-5 w-full sm:w-auto">
                {pending ? 'Sending enquiry…' : 'Send enquiry'}
              </button>
            </form>
          )}
        </div>
      </div>
    </section>
  )
}
