import Link from 'next/link'
import { headers } from 'next/headers'
import { ClipboardCheck } from 'lucide-react'
import { PageHeader } from '@/components/ui/brand'
import { OwnerFloorMap } from '@/components/dashboard/owner-floor-map'
import { TableFloorMap } from '@/components/dashboard/table-floor-map'
import { requireContext } from '@/lib/auth/context'
import { listLivePortalData } from '@/lib/services/orders'
import { countActiveFloorStaff } from '@/lib/services/shifts'
import { resolveAppUrl } from '@/lib/urls'

export const metadata = { title: 'Floor Map' }
export const dynamic = 'force-dynamic'

export default async function FloorMapPage() {
  const context = await requireContext('orders:read')
  const { restaurant, role } = context
  const isOwner = role === 'owner' || context.isAgencyView
  const canSpatial = isOwner || role === 'manager'
  const appUrl = resolveAppUrl(await headers())

  const [portalData, activeStaffCount] = await Promise.all([
    listLivePortalData(restaurant.id),
    countActiveFloorStaff(restaurant.id),
  ])

  return (
    <div className="grid gap-4">
      <PageHeader
        title={canSpatial ? 'Spatial Floor Command' : 'Live Floor Map'}
        description={
          canSpatial
            ? 'Real-time floor telemetry, drag-and-drop room layout, and live table inspector.'
            : 'Tap any occupied table to open its bill.'
        }
        actions={
          <Link href="/dashboard/waiter" className="dg-btn dg-btn-outline dg-btn-sm">
            <ClipboardCheck className="size-3.5" />
            Waiter Queue
          </Link>
        }
      />

      {canSpatial ? (
        <OwnerFloorMap
          restaurantSlug={restaurant.slug}
          appUrl={appUrl}
          initialVersion={portalData.version}
          initialTables={portalData.tables}
          initialSessions={portalData.activeSessions}
          initialOrders={portalData.orders}
          canEditLayout={canSpatial}
          staffCountOnline={activeStaffCount}
        />
      ) : (
        <TableFloorMap
          tables={portalData.tables}
          sessions={portalData.activeSessions}
          orders={portalData.orders}
        />
      )}
    </div>
  )
}
