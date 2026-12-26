import { asc, eq } from 'drizzle-orm'
import { PageHeader } from '@/components/ui/brand'
import { WaiterPortal } from '@/components/dashboard/waiter-portal'
import { db } from '@/lib/db'
import { menuCategories, menuItems } from '@/lib/db/schema'
import { requireContext } from '@/lib/auth/context'
import { listLivePortalData } from '@/lib/services/orders'
import { resolveOrderConfig } from '@/lib/branding'

export const metadata = { title: 'Waiter Portal' }
export const dynamic = 'force-dynamic'

export default async function WaiterPage() {
  const context = await requireContext('orders:read')
  const config = resolveOrderConfig(context.restaurant.orderConfig)

  const [portalData, menuRows] = await Promise.all([
    listLivePortalData(context.restaurant.id),
    db
      .select({
        id: menuItems.id,
        name: menuItems.name,
        priceInr: menuItems.priceInr,
        diet: menuItems.diet,
        isAvailable: menuItems.isAvailable,
        categoryName: menuCategories.name,
      })
      .from(menuItems)
      .innerJoin(menuCategories, eq(menuCategories.id, menuItems.categoryId))
      .where(eq(menuItems.restaurantId, context.restaurant.id))
      .orderBy(asc(menuCategories.sortOrder), asc(menuItems.sortOrder)),
  ])

  return (
    <div className="grid gap-6">
      <PageHeader
        eyebrow="Waiter Portal"
        title="Verify orders & run the floor"
        description="Approve incoming QR orders before they fire to the kitchen, resolve table pings, punch walk-in orders, and serve ready tickets."
      />
      <WaiterPortal
        initialVersion={portalData.version}
        initialOrders={portalData.orders}
        initialRequests={portalData.serviceRequests}
        initialTables={portalData.tables}
        menuItems={menuRows}
        soundDefault={config.soundAlerts}
      />
    </div>
  )
}
