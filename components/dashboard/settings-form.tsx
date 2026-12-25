'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { SelectMenu } from '@/components/ui/select-menu'
import { RESTAURANT_FORMATS } from '@/lib/validation'
import { updateRestaurantProfile } from '@/lib/actions/settings'

export type SettingsFormValues = {
  name: string
  city: string
  locality: string
  cuisine: string
  format: string
  description: string
  phone: string
  whatsappNumber: string
  notificationEmail: string
  operatingHours: string
  googleMapsUrl: string
  googleReviewUrl: string
  coverImageUrl: string
  logoUrl: string
  gstin: string
  isAcceptingBookings: boolean
}

function tenDigit(phone: string): string {
  const digits = phone.replace(/\D/g, '')
  return digits.length === 12 && digits.startsWith('91') ? digits.slice(2) : digits.slice(-10)
}

export function SettingsForm({ initial }: { initial: SettingsFormValues }) {
  const router = useRouter()
  const [values, setValues] = useState<SettingsFormValues>({
    ...initial,
    phone: tenDigit(initial.phone),
    whatsappNumber: tenDigit(initial.whatsappNumber),
  })
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)
  const [pending, startTransition] = useTransition()

  function set<K extends keyof SettingsFormValues>(key: K, value: SettingsFormValues[K]) {
    setValues((current) => ({ ...current, [key]: value }))
    setSaved(false)
  }

  function submit(event: React.FormEvent) {
    event.preventDefault()
    setError('')
    setSaved(false)
    if (values.name.trim().length < 2) return setError('Enter the restaurant name.')
    if (!/^[6-9]\d{9}$/.test(values.phone)) return setError('Enter a valid 10-digit Indian phone number.')
    if (!/^[6-9]\d{9}$/.test(values.whatsappNumber)) return setError('Enter a valid 10-digit WhatsApp number.')
    if (!/^\S+@\S+\.\S+$/.test(values.notificationEmail)) return setError('Enter a valid notification email.')
    for (const [label, url] of [
      ['Google Maps link', values.googleMapsUrl],
      ['Google review link', values.googleReviewUrl],
      ['Cover image URL', values.coverImageUrl],
      ['Logo URL', values.logoUrl],
    ] as const) {
      if (url.trim() && !/^https?:\/\/\S+$/i.test(url.trim())) {
        return setError(`${label} should start with https://`)
      }
    }

    startTransition(async () => {
      const result = await updateRestaurantProfile({
        ...values,
        gstin: values.gstin.trim().toUpperCase() || undefined,
      })
      if (!result.ok) {
        setError(result.error)
        return
      }
      setSaved(true)
      router.refresh()
    })
  }

  return (
    <form onSubmit={submit} noValidate className="grid gap-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block sm:col-span-2">
          <span className="mb-1.5 block text-[13px] font-semibold">Restaurant name</span>
          <input className="dg-input" value={values.name} onChange={(e) => set('name', e.target.value)} maxLength={80} />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-[13px] font-semibold">City</span>
          <input className="dg-input" value={values.city} onChange={(e) => set('city', e.target.value)} />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-[13px] font-semibold">Locality</span>
          <input className="dg-input" value={values.locality} onChange={(e) => set('locality', e.target.value)} />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-[13px] font-semibold">Cuisine</span>
          <input className="dg-input" value={values.cuisine} onChange={(e) => set('cuisine', e.target.value)} />
        </label>
        <SelectMenu
          label="Format"
          options={RESTAURANT_FORMATS.map((f) => ({ value: f, label: f }))}
          defaultValue={values.format}
          onChange={(v) => set('format', v)}
        />
        <label className="block sm:col-span-2">
          <span className="mb-1.5 block text-[13px] font-semibold">Public description</span>
          <textarea
            className="dg-input min-h-24 resize-y"
            value={values.description}
            onChange={(e) => set('description', e.target.value)}
            maxLength={400}
          />
        </label>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1.5 block text-[13px] font-semibold">Restaurant phone</span>
          <div className="flex items-center overflow-hidden rounded-xl border border-line bg-white focus-within:border-rose focus-within:ring-[3px] focus-within:ring-red/10">
            <span className="border-r border-line bg-paper px-3 py-2.5 text-[14px] text-muted">+91</span>
            <input
              className="min-w-0 flex-1 px-3 py-2.5 text-[15px] outline-none"
              inputMode="tel"
              value={values.phone}
              onChange={(e) => set('phone', e.target.value)}
              aria-label="Restaurant phone number"
            />
          </div>
        </label>
        <label className="block">
          <span className="mb-1.5 block text-[13px] font-semibold">WhatsApp number</span>
          <div className="flex items-center overflow-hidden rounded-xl border border-line bg-white focus-within:border-rose focus-within:ring-[3px] focus-within:ring-red/10">
            <span className="border-r border-line bg-paper px-3 py-2.5 text-[14px] text-muted">+91</span>
            <input
              className="min-w-0 flex-1 px-3 py-2.5 text-[15px] outline-none"
              inputMode="tel"
              value={values.whatsappNumber}
              onChange={(e) => set('whatsappNumber', e.target.value)}
              aria-label="WhatsApp number"
            />
          </div>
        </label>
        <label className="block">
          <span className="mb-1.5 block text-[13px] font-semibold">Notification email</span>
          <input
            className="dg-input"
            type="email"
            value={values.notificationEmail}
            onChange={(e) => set('notificationEmail', e.target.value)}
            placeholder="owner@restaurant.in"
          />
          <span className="mt-1.5 block text-[12px] text-muted">
            New bookings, enquiries and low-rating alerts go here.
          </span>
        </label>
        <label className="block">
          <span className="mb-1.5 block text-[13px] font-semibold">Operating hours</span>
          <input
            className="dg-input"
            value={values.operatingHours}
            onChange={(e) => set('operatingHours', e.target.value)}
            placeholder="12:00–15:00, 19:00–23:00"
          />
        </label>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1.5 block text-[13px] font-semibold">Google Maps link</span>
          <input
            className="dg-input"
            type="url"
            value={values.googleMapsUrl}
            onChange={(e) => set('googleMapsUrl', e.target.value)}
            placeholder="https://maps.google.com/?q=…"
          />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-[13px] font-semibold">Google review link</span>
          <input
            className="dg-input"
            type="url"
            value={values.googleReviewUrl}
            onChange={(e) => set('googleReviewUrl', e.target.value)}
            placeholder="https://g.page/r/…/review"
          />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-[13px] font-semibold">
            Cover image URL <span className="font-normal text-muted">(optional)</span>
          </span>
          <input
            className="dg-input"
            type="url"
            value={values.coverImageUrl}
            onChange={(e) => set('coverImageUrl', e.target.value)}
            placeholder="https://…"
          />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-[13px] font-semibold">
            Logo URL <span className="font-normal text-muted">(optional)</span>
          </span>
          <input
            className="dg-input"
            type="url"
            value={values.logoUrl}
            onChange={(e) => set('logoUrl', e.target.value)}
            placeholder="https://…"
          />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-[13px] font-semibold">GSTIN for B2B invoices</span>
          <input
            className="dg-input uppercase"
            value={values.gstin}
            onChange={(e) => set('gstin', e.target.value.toUpperCase().slice(0, 15))}
            placeholder="29AABCS1429A1Z5"
          />
        </label>
        <label className="flex cursor-pointer items-center gap-3 self-end rounded-xl border border-line bg-paper px-4 py-3">
          <input
            type="checkbox"
            checked={values.isAcceptingBookings}
            onChange={(e) => set('isAcceptingBookings', e.target.checked)}
            className="size-4 accent-[#880e16]"
          />
          <span>
            <span className="block text-[13px] font-semibold">Accept online bookings</span>
            <span className="block text-[12px] text-muted">Turn off to pause reservations (enquiries stay open).</span>
          </span>
        </label>
      </div>

      {error ? (
        <p role="alert" className="rounded-xl border border-pink-line bg-pink px-3.5 py-2.5 text-[13px] font-medium">
          {error}
        </p>
      ) : null}
      {saved ? (
        <p role="status" className="rounded-xl border border-green-line bg-green px-3.5 py-2.5 text-[13px] font-semibold">
          Profile saved. Your public page and emails now use these details.
        </p>
      ) : null}

      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending} className="dg-btn dg-btn-primary">
          {pending ? 'Saving…' : 'Save profile'}
        </button>
        <span className="text-[12px] text-muted">Changes appear on your public page immediately.</span>
      </div>
    </form>
  )
}
