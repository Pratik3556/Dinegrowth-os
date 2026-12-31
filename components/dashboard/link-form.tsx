'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { SelectMenu } from '@/components/ui/select-menu'
import { toast } from '@/components/ui/toast'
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
  const [pending, startTransition] = useTransition()

  function submit(event: React.FormEvent) {
    event.preventDefault()
    if (label.trim().length < 2) {
      toast.error('Give the link a name you will recognise, e.g. “Instagram bio”.')
      return
    }
    startTransition(async () => {
      const result = await createTrackingLink({ label, channel })
      if (!result.ok) {
        toast.error(result.error)
        return
      }
      toast.success(`Short link created: /go/${result.code}`)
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
    </form>
  )
}
