import Link from 'next/link'
import { BrandMark } from '@/components/ui/brand'

export function MarketingHeader({ signedIn }: { signedIn: boolean }) {
  return (
    <header className="sticky top-0 z-30 border-b border-line/80 bg-paper/92 backdrop-blur-md">
      <div className="mx-auto flex h-18 w-full max-w-6xl items-center justify-between gap-4 px-5 sm:px-8">
        <Link href="/" aria-label="DineGrowth home" className="transition-opacity hover:opacity-85">
          <BrandMark size="lg" />
        </Link>
        <nav aria-label="Primary" className="hidden items-center gap-8 text-[13.5px] font-medium text-ink/80 md:flex">
          <a href="#modules" className="transition-colors hover:text-red">Product</a>
          <a href="#how" className="transition-colors hover:text-red">How it works</a>
          <a href="#pricing" className="transition-colors hover:text-red">Pricing</a>
          <Link href="/r/dinegrowth-example" className="transition-colors hover:text-red">Example menu</Link>
        </nav>
        <div className="flex items-center gap-3">
          {signedIn ? (
            <Link href="/dashboard" className="dg-btn dg-btn-primary dg-btn-sm">
              Open dashboard
            </Link>
          ) : (
            <>
              <Link href="/login" className="hidden px-2 text-[13.5px] font-semibold text-ink/80 transition-colors hover:text-red sm:inline">
                Log in
              </Link>
              <Link href="/signup" className="dg-btn dg-btn-primary dg-btn-sm">
                Create account ↗
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  )
}
