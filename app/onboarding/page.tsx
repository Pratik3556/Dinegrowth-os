import Link from 'next/link'
import { redirect } from 'next/navigation'
import { BrandMark } from '@/components/ui/brand'
import { OnboardingWizard } from '@/components/onboarding/onboarding-wizard'
import { getContext, homePathForRole } from '@/lib/auth/context'
import { requireUser } from '@/lib/auth/context'

export const metadata = {
  title: 'Set up your restaurant',
  description: 'A 3-minute setup wizard for your DineGrowth menu page and growth desk.',
}

export const dynamic = 'force-dynamic'

export default async function OnboardingPage() {
  const user = await requireUser()
  const context = await getContext()
  if (context) redirect(homePathForRole(context.role))

  return (
    <div className="min-h-screen bg-paper">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between px-5 py-5 sm:px-8">
        <Link href="/" aria-label="DineGrowth OS home">
          <BrandMark />
        </Link>
        <span className="text-[13px] text-muted">Signed in as {user.email}</span>
      </header>
      <main className="mx-auto w-full max-w-5xl px-5 pb-16 pt-4 sm:px-8">
        <div className="mb-7 max-w-2xl">
          <p className="eyebrow mb-3">3-minute setup</p>
          <h1 className="text-balance text-[34px] leading-[1.05] sm:text-[40px]">
            Let&apos;s get your menu page live.
          </h1>
          <p className="mt-3 text-pretty text-[15px] text-muted">
            You&apos;ll have a public page, QR-ready link and booking rules in minutes. You can change
            every detail later.
          </p>
        </div>
        <OnboardingWizard ownerEmail={user.email} />
      </main>
    </div>
  )
}
