import Image from 'next/image'
import Link from 'next/link'

export function MarketingHero({ signedIn }: { signedIn: boolean }) {
  return (
    <section className="relative overflow-hidden border-b border-line">
      <div className="dg-enter grid w-full gap-12 px-5 pb-16 pt-12 sm:px-8 lg:grid-cols-[0.92fr_1.08fr] lg:items-center lg:gap-16 lg:px-12 lg:pb-20 lg:pt-16 xl:px-16">
        <div>
          <p className="eyebrow mb-6">Restaurant OS · Invite-only early access</p>
          <h1 className="font-display text-balance text-[46px] leading-[1.02] text-ink sm:text-[62px] xl:text-[72px]">
            Stop renting your regulars from an app.
          </h1>
          <p className="mt-6 max-w-xl text-pretty text-[16.5px] leading-relaxed text-muted">
            DineGrowth OS brings your branded digital menu, PIN-protected table QR ordering,
            3D Floor Map, Waiter &amp; Kitchen portals, bookings, guest CRM, finances, and staff
            shifts into one calm workspace — with zero commission.
          </p>

          <div className="mt-9 flex flex-wrap items-center gap-3">
            <Link href={signedIn ? '/dashboard' : '/login'} className="dg-btn dg-btn-primary">
              {signedIn ? 'Open dashboard' : 'Sign in with PIN'}
            </Link>
            <Link href="/r/dinegrowth-example" className="dg-btn dg-btn-outline">
              Try live demo (PIN 1234)
            </Link>
          </div>

          <dl className="mt-10 flex flex-wrap gap-x-10 gap-y-4 border-t border-line pt-6 text-[13px]">
            {[
              ['3 min', 'To go live'],
              ['0%', 'Commission'],
              ['100%', 'Your brand & guests'],
            ].map(([val, label]) => (
              <div key={label}>
                <dt className="font-mono text-[15px] font-semibold text-ink tabular-nums">{val}</dt>
                <dd className="text-[12px] text-muted">{label}</dd>
              </div>
            ))}
          </dl>
        </div>

        {/* Clean editorial 2-photo hospitality layout — zero clutter or fake overlays */}
        <div className="grid gap-3.5 sm:grid-cols-[1.35fr_1fr] sm:items-stretch">
          <div className="relative aspect-[4/3] overflow-hidden rounded-[20px] border border-line bg-stone sm:aspect-auto sm:min-h-[420px] xl:min-h-[480px]">
            <Image
              src="/images/hero-dining.jpg"
              alt="Sunlit restaurant dining room with wooden chairs and white linen tables"
              fill
              priority
              sizes="(min-width: 1024px) 42vw, 100vw"
              className="object-cover"
            />
          </div>

          <div className="grid gap-3.5 sm:grid-rows-[1.25fr_0.75fr]">
            <div className="relative aspect-[4/3] overflow-hidden rounded-[20px] border border-line bg-stone sm:aspect-auto">
              <Image
                src="/images/hero-plates.jpg"
                alt="Guests sharing artisan lattes and cold brew coffee over a wooden café table"
                fill
                priority
                sizes="(min-width: 1024px) 24vw, 100vw"
                className="object-cover"
              />
            </div>

            <div className="flex flex-col justify-between rounded-[20px] border border-line bg-white p-5 sm:p-6">
              <p className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-red">
                Made for hospitality
              </p>
              <div>
                <p className="font-display text-[26px] leading-[1.08] text-ink xl:text-[30px]">
                  More direct tables. Less chaos.
                </p>
                <p className="mt-2 text-[13px] text-muted">
                  Themes, QR kits, 3D Floor Map, Waiter &amp; Kitchen KDS in Light, Matte Dark or Matte Black.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
