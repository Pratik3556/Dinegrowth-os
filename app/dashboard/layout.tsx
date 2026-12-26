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
import { brevoConfigured } from '@/lib/email/config'
import { whatsappIsConfigured } from '@/lib/whatsapp'

export const metadata: Metadata = {
  title: { default: 'Dashboard', template: '%s · DineGrowth' },
  robots: { index: false, follow: false },
}

export const dynamic = 'force-dynamic'

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const context = await requireContext()
  const { restaurant, role } = context

  // Mandatory profile completion gate: logo & cover photo must be uploaded before unlocking dashboard
  const needsProfileCompletion =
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

  return (
    <DashboardShell
      navItems={navItems}
      roleLabel={ROLE_LABELS[role]}
      restaurant={{
        id: restaurant.id,
        name: restaurant.name,
        slug: restaurant.slug,
        locality: restaurant.locality,
        city: restaurant.city,
        planName: getPlan(subscription?.plan ?? 'digital_setup').name,
      }}
      memberships={context.memberships.map((m) => ({
        id: m.restaurant.id,
        label: `${m.restaurant.name} · ${m.restaurant.locality ?? m.restaurant.city}`,
      }))}
      userEmail={context.user.email}
      userName={context.user.name}
      sandboxMode={!brevoConfigured() || !whatsappIsConfigured()}
    >
      {children}
    </DashboardShell>
  )
}
