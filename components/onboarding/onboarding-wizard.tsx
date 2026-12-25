'use client'

import { useMemo, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { SelectMenu } from '@/components/ui/select-menu'
import { RESTAURANT_FORMATS } from '@/lib/validation'
import { slugify } from '@/lib/slug'
import { createRestaurant } from '@/app/onboarding/actions'

const STEPS = ['Restaurant', 'Contact & hours', 'Google & menu']

export function OnboardingWizard({ ownerEmail }: { ownerEmail: string }) {
  const router = useRouter()
  const [step, setStep] = useState(0)
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState('')
  const [errorField, setErrorField] = useState('')

  const [name, setName] = useState('')
  const [slug, setSlug] = useState('')
  const [slugTouched, setSlugTouched] = useState(false)
  const [city, setCity] = useState('')
  const [locality, setLocality] = useState('')
  const [cuisine, setCuisine] = useState('')
  const [format, setFormat] = useState<string>(RESTAURANT_FORMATS[0])
  const [phone, setPhone] = useState('')
  const [whatsappNumber, setWhatsappNumber] = useState('')
  const [operatingHours, setOperatingHours] = useState('12:00–15:00, 19:00–23:00')
  const [description, setDescription] = useState('')
  const [googleMapsUrl, setGoogleMapsUrl] = useState('')
  const [googleReviewUrl, setGoogleReviewUrl] = useState('')
  const [seedSampleMenu, setSeedSampleMenu] = useState(true)

  const effectiveSlug = slugTouched ? slug : slugify(name)
  const previewUrl = useMemo(
    () => `app.dinegrowth.in/r/${effectiveSlug || 'your-restaurant'}`,
    [effectiveSlug],
  )

  function validate(currentStep: number): string | null {
    if (currentStep === 0) {
      if (name.trim().length < 2) return 'Enter the restaurant name.'
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(effectiveSlug) || effectiveSlug.length < 3) {
        return 'Public web address needs at least 3 characters — lowercase letters, numbers and hyphens only.'
      }
      if (city.trim().length < 2) return 'Which city are you in?'
      if (cuisine.trim().length < 2) return 'Tell guests what you cook — e.g. North Indian · Mughlai.'
    }
    if (currentStep === 1) {
      const digits = phone.replace(/\D/g, '')
      if (!/^[6-9]\d{9}$/.test(digits.length === 12 && digits.startsWith('91') ? digits.slice(2) : digits)) {
        return 'Enter a valid 10-digit Indian mobile number.'
      }
      if (whatsappNumber.trim()) {
        const w = whatsappNumber.replace(/\D/g, '')
        if (!/^[6-9]\d{9}$/.test(w.length === 12 && w.startsWith('91') ? w.slice(2) : w)) {
          return 'Enter a valid 10-digit WhatsApp number, or leave it blank to use the same number.'
        }
      }
    }
    if (currentStep === 2) {
      for (const url of [googleMapsUrl, googleReviewUrl]) {
        if (url.trim() && !/^https?:\/\/\S+$/i.test(url.trim())) {
          return 'Google links should start with https://'
        }
      }
    }
    return null
  }

  function next() {
    const problem = validate(step)
    if (problem) {
      setError(problem)
      return
    }
    setError('')
    setStep((s) => Math.min(STEPS.length - 1, s + 1))
  }

  function submit() {
    for (let i = 0; i < STEPS.length; i++) {
      const problem = validate(i)
      if (problem) {
        setStep(i)
        setError(problem)
        return
      }
    }
    setError('')
    setErrorField('')
    startTransition(async () => {
      const result = await createRestaurant({
        name,
        slug: effectiveSlug,
        city,
        locality,
        cuisine,
        format,
        phone,
        whatsappNumber: whatsappNumber || undefined,
        operatingHours,
        description,
        googleMapsUrl,
        googleReviewUrl,
        seedSampleMenu,
      })
      if (!result.ok) {
        setError(result.error)
        setErrorField(result.field ?? '')
        if (result.field === 'slug') setStep(0)
        return
      }
      router.replace('/dashboard')
      router.refresh()
    })
  }

  const formatOptions = RESTAURANT_FORMATS.map((f) => ({ value: f, label: f }))

  return (
    <div className="dg-card overflow-hidden">
      <div className="border-b border-line bg-peach px-6 py-5 sm:px-8">
        <ol className="flex flex-wrap items-center gap-x-3 gap-y-2 text-[13px] font-semibold" aria-label="Setup progress">
          {STEPS.map((label, index) => (
            <li key={label} className="flex items-center gap-3">
              <span
                aria-current={index === step ? 'step' : undefined}
                className={
                  index === step
                    ? 'text-red'
                    : index < step
                      ? 'text-ink'
                      : 'text-muted'
                }
              >
                {index + 1} · {label}
              </span>
              {index < STEPS.length - 1 ? <span aria-hidden="true" className="h-px w-5 bg-peach-line" /> : null}
            </li>
          ))}
        </ol>
      </div>

      <div className="px-6 py-7 sm:px-8">
        {step === 0 ? (
          <div className="grid gap-5">
            <div>
              <h2 className="text-[24px]">What is your restaurant called?</h2>
              <p className="mt-1.5 text-[14px] text-muted">This becomes the name on your menu page, emails and Google schema.</p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block sm:col-span-2">
                <span className="mb-1.5 block text-[13px] font-semibold">Restaurant name</span>
                <input
                  className="dg-input"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Saffron Courtyard"
                  autoFocus
                  aria-invalid={errorField === 'name' || undefined}
                />
              </label>
              <div className="sm:col-span-2">
                <span className="mb-1.5 block text-[13px] font-semibold">Public web address</span>
                <div className="flex items-stretch overflow-hidden rounded-xl border border-line bg-white focus-within:border-rose focus-within:ring-[3px] focus-within:ring-red/10">
                  <span className="hidden items-center border-r border-line bg-paper px-3 text-[13px] text-muted sm:flex">
                    app.dinegrowth.in/r/
                  </span>
                  <input
                    className="min-w-0 flex-1 px-3.5 py-2.5 text-[15px] outline-none"
                    value={effectiveSlug}
                    onChange={(e) => {
                      setSlugTouched(true)
                      setSlug(slugify(e.target.value))
                    }}
                    placeholder="saffron-courtyard"
                    aria-label="Public web address"
                    aria-invalid={errorField === 'slug' || undefined}
                  />
                </div>
                <p className="mt-2 text-[12px] text-muted">
                  Your page will live at <span className="font-semibold text-ink">{previewUrl}</span> — slugs are permanent, choose carefully.
                </p>
              </div>
              <label className="block">
                <span className="mb-1.5 block text-[13px] font-semibold">City</span>
                <input className="dg-input" value={city} onChange={(e) => setCity(e.target.value)} placeholder="Bengaluru" />
              </label>
              <label className="block">
                <span className="mb-1.5 block text-[13px] font-semibold">Locality</span>
                <input className="dg-input" value={locality} onChange={(e) => setLocality(e.target.value)} placeholder="Indiranagar" />
              </label>
              <label className="block">
                <span className="mb-1.5 block text-[13px] font-semibold">Cuisine</span>
                <input className="dg-input" value={cuisine} onChange={(e) => setCuisine(e.target.value)} placeholder="North Indian · Mughlai" />
              </label>
              <SelectMenu
                label="Format"
                options={formatOptions}
                defaultValue={format}
                onChange={setFormat}
                placeholder="Choose format"
              />
            </div>
          </div>
        ) : null}

        {step === 1 ? (
          <div className="grid gap-5">
            <div>
              <h2 className="text-[24px]">How should guests reach you?</h2>
              <p className="mt-1.5 text-[14px] text-muted">
                Numbers are normalised to +91 and used for booking confirmations and the host desk.
              </p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1.5 block text-[13px] font-semibold">Restaurant phone</span>
                <div className="flex items-center overflow-hidden rounded-xl border border-line bg-white focus-within:border-rose focus-within:ring-[3px] focus-within:ring-red/10">
                  <span className="border-r border-line bg-paper px-3 py-2.5 text-[14px] text-muted">+91</span>
                  <input
                    className="min-w-0 flex-1 px-3.5 py-2.5 text-[15px] outline-none"
                    inputMode="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="98450 12345"
                    aria-label="Restaurant phone number"
                  />
                </div>
              </label>
              <label className="block">
                <span className="mb-1.5 block text-[13px] font-semibold">WhatsApp number</span>
                <div className="flex items-center overflow-hidden rounded-xl border border-line bg-white focus-within:border-rose focus-within:ring-[3px] focus-within:ring-red/10">
                  <span className="border-r border-line bg-paper px-3 py-2.5 text-[14px] text-muted">+91</span>
                  <input
                    className="min-w-0 flex-1 px-3.5 py-2.5 text-[15px] outline-none"
                    inputMode="tel"
                    value={whatsappNumber}
                    onChange={(e) => setWhatsappNumber(e.target.value)}
                    placeholder="Same as phone"
                    aria-label="WhatsApp number"
                  />
                </div>
              </label>
              <label className="block sm:col-span-2">
                <span className="mb-1.5 block text-[13px] font-semibold">Operating hours</span>
                <input
                  className="dg-input"
                  value={operatingHours}
                  onChange={(e) => setOperatingHours(e.target.value)}
                  placeholder="12:00–15:00, 19:00–23:00"
                />
              </label>
              <label className="block sm:col-span-2">
                <span className="mb-1.5 block text-[13px] font-semibold">One-line description</span>
                <textarea
                  className="dg-input min-h-24 resize-y"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  maxLength={400}
                  placeholder="A courtyard restaurant serving slow-cooked Mughlai classics and coastal specials."
                />
              </label>
            </div>
          </div>
        ) : null}

        {step === 2 ? (
          <div className="grid gap-5">
            <div>
              <h2 className="text-[24px]">Bring your Google reviews with you</h2>
              <p className="mt-1.5 text-[14px] text-muted">
                Paste your links now or add them later in Settings. Guests rating 4–5 stars get sent to
                Google; unhappy guests reach you privately instead.
              </p>
            </div>
            <div className="grid gap-4">
              <label className="block">
                <span className="mb-1.5 block text-[13px] font-semibold">Google Maps link</span>
                <input
                  className="dg-input"
                  type="url"
                  inputMode="url"
                  value={googleMapsUrl}
                  onChange={(e) => setGoogleMapsUrl(e.target.value)}
                  placeholder="https://maps.google.com/?q=Your+Restaurant"
                />
              </label>
              <label className="block">
                <span className="mb-1.5 block text-[13px] font-semibold">Google review link</span>
                <input
                  className="dg-input"
                  type="url"
                  inputMode="url"
                  value={googleReviewUrl}
                  onChange={(e) => setGoogleReviewUrl(e.target.value)}
                  placeholder="https://g.page/r/…/review"
                />
                <span className="mt-1.5 block text-[12px] text-muted">
                  Find it in Google Business Profile → Ask for reviews.
                </span>
              </label>
              <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-line bg-paper p-4">
                <input
                  type="checkbox"
                  checked={seedSampleMenu}
                  onChange={(e) => setSeedSampleMenu(e.target.checked)}
                  className="mt-0.5 size-4 accent-[#880e16]"
                />
                <span>
                  <span className="block text-[14px] font-semibold">Start with a sample menu</span>
                  <span className="mt-0.5 block text-[13px] text-muted">
                    Adds 3 categories and 6 dishes you can edit or delete in the Menu builder.
                  </span>
                </span>
              </label>
            </div>
            <p className="rounded-xl border border-green-line bg-green px-3.5 py-3 text-[13px] text-ink">
              We will email booking alerts to <strong className="font-semibold">{ownerEmail}</strong>. Change it anytime in Settings.
            </p>
          </div>
        ) : null}

        {error ? (
          <p role="alert" className="mt-5 rounded-xl border border-pink-line bg-pink px-3.5 py-2.5 text-[13px] font-medium text-ink">
            {error}
          </p>
        ) : null}

        <div className="mt-7 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-5">
          <button
            type="button"
            onClick={() => {
              setError('')
              setStep((s) => Math.max(0, s - 1))
            }}
            disabled={step === 0 || pending}
            className="dg-btn dg-btn-outline"
          >
            Back
          </button>
          {step < STEPS.length - 1 ? (
            <button type="button" onClick={next} className="dg-btn dg-btn-primary">
              Continue
            </button>
          ) : (
            <button type="button" onClick={submit} disabled={pending} className="dg-btn dg-btn-primary">
              {pending ? 'Building your page…' : 'Create my restaurant'}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
