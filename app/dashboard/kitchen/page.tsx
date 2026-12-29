import Link from 'next/link'
import { headers } from 'next/headers'
import { and, asc, eq, inArray } from 'drizzle-orm'
import { BookOpen } from 'lucide-react'
import { PageHeader } from '@/components/ui/brand'
import { PortalAccessButton } from '@/components/dashboard/portal-access-drawer'
import { KitchenPortal } from '@/components/dashboard/kitchen-portal'
import { db } from '@/lib/db'
import { menuCategories, menuItems, restaurantMembers, users } from '@/lib/db/schema'
import { requireContext } from '@/lib/auth/context'
import { can } from '@/lib/permissions'
import { listLivePortalData } from '@/lib/services/orders'
import { getMyActiveShift } from '@/lib/services/shifts'
import { resolveOrderConfig } from '@/lib/branding'
import { istDateString } from '@/lib/format'
import { resolveAppUrl } from '@/lib/urls'

export const metadata = { title: 'Kitchen Display (KDS)' }
export const dynamic = 'force-dynamic'

export default async function KitchenPage() {
  const context = await requireContext('kitchen:read')
  const config = resolveOrderConfig(context.restaurant.orderConfig)
  const appUrl = resolveAppUrl(await headers())
  const canConfigure = can(context.role, 'team:manage') || can(context.role, 'settings:write')

  const [portalData, stockRows, staffRows, myShift] = await Promise.all([
    listLivePortalData(context.restaurant.id),
    db
      .select({
        id: menuItems.id,
        name: menuItems.name,
        isAvailable: menuItems.isAvailable,
        dailyStock: menuItems.dailyStock,
        stockRemaining: menuItems.stockRemaining,
        stockResetDate: menuItems.stockResetDate,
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
    getMyActiveShift(context.restaurant.id, context.user.id),
  ])

  return (
    <div className="grid gap-4">
      <PageHeader
        eyebrow="Kitchen Display System"
        title="Live kitchen tickets"
        description="The ticket bell rings continuously when a waiter approves an order until you tap Start preparing."
        actions={
          <>
            <Link href="/dashboard/manual?role=kitchen" className="dg-btn dg-btn-outline dg-btn-sm">
              <BookOpen className="size-4" aria-hidden="true" />
              Guide
            </Link>
            {canConfigure ? (
              <PortalAccessButton
                portalName="Kitchen KDS"
                portalUrl={`${appUrl}/dashboard/kitchen`}
                roleLabel="Kitchen"
                members={staffRows}
              />
            ) : null}
          </>
        }
      />
      <KitchenPortal
        initialVersion={portalData.version}
        initialOrders={portalData.orders}
        initialStock={(() => {
          const todayIst = istDateString()
          return stockRows.map((s) => ({
            id: s.id,
            name: s.name,
            categoryName: s.categoryName,
            dailyStock: s.dailyStock,
            stockRemaining:
              s.dailyStock !== null && s.dailyStock > 0
                ? s.stockResetDate === todayIst
                  ? (s.stockRemaining ?? s.dailyStock)
                  : s.dailyStock
                : null,
            isAvailable: s.isAvailable,
          }))
        })()}
        initialShift={myShift}
        soundDefault={config.soundAlerts}
      />
    </div>
  )
}
