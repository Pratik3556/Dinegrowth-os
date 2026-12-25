'use client'

import Link from 'next/link'
import { BrandMark } from '@/components/ui/brand'

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  return (
    <main className="flex min-h-screen flex-col bg-paper px-5 py-8 sm:px-10">
      <div className="mx-auto flex w-full max-w-5xl items-center">
        <Link href="/" aria-label="DineGrowth OS home">
          <BrandMark />
        </Link>
      </div>

      <div className="mx-auto flex w-full max-w-lg flex-1 flex-col items-center justify-center text-center">
        <p className="eyebrow mb-4">Something slipped</p>
        <h1 className="font-display text-balance text-[36px] leading-[1.05] sm:text-[44px]">
          We hit a brief hiccup.
        </h1>
        <p className="mt-4 text-pretty text-[15px] text-muted">
          Try refreshing the request. If it keeps happening, please contact hello@dinegrowth.in
          {error.digest ? ` with reference ${error.digest}.` : '.'}
        </p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <button type="button" onClick={reset} className="dg-btn dg-btn-primary">
            Try again
          </button>
          <Link href="/" className="dg-btn dg-btn-outline">
            Go home
          </Link>
        </div>
      </div>
    </main>
  )
}
