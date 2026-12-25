import Image from 'next/image'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { BrandMark } from '@/components/ui/brand'
import { LoginForm } from '@/components/auth/login-form'
import { getContext, homePathForRole } from '@/lib/auth/context'
import { getSessionUser } from '@/lib/auth/session'

export const metadata = {
  title: 'Sign in',
  description: 'Sign in to DineGrowth with a one-time code — no password needed.',
}

export const dynamic = 'force-dynamic'

const ERROR_COPY: Record<string, string> = {
  link: 'That sign-in link expired or was already used. Request a fresh code below.',
  rate: 'Too many attempts from this network. Please wait a few minutes and try again.',
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ email?: string; error?: string }>
}) {
  const params = await searchParams
  const user = await getSessionUser()
  if (user) {
    const context = await getContext()
    redirect(context ? homePathForRole(context.role) : '/onboarding')
  }

  const initialEmail = (params.email ?? '').trim().toLowerCase()
  const initialError = params.error ? ERROR_COPY[params.error] ?? '' : ''

  return (
    <main className="grid min-h-screen lg:grid-cols-[1.08fr_1fr]">
      <section className="relative hidden overflow-hidden bg-[#1e100f] lg:block">
        <Image
          src="/images/courtyard-hero.png"
          alt="A warmly lit Indian restaurant courtyard at dusk with brass lanterns and marigold garlands"
          fill
          priority
          sizes="55vw"
          className="object-cover opacity-70"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#190c0b] via-[#1f100f]/45 to-[#190c0b]/25" />
        <div className="relative z-10 flex h-full flex-col justify-between p-12 xl:p-16">
          <Link href="/" aria-label="DineGrowth home" className="w-fit transition-opacity hover:opacity-90">
            <BrandMark light size="lg" />
          </Link>

          <div className="max-w-lg">
            <p className="mb-4 text-[11px] font-semibold uppercase tracking-[0.14em] text-soft/90">
              Hospitality Growth Platform
            </p>
            <h2 className="font-display text-balance text-[44px] leading-[1.05] text-white xl:text-[52px]">
              Own your tables. Own your regulars.
            </h2>
            <p className="mt-5 max-w-md text-pretty text-[15px] leading-relaxed text-white/75">
              Turn Google and Instagram discovery into direct bookings, capture every +91 guest on
              WhatsApp, and bring diners back — without paying 25% to an aggregator.
            </p>
            <dl className="mt-10 grid max-w-md grid-cols-3 gap-6 border-t border-white/15 pt-7">
              {[
                ['0%', 'Commission'],
                ['2 hrs', 'Review check-in'],
                ['1 desk', 'Full operations'],
              ].map(([value, label]) => (
                <div key={label}>
                  <dt className="font-mono text-[22px] font-semibold text-white tabular-nums">{value}</dt>
                  <dd className="mt-1 text-[12px] text-white/65">{label}</dd>
                </div>
              ))}
            </dl>
          </div>

          <p className="text-[12px] text-white/50">
            Trusted by independent restaurants across India · Consent-first by design
          </p>
        </div>
      </section>

      <section className="flex flex-col bg-paper px-6 py-8 sm:px-12">
        <div className="flex items-center justify-between">
          <Link href="/" className="lg:hidden" aria-label="DineGrowth home">
            <BrandMark size="md" />
          </Link>
          <Link
            href="/r/saffron-courtyard"
            className="ml-auto text-[13px] font-medium text-muted underline-offset-4 transition-colors hover:text-ink hover:underline"
          >
            View live menu ↗
          </Link>
        </div>

        <div className="dg-enter mx-auto flex w-full max-w-[410px] flex-1 flex-col justify-center py-10">
          <LoginForm initialEmail={initialEmail} initialError={initialError} />
          <p className="mt-6 text-center text-[12px] leading-relaxed text-muted">
            By continuing you agree to receive the transactional sign-in code you requested.
            Marketing messages are always opt-in.
          </p>
        </div>
      </section>
    </main>
  )
}
