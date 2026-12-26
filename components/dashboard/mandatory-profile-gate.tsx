'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { BrandMark } from '@/components/ui/brand'
import { ImageUploader } from '@/components/ui/image-uploader'
import { completeMandatoryAssetsAction } from '@/lib/actions/branding'

export function MandatoryProfileGate({
  restaurantName,
  initialLogoUrl,
  initialCoverUrl,
}: {
  restaurantName: string
  initialLogoUrl: string
  initialCoverUrl: string
}) {
  const router = useRouter()
  const [logoUrl, setLogoUrl] = useState(initialLogoUrl)
  const [coverImageUrl, setCoverImageUrl] = useState(initialCoverUrl)
  const [error, setError] = useState('')
  const [pending, startTransition] = useTransition()

  function save() {
    setError('')
    if (!logoUrl || !coverImageUrl) {
      setError('Both your logo and cover photo are required to unlock your dashboard.')
      return
    }
    startTransition(async () => {
      const res = await completeMandatoryAssetsAction({ logoUrl, coverImageUrl })
      if (!res.ok) {
        setError(res.error)
        return
      }
      router.refresh()
    })
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-paper px-5 py-12">
      <div className="mb-8">
        <BrandMark size="lg" />
      </div>
      <div className="dg-card w-full max-w-xl p-7 sm:p-9">
        <p className="eyebrow mb-3">Complete your profile</p>
        <h1 className="font-display text-[32px] leading-[1.06] text-ink">
          Upload your brand assets for {restaurantName}
        </h1>
        <p className="mt-2.5 text-[14px] leading-relaxed text-muted">
          Before opening the dashboard, please upload your restaurant logo and cover photo. These
          appear on your live menu page, booking confirmations, and print-ready QR posters.
        </p>

        <div className="mt-6 grid gap-6">
          <ImageUploader
            label="Restaurant logo"
            hint="Required"
            kind="logo"
            value={logoUrl}
            onChange={setLogoUrl}
            required
            aspect="square"
          />
          <ImageUploader
            label="Cover / hero image"
            hint="Required"
            kind="cover"
            value={coverImageUrl}
            onChange={setCoverImageUrl}
            required
            aspect="cover"
          />
        </div>

        {error ? (
          <p role="alert" className="mt-5 rounded-xl border border-pink-line bg-pink px-3.5 py-2.5 text-[13px] font-medium text-ink">
            {error}
          </p>
        ) : null}

        <button
          type="button"
          disabled={pending || !logoUrl || !coverImageUrl}
          onClick={save}
          className="dg-btn dg-btn-primary mt-6 w-full"
        >
          {pending ? 'Saving…' : 'Save & unlock dashboard'}
        </button>
      </div>
    </main>
  )
}
