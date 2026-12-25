'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { SelectMenu } from '@/components/ui/select-menu'
import { createTrackingLink } from '@/lib/actions/links'

const CHANNELS = [
  { value: 'instagram', label: 'Instagram bio' },
  { value: 'google', label: 'Google Business Profile' },
  { value: 'meta_ads', label: 'Meta Ads' },
  { value: 'table_tent', label: 'Table tent QR' },
  { value: 'takeaway_flyer', label: 'Takeaway flyer' },
  { value: 'review_stand', label: 'Review stand' },
  { value: 'whatsapp', label: 'WhatsApp' },
  { value: 'other', label: 'Other' },
]

export function LinkForm() {
  const router = useRouter()
  const [label, setLabel] = useState('')
  const [channel, setChannel] = useState('instagram')
  const [error, setError] = useState('')
  const [created, setCreated] = useState('')
  const [pending, startTransition] = useTransition()

  function submit(event: React.FormEvent) {
    event.preventDefault()
    setError('')
    setCreated('')
    if (label.trim().length < 2) {
      setError('Give the link a name you will recognise, e.g. “Instagram bio”.')
      return
    }
    startTransition(async () => {
      const result = await createTrackingLink({ label, channel })
      if (!result.ok) {
        setError(result.error)
        return
      }
      setCreated(result.code)
      setLabel('')
      router.refresh()
    })
  }

  return (
    <form onSubmit={submit} className="dg-card p-5">
      <h2 className="text-[19px]">Create a tracked link</h2>
      <p className="mt-1 text-[13px] text-muted">
        Every click and booking through this short link is attributed to the channel you pick.
      </p>
      <div className="mt-4 grid gap-3 sm:grid-cols-[1.2fr_1fr_auto] sm:items-end">
        <label className="block">
          <span className="mb-1.5 block text-[13px] font-semibold">Label</span>
          <input
            className="dg-input"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="e.g. Instagram bio — Dec"
            maxLength={60}
          />
        </label>
        <SelectMenu
          label="Channel"
          options={CHANNELS}
          defaultValue={channel}
          onChange={setChannel}
        />
        <button type="submit" disabled={pending} className="dg-btn dg-btn-primary h-[44px]">
          {pending ? 'Creating…' : 'Create link'}
        </button>
      </div>
      {error ? (
        <p role="alert" className="mt-3 rounded-xl border border-pink-line bg-pink px-3.5 py-2.5 text-[13px] font-medium">
          {error}
        </p>
      ) : null}
      {created ? (
        <p role="status" className="mt-3 rounded-xl border border-green-line bg-green px-3.5 py-2.5 text-[13px] font-semibold">
          Short link created: /go/{created} — it is now listed below and in QR Studio.
        </p>
      ) : null}
    </form>
  )
}
