import Link from 'next/link'
import { headers } from 'next/headers'
import { ClipboardCheck } from 'lucide-react'
import { PageHeader } from '@/components/ui/brand'
import { OwnerFloorMap } from '@/components/dashboard/owner-floor-map'
import { TableFloorMap } from '@/components/dashboard/table-floor-map'
import { requireContext } from '@/lib/auth/context'
import { getThemePreset, resolveBranding } from '@/lib/branding'
import { resolveFloorScene } from '@/lib/floor-scene'
import { listLivePortalData } from '@/lib/services/orders'
import { countActiveFloorStaff } from '@/lib/services/shifts'
import { resolveAppUrl } from '@/lib/urls'

export const metadata = { title: 'Floor Plan' }
export const dynamic = 'force-dynamic'

export default async function FloorMapPage() {
  const context = await requireContext('orders:read')
  const { restaurant, role } = context
  const isOwner = role === 'owner' || context.isAgencyView
  const canSpatial = isOwner || role === 'manager'
  const appUrl = resolveAppUrl(await headers())
  const branding = resolveBranding(restaurant.branding)
  const theme = getThemePreset(branding.themeId)

  const [portalData, activeStaffCount] = await Promise.all([
    listLivePortalData(restaurant.id),
    countActiveFloorStaff(restaurant.id),
  ])

  const tableZones = Array.from(new Set(portalData.tables.map((t) => t.zone)))
  const initialScene = resolveFloorScene(branding.floorScene, tableZones)

  return (
    <div className="grid gap-4">
      <PageHeader
        title={canSpatial ? '3D Floor Plan' : 'Live Floor Map'}
        description={
          canSpatial
            ? 'Orbit 360°, create zones like Terrace or Garden, place trees, fountains & bridges, and manage live tables.'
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
          initialScene={initialScene}
          initialSessions={portalData.activeSessions}
          initialOrders={portalData.orders}
          canEditLayout={canSpatial}
          staffCountOnline={activeStaffCount}
          theme={{
            primary: branding.primaryColor,
            paper: theme.paper,
            surface: theme.surface,
            ink: theme.ink,
            muted: theme.muted,
            line: theme.line,
          }}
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
