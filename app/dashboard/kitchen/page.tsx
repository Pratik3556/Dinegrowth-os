import { asc, eq } from 'drizzle-orm'
import { PageHeader } from '@/components/ui/brand'
import { KitchenPortal } from '@/components/dashboard/kitchen-portal'
import { db } from '@/lib/db'
import { menuCategories, menuItems } from '@/lib/db/schema'
import { requireContext } from '@/lib/auth/context'
import { listLivePortalData } from '@/lib/services/orders'
import { resolveOrderConfig } from '@/lib/branding'

export const metadata = { title: 'Kitchen Display (KDS)' }
export const dynamic = 'force-dynamic'

export default async function KitchenPage() {
  const context = await requireContext('kitchen:read')
  const config = resolveOrderConfig(context.restaurant.orderConfig)

  const [portalData, stockRows] = await Promise.all([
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
  ])

  return (
    <div className="grid gap-6">
      <PageHeader
        eyebrow="Kitchen Display System"
        title="Live kitchen tickets"
        description="Filter by station, tick off dishes as you plate, mark orders ready for pickup, and 86 sold-out items instantly."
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
