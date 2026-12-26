import { headers } from 'next/headers'
import { and, asc, eq, inArray } from 'drizzle-orm'
import { PageHeader } from '@/components/ui/brand'
import { PortalAccessButton } from '@/components/dashboard/portal-access-drawer'
import { KitchenPortal } from '@/components/dashboard/kitchen-portal'
import { db } from '@/lib/db'
import { menuCategories, menuItems, restaurantMembers, users } from '@/lib/db/schema'
import { requireContext } from '@/lib/auth/context'
import { can } from '@/lib/permissions'
import { listLivePortalData } from '@/lib/services/orders'
import { resolveOrderConfig } from '@/lib/branding'
import { resolveAppUrl } from '@/lib/urls'

export const metadata = { title: 'Kitchen Display (KDS)' }
export const dynamic = 'force-dynamic'

export default async function KitchenPage() {
  const context = await requireContext('kitchen:read')
  const config = resolveOrderConfig(context.restaurant.orderConfig)
  const appUrl = resolveAppUrl(await headers())
  const canConfigure = can(context.role, 'team:manage') || can(context.role, 'settings:write')

  const [portalData, stockRows, staffRows] = await Promise.all([
    listLivePortalData(context.restaurant.id),
    db
      .select({
        id: menuItems.id,
        name: menuItems.name,
        isAvailable: menuItems.isAvailable,
        categoryName: menuCategories.name,
      })
      .from(menuItems)
      .innerJoin(menuCategories, eq(menuCategories.id, menuItems.categoryId))
      .where(eq(menuItems.restaurantId, context.restaurant.id))
      .orderBy(asc(menuCategories.sortOrder), asc(menuItems.sortOrder)),
    db
      .select({
        id: restaurantMembers.id,
        name: users.name,
        email: users.email,
        role: restaurantMembers.role,
      })
      .from(restaurantMembers)
      .innerJoin(users, eq(users.id, restaurantMembers.userId))
      .where(
        and(
          eq(restaurantMembers.restaurantId, context.restaurant.id),
          inArray(restaurantMembers.role, ['owner', 'manager', 'kitchen']),
        ),
      ),
  ])

  return (
    <div className="grid gap-6">
      <PageHeader
        eyebrow="Kitchen Display System"
        title="Live kitchen tickets"
        description="The ticket bell rings continuously when a waiter approves an order until you tap Start preparing."
        actions={
          canConfigure ? (
            <PortalAccessButton
              portalName="Kitchen KDS"
              portalUrl={`${appUrl}/dashboard/kitchen`}
              roleLabel="Kitchen"
              members={staffRows}
            />
          ) : undefined
        }
      />
      <KitchenPortal
        initialVersion={portalData.version}
        initialOrders={portalData.orders}
        initialStock={stockRows}
        soundDefault={config.soundAlerts}
      />
    </div>
  )
}
