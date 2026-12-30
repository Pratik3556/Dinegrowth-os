import Link from 'next/link'
import { PLANS } from '@/lib/billing'

const STEPS = [
  {
    num: '01',
    title: 'Digital setup',
    body: 'Turn your PDF menu into a fast, elegant menu page and print-ready QR kit so every table and Google search lands on your own site.',
  },
  {
    num: '02',
    title: 'Growth partnership',
    body: 'Direct bookings, guest capture, vouchers and Google review routing start filling quieter weekdays and turning first-timers into regulars.',
  },
  {
    num: '03',
    title: 'Automation setup',
    body: 'Multi-outlet roles, staff shifts, financial tracking, audit control and weekly owner reports run smoothly across every location.',
  },
]

export function MarketingHow() {
  return (
    <section id="how" className="scroll-mt-20 border-y border-line bg-white">
      <div className="w-full px-5 py-20 sm:px-8 lg:px-12 lg:py-24 xl:px-16">
        <div className="grid gap-12 lg:grid-cols-[0.85fr_1.45fr]">
          <div>
            <p className="eyebrow mb-4">How it works</p>
            <h2 className="font-display text-balance text-[34px] leading-[1.08] sm:text-[42px]">
              Three stages of growth, one calm system.
            </h2>
            <p className="mt-4 text-pretty text-[14.5px] leading-relaxed text-muted">
              Start where you are. Every tier shares the same guest book, so upgrading never means
              migrating data.
            </p>
          </div>
          <ol className="grid gap-4 sm:grid-cols-3">
            {STEPS.map((step) => (
              <li key={step.title} className="rounded-2xl border border-line bg-paper p-6">
                <span className="font-mono text-[12px] font-semibold text-red">{step.num}</span>
                <h3 className="mt-4 text-[17px] font-semibold text-ink">{step.title}</h3>
                <p className="mt-2.5 text-[13.5px] leading-relaxed text-muted">{step.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  )
}

export function MarketingPricing() {
  return (
    <section id="pricing" className="w-full scroll-mt-20 px-5 py-20 sm:px-8 lg:px-12 lg:py-28 xl:px-16">
      <div className="max-w-2xl">
        <p className="eyebrow mb-4">Pricing in INR · Revealing soon</p>
        <h2 className="font-display text-balance text-[36px] leading-[1.06] sm:text-[46px]">
          Less than one lost table a month.
        </h2>
        <p className="mt-4 text-pretty text-[15.5px] text-muted">
          Simple monthly plans in rupees with GST invoices and zero commission on direct orders or
          bookings. Full pricing opens with our public launch.
        </p>
      </div>

      <div className="mt-12 grid gap-5 lg:grid-cols-3">
        {PLANS.map((plan) => {
          const featured = plan.recommended
          const maskedPrice = plan.priceInr >= 1000 ? '₹X,XX9' : '₹XX9'
          return (
            <article
              key={plan.key}
              className={
                featured
                  ? 'relative flex flex-col rounded-[18px] bg-[#211312] p-7 text-paper shadow-[0_24px_48px_rgba(36,21,20,0.16)]'
                  : 'dg-card dg-card-lift flex flex-col p-7'
              }
            >
              <span
                className={
                  featured
                    ? 'absolute right-6 top-6 rounded-full border border-white/20 bg-white/10 px-2.5 py-0.5 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-soft'
                    : 'absolute right-6 top-6 rounded-full border border-line bg-paper px-2.5 py-0.5 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted'
                }
              >
                Revealing soon
              </span>
              <h3 className={`text-[19px] font-semibold leading-tight ${featured ? 'text-white' : 'text-ink'}`}>
                {plan.name}
              </h3>
              <p className={`mt-2 text-[13.5px] leading-relaxed ${featured ? 'text-white/70' : 'text-muted'}`}>
                {plan.tagline}
              </p>
              <p className="mt-7 flex items-baseline gap-2 border-b pb-6" style={{ borderColor: featured ? 'rgba(255,255,255,0.12)' : 'var(--line)' }}>
                <span className={`font-mono text-[34px] font-semibold leading-none tracking-[-0.02em] select-none ${featured ? 'text-white' : 'text-ink'}`}>
                  {maskedPrice}
                </span>
                <span className={`text-[12.5px] ${featured ? 'text-white/60' : 'text-muted'}`}>
                  {plan.cadence}
                </span>
              </p>
              <ul className="mt-6 flex-1 space-y-2.5">
                {plan.features.map((feature) => (
                  <li key={feature} className="flex gap-2.5 text-[13.5px] leading-snug">
                    <svg aria-hidden="true" viewBox="0 0 16 16" className={`mt-0.5 size-4 shrink-0 ${featured ? 'text-soft' : 'text-red'}`}>
                      <path d="M3 8.5l3.2 3L13 4.5" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                    <span className={featured ? 'text-white/88' : 'text-ink/90'}>{feature}</span>
                  </li>
                ))}
              </ul>
              <Link
                href="/signup"
                className={
                  featured
                    ? 'dg-btn mt-8 w-full bg-white text-ink hover:bg-paper'
                    : 'dg-btn dg-btn-outline mt-8 w-full'
                }
              >
                Request early access
              </Link>
            </article>
          )
        })}
      </div>
      <p className="mt-6 text-[12.5px] text-muted">
        Early-access pricing is shared privately with invited restaurants. Contact{' '}
        <a href="mailto:hello@dinegrowth.in" className="font-semibold text-red underline underline-offset-4">
          hello@dinegrowth.in
        </a>{' '}
        for details.
      </p>
    </section>
  )
}
