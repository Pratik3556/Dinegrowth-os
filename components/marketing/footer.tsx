import Link from 'next/link'
import { BrandMark } from '@/components/ui/brand'

export function MarketingCta() {
  return (
    <section className="w-full px-5 pb-20 sm:px-8 lg:px-12 lg:pb-24 xl:px-16">
      <div className="relative overflow-hidden rounded-[22px] bg-[#211312] px-7 py-14 text-white sm:px-14 sm:py-18">
        <div className="relative z-10 max-w-xl">
          <p className="mb-4 text-[11px] font-semibold uppercase tracking-[0.14em] text-soft/90">
            Ready when you are
          </p>
          <h2 className="font-display text-balance text-[36px] leading-[1.06] text-white sm:text-[48px]">
            Put your menu, bookings and guest book to work tonight.
          </h2>
          <p className="mt-4 max-w-lg text-pretty text-[15px] leading-relaxed text-white/75">
            DineGrowth OS is currently invite-only. Have an access PIN? Unlock sign-in right away,
            or explore the interactive pure-veg demo (PIN 1234).
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/login" className="dg-btn bg-white text-ink hover:bg-paper">
              Enter with access PIN
            </Link>
            <Link href="/r/dinegrowth-example" className="dg-btn border border-white/30 text-white hover:border-white/70 hover:bg-white/10">
              Try demo menu (PIN 1234)
            </Link>
          </div>
        </div>
        <div aria-hidden="true" className="pointer-events-none absolute -right-24 -top-24 size-80 rounded-full border border-white/10" />
        <div aria-hidden="true" className="pointer-events-none absolute -bottom-28 right-24 size-72 rounded-full border border-white/[0.06]" />
      </div>
    </section>
  )
}

export function MarketingFooter() {
  return (
    <footer className="border-t border-line bg-paper">
      <div className="flex w-full flex-col gap-6 px-5 py-12 sm:px-8 md:flex-row md:items-center md:justify-between lg:px-12 xl:px-16">
        <div>
          <BrandMark size="lg" />
          <p className="mt-3 max-w-sm text-[13px] leading-relaxed text-muted">
            The complete restaurant operating system for Indian restaurants, cafés, bakeries and
            cloud kitchens — fast, branded, and consent-first.
          </p>
        </div>
        <nav aria-label="Footer" className="flex flex-wrap gap-x-7 gap-y-2 text-[13px] font-medium text-ink/80">
          <Link href="/login" className="transition-colors hover:text-red">Log in</Link>
          <Link href="/signup" className="transition-colors hover:text-red">Early access</Link>
          <Link href="/r/dinegrowth-example" className="transition-colors hover:text-red">Demo menu</Link>
          <a href="#pricing" className="transition-colors hover:text-red">Pricing</a>
          <a href="https://dinegrowth.in" className="transition-colors hover:text-red">dinegrowth.in</a>
          <a href="mailto:hello@dinegrowth.in" className="transition-colors hover:text-red">hello@dinegrowth.in</a>
        </nav>
      </div>
      <div className="w-full overflow-hidden px-5 sm:px-8 lg:px-12 xl:px-16">
        <p
          aria-hidden="true"
          className="font-display select-none whitespace-nowrap text-[clamp(48px,11vw,148px)] leading-[0.86] tracking-[-0.04em] text-ink/[0.07]"
        >
          DineGrowth<span className="text-red/40">.</span>
        </p>
      </div>
      <p className="w-full px-5 pb-8 pt-4 text-[12px] text-muted sm:px-8 lg:px-12 xl:px-16">
        © {new Date().getFullYear()} DineGrowth. All rights reserved.
      </p>
    </footer>
  )
}
