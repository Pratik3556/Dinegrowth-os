import Image from 'next/image'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { BrandMark } from '@/components/ui/brand'
import { AccessPinGate } from '@/components/auth/access-pin-gate'
import { LoginForm } from '@/components/auth/login-form'
import { isAppAccessGateUnlocked } from '@/lib/auth/access-gate'
import { getContext, homePathForRole } from '@/lib/auth/context'
import { getSessionUser } from '@/lib/auth/session'

export const metadata = {
  title: 'Log in',
  description: 'Log in to your DineGrowth restaurant workspace with a one-time email code.',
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
  const gateUnlocked = await isAppAccessGateUnlocked()

  return (
    <main className="grid min-h-screen lg:grid-cols-[1.08fr_1fr]">
      <section className="relative hidden overflow-hidden bg-[#1e100f] lg:block">
        <Image
          src="/images/login-ambience.jpg"
          alt="Warmly lit dining table during evening restaurant service"
          fill
          priority
          sizes="55vw"
          className="object-cover opacity-75"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#190c0b] via-[#1f100f]/45 to-[#190c0b]/20" />
        <div className="relative z-10 flex h-full flex-col justify-between p-12 xl:p-16">
          <Link href="/" aria-label="DineGrowth home" className="w-fit transition-opacity hover:opacity-90">
            <BrandMark light size="lg" />
          </Link>

          <div className="max-w-lg">
            <p className="mb-4 text-[11px] font-semibold uppercase tracking-[0.14em] text-soft/90">
              Welcome back
            </p>
            <h2 className="font-display text-balance text-[44px] leading-[1.05] text-white xl:text-[52px]">
              Your dining room, quietly in sync.
            </h2>
            <p className="mt-5 max-w-md text-pretty text-[15px] leading-relaxed text-white/75">
              Sign in to manage tonight&apos;s bookings, verify QR table orders, run your kitchen
              display, and keep guests coming back directly.
            </p>
          </div>

          <p className="text-[12px] text-white/50">
            DineGrowth · Built for independent restaurants and hospitality teams
          </p>
        </div>
      </section>

      <section className="flex flex-col bg-paper px-6 py-8 sm:px-12">
        <div className="flex items-center justify-between">
          <Link href="/" className="lg:hidden" aria-label="DineGrowth home">
            <BrandMark size="md" />
          </Link>
          <Link
            href="/signup"
            className="ml-auto text-[13px] font-semibold text-red underline-offset-4 hover:underline"
          >
            New restaurant? Sign up →
          </Link>
        </div>

        <div className="dg-enter mx-auto flex w-full max-w-[420px] flex-1 flex-col justify-center py-10">
          {gateUnlocked ? (
            <>
              <LoginForm initialEmail={initialEmail} initialError={initialError} />
              <p className="mt-6 text-center text-[12px] leading-relaxed text-muted">
                Passwordless sign-in via one-time email verification code.
              </p>
            </>
          ) : (
            <AccessPinGate mode="login" />
          )}
        </div>
      </section>
    </main>
  )
}
