import Image from 'next/image'
import Link from 'next/link'

const TONIGHT = [
  { time: '19:00', name: 'Sneha B.', detail: '4 guests · phone', state: 'No-show', dot: 'bg-[#9b2c35]' },
  { time: '19:30', name: 'Meera Iyer', detail: '6 guests · anniversary', state: 'Confirmed', dot: 'bg-[#2a7a3b]' },
  { time: '20:00', name: 'Vikram Nair', detail: '2 guests · website', state: 'Confirmed', dot: 'bg-[#2a7a3b]' },
  { time: '20:30', name: 'Arjun Menon', detail: '8 guests · WhatsApp', state: 'Confirmed', dot: 'bg-[#2a7a3b]' },
]

export function MarketingHero({ signedIn }: { signedIn: boolean }) {
  return (
    <section className="relative overflow-hidden border-b border-line">
      <div className="dg-enter mx-auto grid w-full max-w-6xl gap-14 px-5 pb-20 pt-14 sm:px-8 lg:grid-cols-[1.02fr_1fr] lg:items-center lg:pb-24 lg:pt-20">
        <div>
          <p className="eyebrow mb-6">Restaurant growth, simplified</p>
          <h1 className="font-display text-balance text-[46px] leading-[1.02] text-ink sm:text-[60px] lg:text-[68px]">
            Stop renting your regulars from an app.
          </h1>
          <p className="mt-6 max-w-lg text-pretty text-[16.5px] leading-relaxed text-muted">
            DineGrowth gives your restaurant a refined menu page, direct table bookings, a +91
            guest book and WhatsApp follow-ups — under your own name, with zero commission.
          </p>

          <div className="mt-9 flex flex-wrap items-center gap-3">
            <Link href={signedIn ? '/dashboard' : '/login'} className="dg-btn dg-btn-primary">
              {signedIn ? 'Open dashboard' : 'Set up my restaurant'}
            </Link>
            <Link href="/r/saffron-courtyard" className="dg-btn dg-btn-outline">
              See live example
            </Link>
          </div>

          <dl className="mt-10 flex flex-wrap gap-x-9 gap-y-4 border-t border-line pt-6 text-[13px]">
            {[
              ['3 min', 'To go live'],
              ['0%', 'Booking commission'],
              ['GST', 'INR invoicing'],
            ].map(([val, label]) => (
              <div key={label}>
                <dt className="font-mono text-[15px] font-semibold text-ink tabular-nums">{val}</dt>
                <dd className="text-[12px] text-muted">{label}</dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="relative mx-auto w-full max-w-[540px]">
          <div className="relative aspect-[4/3.6] overflow-hidden rounded-[20px] border border-line bg-stone">
            <Image
              src="/images/courtyard-hero.png"
              alt="Warmly lit courtyard of an Indian restaurant at dusk with brass lanterns and marigold garlands"
              fill
              priority
              sizes="(min-width: 1024px) 540px, 100vw"
              className="object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#1f100f]/45 via-transparent to-transparent" />
            <div className="absolute left-4 top-4 rounded-full border border-white/25 bg-[#1f100f]/65 px-3 py-1 text-[11px] font-medium text-white backdrop-blur-md">
              Saffron Courtyard · Bengaluru
            </div>
            <span className="absolute right-4 top-4 inline-flex items-center gap-1.5 rounded-full bg-white/95 px-3 py-1 text-[11.5px] font-semibold text-ink shadow-sm backdrop-blur">
              <span aria-hidden="true" className="size-1.5 rounded-full bg-[#2a7a3b]" />
              Bookings open
            </span>
          </div>

          <div className="mt-4 rounded-[16px] border border-line bg-white p-4 shadow-[0_18px_40px_rgba(36,21,20,0.08)] sm:absolute sm:-bottom-8 sm:-left-8 sm:mt-0 sm:w-[320px]">
            <div className="flex items-center justify-between border-b border-line pb-2.5">
              <p className="text-[10.5px] font-semibold uppercase tracking-[0.1em] text-muted">
                Tonight&apos;s stand
              </p>
              <span className="font-mono text-[11.5px] font-semibold text-ink tabular-nums">
                26 covers
              </span>
            </div>
            <ul className="mt-1 divide-y divide-[#efeae3]">
              {TONIGHT.map((row) => (
                <li key={row.time} className="flex items-center gap-3 py-2.5">
                  <span className="w-[46px] shrink-0 font-mono text-[12px] font-medium tabular-nums text-muted">
                    {row.time}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-semibold text-ink">{row.name}</span>
                    <span className="block truncate text-[11.5px] text-muted">{row.detail}</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-muted">
                    <span aria-hidden="true" className={`size-1.5 rounded-full ${row.dot}`} />
                    {row.state}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  )
}
