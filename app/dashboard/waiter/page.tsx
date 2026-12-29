import Link from 'next/link'
import { headers } from 'next/headers'
import { and, asc, eq, inArray } from 'drizzle-orm'
import { BookOpen } from 'lucide-react'
import { PageHeader } from '@/components/ui/brand'
import { TablePinBadge } from '@/components/dashboard/table-pin-badge'
import { PortalAccessButton } from '@/components/dashboard/portal-access-drawer'
import { WaiterPortal } from '@/components/dashboard/waiter-portal'
import { db } from '@/lib/db'
import { menuCategories, menuItems, restaurantMembers, users } from '@/lib/db/schema'
import { requireContext } from '@/lib/auth/context'
import { can } from '@/lib/permissions'
import { listLivePortalData } from '@/lib/services/orders'
import { getMyActiveShift } from '@/lib/services/shifts'
import { getCurrentTablePin } from '@/lib/table-pin'
import { resolveOrderConfig } from '@/lib/branding'
import { resolveAppUrl } from '@/lib/urls'

export const metadata = { title: 'Waiter Portal' }
export const dynamic = 'force-dynamic'

export default async function WaiterPage() {
  const context = await requireContext('orders:read')
  const config = resolveOrderConfig(context.restaurant.orderConfig)
  const tablePin = getCurrentTablePin(context.restaurant.id)
  const appUrl = resolveAppUrl(await headers())
  const canConfigure = can(context.role, 'team:manage') || can(context.role, 'settings:write')

  const [portalData, menuRows, staffRows, myShift] = await Promise.all([
    listLivePortalData(context.restaurant.id),
    db
      .select({
        id: menuItems.id,
        name: menuItems.name,
        priceInr: menuItems.priceInr,
        diet: menuItems.diet,
        isAvailable: menuItems.isAvailable,
        categoryName: menuCategories.name,
        modifierGroups: menuItems.modifierGroups,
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
          inArray(restaurantMembers.role, ['owner', 'manager', 'waiter']),
        ),
      ),
    getMyActiveShift(context.restaurant.id, context.user.id),
  ])

  return (
    <div className="grid gap-4">
      <PageHeader
        eyebrow="Waiter Portal"
        title="Verify orders & run the floor"
        description="Live urgent queue, table pings, and simple floor view."
        actions={
          <>
            <TablePinBadge pin={tablePin.pin} minutesRemaining={tablePin.minutesRemaining} />
            {context.role === 'owner' || context.role === 'manager' ? (
              <Link href="/dashboard/floor" className="dg-btn dg-btn-outline dg-btn-sm">
                Spatial Floor
              </Link>
            ) : null}
            <Link href="/dashboard/manual?role=waiter" className="dg-btn dg-btn-outline dg-btn-sm">
              <BookOpen className="size-3.5" aria-hidden="true" />
              Guide
            </Link>
            {canConfigure ? (
              <PortalAccessButton
                portalName="Waiter Portal"
                portalUrl={`${appUrl}/dashboard/waiter`}
                roleLabel="Waiter"
                members={staffRows}
              />
            ) : null}
          </>
        }
      />
      <WaiterPortal
        initialVersion={portalData.version}
        initialOrders={portalData.orders}
        initialSessions={portalData.activeSessions}
        initialRequests={portalData.serviceRequests}
        initialTables={portalData.tables}
        menuItems={menuRows}
        initialShift={myShift}
        soundDefault={config.soundAlerts}
      />
    </div>
  )
}
