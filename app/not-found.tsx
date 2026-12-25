import Link from 'next/link'
import { BrandMark } from '@/components/ui/brand'

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col bg-paper px-5 py-8 sm:px-10">
      <div className="mx-auto flex w-full max-w-5xl items-center justify-between">
        <Link href="/" aria-label="DineGrowth OS home">
          <BrandMark />
        </Link>
      </div>

      <div className="mx-auto flex w-full max-w-lg flex-1 flex-col items-center justify-center text-center">
        <p className="eyebrow mb-4">Error 404</p>
        <h1 className="font-display text-balance text-[40px] leading-[1.04] sm:text-[48px]">
          This table isn&apos;t set yet.
        </h1>
        <p className="mt-4 text-pretty text-[15px] text-muted">
          The page you&apos;re looking for doesn&apos;t exist or may have moved. Head back home or open the live sample restaurant page.
        </p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Link href="/" className="dg-btn dg-btn-primary">
            Back to home
          </Link>
          <Link href="/r/saffron-courtyard" className="dg-btn dg-btn-outline">
            See Saffron Courtyard
          </Link>
        </div>
      </div>
    </main>
  )
}
