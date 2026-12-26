'use client'

import { useEffect, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Check } from 'lucide-react'
import { SelectMenu } from '@/components/ui/select-menu'
import { ImageUploader } from '@/components/ui/image-uploader'
import { createRestaurant } from '@/app/onboarding/actions'
import { THEME_PRESETS, type OrderFlowMode, type ThemeId } from '@/lib/branding'
import { slugify } from '@/lib/slug'
import { RESTAURANT_FORMATS } from '@/lib/validation'
import { cn } from '@/lib/utils'

const STEPS = ['Identity', 'Brand & Theme', 'Portals & Launch'] as const

const ORDER_FLOWS: Array<{ value: OrderFlowMode; title: string; detail: string }> = [
  {
    value: 'waiter_verified',
    title: 'Waiter verifies first (recommended)',
    detail: 'Guest QR order → Waiter reviews at table → Approves → Kitchen prepares → Served.',
  },
  {
    value: 'direct_to_kitchen',
    title: 'Direct to kitchen',
    detail: 'Guest QR order goes straight to the Kitchen Display (KDS); waiter gets pickup alert.',
  },
  {
    value: 'waiter_only',
    title: 'Waiter-only ordering',
    detail: 'Guests browse the menu only; waiters take and punch orders from the Waiter Portal.',
  },
]

export function OnboardingWizard({ ownerEmail }: { ownerEmail: string }) {
  const router = useRouter()
  const [step, setStep] = useState(0)
  const [error, setError] = useState('')
  const [pending, startTransition] = useTransition()

  // Step 1: Identity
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

  // Step 2: Mandatory Logo, Cover & Theme
  const [logoUrl, setLogoUrl] = useState('')
  const [coverImageUrl, setCoverImageUrl] = useState('')
  const [themeId, setThemeId] = useState<ThemeId>('heritage_crimson')

  // Step 3: Portals & Flow
  const [enableTableBookings, setEnableTableBookings] = useState(true)
  const [enableDineInOrdering, setEnableDineInOrdering] = useState(true)
  const [enableWaiterPortal, setEnableWaiterPortal] = useState(true)
  const [enableKitchenPortal, setEnableKitchenPortal] = useState(true)
  const [orderFlow, setOrderFlow] = useState<OrderFlowMode>('waiter_verified')
  const [googleReviewUrl, setGoogleReviewUrl] = useState('')
  const [seedSampleMenu, setSeedSampleMenu] = useState(false)

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem('dg_signup_draft')
      if (!raw) return
      const draft = JSON.parse(raw) as { name?: string; city?: string; phone?: string }
      if (draft.name) setName(draft.name)
      if (draft.city) setCity(draft.city)
      if (draft.phone) setPhone(draft.phone)
    } catch {
      /* ignore */
    }
  }, [])

  const effectiveSlug = slugTouched ? slug : slugify(name)
  const formatOptions = RESTAURANT_FORMATS.map((f) => ({ value: f, label: f }))

  function nextStep() {
    setError('')
    if (step === 0) {
      if (name.trim().length < 2) return setError('Enter your restaurant name.')
      if (effectiveSlug.length < 3) return setError('Enter a valid web address (at least 3 characters).')
      if (city.trim().length < 2) return setError('Enter your city.')
      if (cuisine.trim().length < 2) return setError('Enter your cuisine style.')
      if (phone.replace(/\D/g, '').length < 10) return setError('Enter a valid 10-digit mobile number.')
      if (operatingHours.trim().length < 2) return setError('Enter your operating hours.')
    }
    if (step === 1) {
      if (!logoUrl) return setError('Please upload your restaurant logo to continue.')
      if (!coverImageUrl) return setError('Please upload your restaurant cover photo to continue.')
    }
    setStep((s) => Math.min(2, s + 1))
  }

  function submit() {
    setError('')
    if (!logoUrl || !coverImageUrl) {
      setStep(1)
      setError('Both your logo and cover photo are required before launching.')
      return
    }
    startTransition(async () => {
      const result = await createRestaurant({
        name: name.trim(),
        slug: effectiveSlug,
        city: city.trim(),
        locality: locality.trim(),
        cuisine: cuisine.trim(),
        format,
        phone: phone.trim(),
        whatsappNumber: whatsappNumber.trim() || undefined,
        operatingHours: operatingHours.trim(),
        description: description.trim() || undefined,
        logoUrl,
        coverImageUrl,
        themeId,
        googleReviewUrl: googleReviewUrl.trim() || undefined,
        enableTableBookings,
        enableDineInOrdering,
        enableWaiterPortal,
        enableKitchenPortal,
        orderFlow,
        seedSampleMenu,
      })
      if (!result.ok) {
        setError(result.error)
        return
      }
      try {
        sessionStorage.removeItem('dg_signup_draft')
      } catch {
        /* ignore */
      }
      router.replace('/dashboard')
      router.refresh()
    })
  }

  return (
    <div className="dg-card overflow-hidden">
      {/* Progress strip */}
      <div className="flex flex-wrap items-center gap-3 border-b border-line bg-paper/60 px-6 py-4 sm:px-8">
        {STEPS.map((label, idx) => (
          <div key={label} className="flex items-center gap-3">
            <span
              className={cn(
                'inline-flex items-center gap-2 text-[12px] font-semibold',
                idx === step ? 'text-red' : idx < step ? 'text-ink' : 'text-muted',
              )}
            >
              <span
                className={cn(
                  'inline-flex size-5 items-center justify-center rounded-full font-mono text-[10.5px]',
                  idx < step
                    ? 'bg-ink text-white'
                    : idx === step
                      ? 'bg-red text-white'
                      : 'border border-line bg-white text-muted',
                )}
              >
                {idx < step ? <Check className="size-3" /> : idx + 1}
              </span>
              {label}
            </span>
            {idx < STEPS.length - 1 ? <span className="h-px w-6 bg-line" aria-hidden="true" /> : null}
          </div>
        ))}
      </div>

      <div className="p-6 sm:p-8">
        {step === 0 ? (
          <div className="grid gap-5">
            <div>
              <h2 className="font-display text-[26px] leading-tight">Restaurant details</h2>
              <p className="mt-1 text-[13.5px] text-muted">
                These details power your branded menu page, booking confirmations, and QR posters.
              </p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block sm:col-span-2">
                <span className="mb-1.5 block text-[13px] font-semibold">Restaurant name *</span>
                <input
                  className="dg-input"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. The Spice Room"
                />
              </label>

              <div className="sm:col-span-2">
                <span className="mb-1.5 block text-[13px] font-semibold">Public web address *</span>
                <div className="flex items-stretch overflow-hidden rounded-[10px] border border-line bg-white focus-within:border-red">
                  <span className="hidden items-center border-r border-line bg-paper px-3 font-mono text-[12px] text-muted sm:flex">
                    app.dinegrowth.in/r/
                  </span>
                  <input
                    className="min-w-0 flex-1 px-3 py-2.5 font-mono text-[14px] outline-none"
                    value={effectiveSlug}
                    onChange={(e) => {
                      setSlugTouched(true)
                      setSlug(slugify(e.target.value))
                    }}
                    placeholder="the-spice-room"
                  />
                </div>
              </div>

              <label className="block">
                <span className="mb-1.5 block text-[13px] font-semibold">City *</span>
                <input className="dg-input" value={city} onChange={(e) => setCity(e.target.value)} placeholder="Bengaluru" />
              </label>
              <label className="block">
                <span className="mb-1.5 block text-[13px] font-semibold">Locality / Area</span>
                <input className="dg-input" value={locality} onChange={(e) => setLocality(e.target.value)} placeholder="Indiranagar" />
              </label>
              <label className="block">
                <span className="mb-1.5 block text-[13px] font-semibold">Cuisine *</span>
                <input className="dg-input" value={cuisine} onChange={(e) => setCuisine(e.target.value)} placeholder="Modern Indian · Bakery" />
              </label>
              <SelectMenu
                label="Format"
                options={formatOptions}
                defaultValue={format}
                onChange={setFormat}
                placeholder="Choose format"
              />
              <label className="block">
                <span className="mb-1.5 block text-[13px] font-semibold">Phone (+91) *</span>
                <input className="dg-input" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="98450 12345" />
              </label>
              <label className="block">
                <span className="mb-1.5 block text-[13px] font-semibold">WhatsApp number</span>
                <input className="dg-input" inputMode="tel" value={whatsappNumber} onChange={(e) => setWhatsappNumber(e.target.value)} placeholder="Same as phone" />
              </label>
              <label className="block sm:col-span-2">
                <span className="mb-1.5 block text-[13px] font-semibold">Operating hours *</span>
                <input className="dg-input" value={operatingHours} onChange={(e) => setOperatingHours(e.target.value)} placeholder="12:00–15:00, 19:00–23:00" />
              </label>
              <label className="block sm:col-span-2">
                <span className="mb-1.5 block text-[13px] font-semibold">Short description</span>
                <textarea
                  className="dg-input min-h-20 resize-y"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  maxLength={400}
                  placeholder="A neighborhood kitchen serving seasonal plates and wood-fired breads."
                />
              </label>
            </div>
          </div>
        ) : null}

        {step === 1 ? (
          <div className="grid gap-6">
            <div>
              <h2 className="font-display text-[26px] leading-tight">Brand assets &amp; theme</h2>
              <p className="mt-1 text-[13.5px] text-muted">
                Both your logo and cover photo are required so your website and QR posters look
                polished from day one. Uploaded securely to Cloudflare R2 as compressed WebP.
              </p>
            </div>

            <div className="grid gap-6 md:grid-cols-2">
              <ImageUploader
                label="Restaurant logo"
                hint="Required · Square"
                kind="logo"
                value={logoUrl}
                onChange={setLogoUrl}
                required
                aspect="square"
              />
              <ImageUploader
                label="Cover / hero image"
                hint="Required · Landscape"
                kind="cover"
                value={coverImageUrl}
                onChange={setCoverImageUrl}
                required
                aspect="cover"
              />
            </div>

            <div>
              <p className="mb-3 text-[13px] font-semibold text-ink">Choose your website theme</p>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {THEME_PRESETS.map((theme) => {
                  const active = themeId === theme.id
                  return (
                    <button
                      key={theme.id}
                      type="button"
                      onClick={() => setThemeId(theme.id)}
                      className={cn(
                        'rounded-2xl border p-3.5 text-left transition-all',
                        active
                          ? 'border-red bg-white ring-2 ring-red/15'
                          : 'border-line bg-white hover:border-ink/40',
                      )}
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className="size-6 rounded-full border border-black/10"
                          style={{ background: theme.primaryColor }}
                        />
                        <span
                          className="size-6 rounded-full border border-black/10"
                          style={{ background: theme.paper }}
                        />
                        <span
                          className="size-6 rounded-full border border-black/10"
                          style={{ background: theme.ink }}
                        />
                        {active ? (
                          <span className="ml-auto rounded-full bg-red px-2 py-0.5 text-[10px] font-semibold text-white">
                            Selected
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-3 text-[14px] font-semibold text-ink">{theme.name}</p>
                      <p className="mt-0.5 text-[12px] text-muted">{theme.tagline}</p>
                    </button>
                  )
                })}
              </div>
            </div>
          </div>
        ) : null}

        {step === 2 ? (
          <div className="grid gap-6">
            <div>
              <h2 className="font-display text-[26px] leading-tight">Enable portals &amp; ordering flow</h2>
              <p className="mt-1 text-[13.5px] text-muted">
                Choose exactly what your guests and staff can use. You can change any of these later in Settings.
              </p>
            </div>

            <div className="grid gap-2.5 sm:grid-cols-2">
              {[
                { label: 'Table bookings', desc: 'Online reservation slots & host stand', checked: enableTableBookings, set: setEnableTableBookings },
                { label: 'Dine-in QR ordering', desc: 'Guests browse & order right from their table', checked: enableDineInOrdering, set: setEnableDineInOrdering },
                { label: 'Waiter Portal', desc: 'Verify QR orders & manage table floor', checked: enableWaiterPortal, set: setEnableWaiterPortal },
                { label: 'Kitchen Portal (KDS)', desc: 'Live ticket board & station routing', checked: enableKitchenPortal, set: setEnableKitchenPortal },
              ].map((toggle) => (
                <label
                  key={toggle.label}
                  className={cn(
                    'flex cursor-pointer items-start justify-between gap-3 rounded-xl border p-3.5 transition-colors',
                    toggle.checked ? 'border-red/35 bg-paper/70' : 'border-line bg-white',
                  )}
                >
                  <span>
                    <span className="block text-[13.5px] font-semibold text-ink">{toggle.label}</span>
                    <span className="block text-[12px] text-muted">{toggle.desc}</span>
                  </span>
                  <input
                    type="checkbox"
                    checked={toggle.checked}
                    onChange={(e) => toggle.set(e.target.checked)}
                    className="mt-1 size-4 accent-[#800e16]"
                  />
                </label>
              ))}
            </div>

            {enableDineInOrdering ? (
              <div>
                <p className="mb-2.5 text-[13px] font-semibold text-ink">Order taking path</p>
                <div className="grid gap-2">
                  {ORDER_FLOWS.map((flow) => (
                    <label
                      key={flow.value}
                      className={cn(
                        'flex cursor-pointer items-start gap-3 rounded-xl border p-3.5',
                        orderFlow === flow.value ? 'border-red bg-paper/70' : 'border-line bg-white',
                      )}
                    >
                      <input
                        type="radio"
                        name="orderFlow"
                        checked={orderFlow === flow.value}
                        onChange={() => setOrderFlow(flow.value)}
                        className="mt-1 accent-[#800e16]"
                      />
                      <span>
                        <span className="block text-[13.5px] font-semibold text-ink">{flow.title}</span>
                        <span className="block text-[12px] text-muted">{flow.detail}</span>
                      </span>
                    </label>
                  ))}
                </div>
              </div>
            ) : null}

            <div className="grid gap-4 border-t border-line pt-5">
              <label className="block">
                <span className="mb-1.5 block text-[13px] font-semibold">Google review link (optional)</span>
                <input
                  className="dg-input"
                  value={googleReviewUrl}
                  onChange={(e) => setGoogleReviewUrl(e.target.value)}
                  placeholder="https://g.page/r/..."
                />
              </label>
              <label className="flex cursor-pointer items-center gap-2.5 text-[13px] text-muted">
                <input
                  type="checkbox"
                  checked={seedSampleMenu}
                  onChange={(e) => setSeedSampleMenu(e.target.checked)}
                  className="size-4 accent-[#800e16]"
                />
                Add 3 starter menu categories so I can edit them immediately
              </label>
              <p className="text-[12px] text-muted">
                Owner notifications will be sent to <strong className="font-semibold text-ink">{ownerEmail}</strong>.
              </p>
            </div>
          </div>
        ) : null}

        {error ? (
          <p role="alert" className="mt-5 rounded-xl border border-pink-line bg-pink px-4 py-2.5 text-[13px] font-medium text-ink">
            {error}
          </p>
        ) : null}

        <div className="mt-7 flex items-center justify-between border-t border-line pt-5">
          <button
            type="button"
            disabled={step === 0 || pending}
            onClick={() => {
              setError('')
              setStep((s) => Math.max(0, s - 1))
            }}
            className="dg-btn dg-btn-outline dg-btn-sm disabled:opacity-35"
          >
            ← Back
          </button>

          {step < 2 ? (
            <button type="button" onClick={nextStep} className="dg-btn dg-btn-primary dg-btn-sm">
              Continue →
            </button>
          ) : (
            <button type="button" disabled={pending} onClick={submit} className="dg-btn dg-btn-primary dg-btn-sm">
              {pending ? 'Launching…' : 'Launch my restaurant'}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
