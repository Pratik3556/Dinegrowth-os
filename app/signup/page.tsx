import Image from 'next/image'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { BrandMark } from '@/components/ui/brand'
import { AccessPinGate } from '@/components/auth/access-pin-gate'
import { SignupForm } from '@/components/auth/signup-form'
import { isAppAccessGateUnlocked } from '@/lib/auth/access-gate'
import { getContext, homePathForRole } from '@/lib/auth/context'
import { getSessionUser } from '@/lib/auth/session'

export const metadata = {
  title: 'Create your restaurant account',
  description: 'Sign up for DineGrowth to launch your branded digital menu, QR ordering, waiter & kitchen portals, and direct bookings.',
}

export const dynamic = 'force-dynamic'

export default async function SignupPage() {
  const user = await getSessionUser()
  if (user) {
    const context = await getContext()
    redirect(context ? homePathForRole(context.role) : '/onboarding')
  }
  const gateUnlocked = await isAppAccessGateUnlocked()

  return (
    <main className="grid min-h-screen lg:grid-cols-[1.08fr_1fr]">
      <section className="relative hidden overflow-hidden bg-[#1e100f] lg:block">
        <Image
          src="/images/signup-craft.jpg"
          alt="Sunlit outdoor terrace dining area ready for guests"
          fill
          priority
          sizes="55vw"
          className="object-cover opacity-80"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#190c0b] via-[#1f100f]/45 to-[#190c0b]/20" />
        <div className="relative z-10 flex h-full flex-col justify-between p-12 xl:p-16">
          <Link href="/" aria-label="DineGrowth home" className="w-fit transition-opacity hover:opacity-90">
            <BrandMark light size="lg" />
          </Link>

          <div className="max-w-lg">
            <p className="mb-4 text-[11px] font-semibold uppercase tracking-[0.14em] text-soft/90">
              Start in 3 minutes
            </p>
            <h2 className="font-display text-balance text-[44px] leading-[1.05] text-white xl:text-[52px]">
              Your brand, your guests, your dining floor.
            </h2>
            <p className="mt-5 max-w-md text-pretty text-[15px] leading-relaxed text-white/78">
              Upload your logo &amp; cover photo, pick a website theme, generate bulk table QRs,
              and enable dine-in ordering with waiter verification and kitchen display portals.
            </p>
            <ul className="mt-8 grid gap-2.5 text-[13.5px] text-white/85">
              {[
                'Custom website theme & brand colours',
                'Bulk table QR codes (ZIP, email or single download)',
                'Optional Waiter & Kitchen Display (KDS) portals',
                'Zero commission on direct orders and bookings',
              ].map((item) => (
                <li key={item} className="flex items-center gap-2.5">
                  <span aria-hidden="true" className="size-1.5 rounded-full bg-soft" />
                  {item}
                </li>
              ))}
            </ul>
          </div>

          <p className="text-[12px] text-white/50">
            DineGrowth · Full ownership of your menu, brand and guest book
          </p>
        </div>
      </section>

      <section className="flex flex-col bg-paper px-6 py-8 sm:px-12">
        <div className="flex items-center justify-between">
          <Link href="/" className="lg:hidden" aria-label="DineGrowth home">
            <BrandMark size="md" />
          </Link>
          <Link
            href="/login"
            className="ml-auto text-[13px] font-semibold text-ink/80 underline-offset-4 hover:text-red hover:underline"
          >
            Already have an account? Log in →
          </Link>
        </div>

        <div className="dg-enter mx-auto flex w-full max-w-[440px] flex-1 flex-col justify-center py-8">
          {gateUnlocked ? (
            <>
              <SignupForm />
              <p className="mt-5 text-center text-[12px] leading-relaxed text-muted">
                After verifying your email, you&apos;ll complete your restaurant profile (logo, cover
                image, theme &amp; portal preferences) to go live.
              </p>
            </>
          ) : (
            <AccessPinGate mode="signup" />
          )}
        </div>
      </section>
    </main>
  )
}
