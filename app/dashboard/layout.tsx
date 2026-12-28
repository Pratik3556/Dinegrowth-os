import type { Metadata } from 'next'
import { eq } from 'drizzle-orm'
import { DashboardShell } from '@/components/dashboard/shell'
import { MandatoryProfileGate } from '@/components/dashboard/mandatory-profile-gate'
import { db } from '@/lib/db'
import { subscriptions } from '@/lib/db/schema'
import { requireContext } from '@/lib/auth/context'
import { NAV_ITEMS, ROLE_LABELS, can } from '@/lib/permissions'
import { getPlan } from '@/lib/billing'
import { resolveOrderConfig } from '@/lib/branding'
import { getAgencySettings } from '@/lib/agency/auth'
import { listSwitcherAccounts } from '@/lib/agency/switcher'

export const metadata: Metadata = {
  title: { default: 'Dashboard', template: '%s · DineGrowth' },
  robots: { index: false, follow: false },
}

export const dynamic = 'force-dynamic'

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const context = await requireContext()
  const { restaurant, role } = context

  // Suspended by administrator: block dashboard access for clients (agency owner can still inspect).
  if (restaurant.accountStatus === 'suspended' && !context.isAgencyView) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-paper p-6">
        <div className="dg-card max-w-md p-8 text-center">
          <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-red">Account paused</p>
          <h1 className="mt-2 font-display text-[30px] leading-tight text-ink">{restaurant.name}</h1>
          <p className="mt-3 text-[14px] leading-relaxed text-muted">
            Access to this outlet is temporarily paused. Please reach out to{' '}
            <a href="mailto:hello@dinegrowth.in" className="font-semibold text-red underline underline-offset-4">
              hello@dinegrowth.in
            </a>{' '}
            to reactivate your account.
          </p>
        </div>
      </div>
    )
  }

  // Mandatory profile completion gate: bypassed when viewing from Agency Control Center.
  const needsProfileCompletion =
    !context.isAgencyView &&
    role === 'owner' &&
    restaurant.slug !== 'dinegrowth-example' &&
    (!restaurant.logoUrl || !restaurant.coverImageUrl)

  if (needsProfileCompletion) {
    return (
      <MandatoryProfileGate
        restaurantName={restaurant.name}
        initialLogoUrl={restaurant.logoUrl ?? ''}
        initialCoverUrl={restaurant.coverImageUrl ?? ''}
      />
    )
  }

  const orderConfig = resolveOrderConfig(restaurant.orderConfig)
  const [subscription] = await db
    .select({ plan: subscriptions.plan })
    .from(subscriptions)
    .where(eq(subscriptions.restaurantId, restaurant.id))
    .limit(1)

  const navItems = NAV_ITEMS.filter((item) => {
    if (!can(role, item.capability)) return false
    if (item.featureFlag === 'bookings' && !orderConfig.enableTableBookings) return false
    if (item.featureFlag === 'waiter' && (!orderConfig.enableDineInOrdering || !orderConfig.enableWaiterPortal)) return false
    if (item.featureFlag === 'kitchen' && (!orderConfig.enableDineInOrdering || !orderConfig.enableKitchenPortal)) return false
    if (item.featureFlag === 'vouchers' && !orderConfig.enableVouchers) return false
    return true
  }).map(({ href, label, group }) => ({ href, label, group }))

  const agencyViewData = context.isAgencyView
    ? await Promise.all([getAgencySettings(), listSwitcherAccounts()]).then(
        ([settings, accounts]) => ({
          agencyName: settings.agencyName,
          accounts,
        }),
      )
    : undefined

  return (
    <DashboardShell
      navItems={navItems}
      roleLabel={context.isAgencyView ? 'Agency' : ROLE_LABELS[role]}
      restaurant={{
        id: restaurant.id,
        name: restaurant.name,
        slug: restaurant.slug,
        locality: restaurant.locality,
        city: restaurant.city,
        logoUrl: restaurant.logoUrl,
        planName: getPlan(subscription?.plan ?? 'digital_setup').name,
      }}
      memberships={context.memberships.map((m) => ({
        id: m.restaurant.id,
        label: `${m.restaurant.name} · ${m.restaurant.locality ?? m.restaurant.city}`,
      }))}
      userEmail={context.agencyAdmin?.email ?? context.user.email}
      userName={context.agencyAdmin?.name ?? context.user.name}
      agencyView={agencyViewData}
    >
      {children}
    </DashboardShell>
  )
}
