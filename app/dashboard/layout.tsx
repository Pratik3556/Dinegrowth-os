import type { Metadata } from 'next'
import { eq } from 'drizzle-orm'
import { DashboardShell } from '@/components/dashboard/shell'
import { db } from '@/lib/db'
import { subscriptions } from '@/lib/db/schema'
import { requireContext } from '@/lib/auth/context'
import { NAV_ITEMS, ROLE_LABELS, can } from '@/lib/permissions'
import { getPlan } from '@/lib/billing'
import { brevoConfigured } from '@/lib/email/config'
import { whatsappIsConfigured } from '@/lib/whatsapp'

export const metadata: Metadata = {
  title: { default: 'Dashboard', template: '%s · DineGrowth OS' },
  robots: { index: false, follow: false },
}

export const dynamic = 'force-dynamic'

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const context = await requireContext()
  const [subscription] = await db
    .select({ plan: subscriptions.plan })
    .from(subscriptions)
    .where(eq(subscriptions.restaurantId, context.restaurant.id))
    .limit(1)

  const navItems = NAV_ITEMS.filter((item) => can(context.role, item.capability)).map(
    ({ href, label, group }) => ({ href, label, group }),
  )

  return (
    <DashboardShell
      navItems={navItems}
      roleLabel={ROLE_LABELS[context.role]}
      restaurant={{
        id: context.restaurant.id,
        name: context.restaurant.name,
        slug: context.restaurant.slug,
        locality: context.restaurant.locality,
        city: context.restaurant.city,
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
