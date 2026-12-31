import Link from 'next/link'
import { headers } from 'next/headers'
import { asc, eq } from 'drizzle-orm'
import { ClipboardCheck } from 'lucide-react'
import { PageHeader } from '@/components/ui/brand'
import { OwnerFloorMap } from '@/components/dashboard/owner-floor-map'
import { TableFloorMap } from '@/components/dashboard/table-floor-map'
import { db } from '@/lib/db'
import { menuCategories, menuItems } from '@/lib/db/schema'
import { requireContext } from '@/lib/auth/context'
import { getThemePreset, resolveBranding, resolveOrderConfig } from '@/lib/branding'
import { resolveFloorScene } from '@/lib/floor-scene'
import { istDateString } from '@/lib/format'
import { listLivePortalData } from '@/lib/services/orders'
import { countActiveFloorStaff, getMyActiveShift } from '@/lib/services/shifts'
import { getCurrentTablePin } from '@/lib/table-pin'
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
  const orderConfig = resolveOrderConfig(restaurant.orderConfig)
  const tablePin = getCurrentTablePin(restaurant.id)

  const [portalData, activeStaffCount, menuRows, myShift] = await Promise.all([
    listLivePortalData(restaurant.id),
    countActiveFloorStaff(restaurant.id),
    canSpatial
      ? db
          .select({
            id: menuItems.id,
            name: menuItems.name,
            priceInr: menuItems.priceInr,
            diet: menuItems.diet,
            isAvailable: menuItems.isAvailable,
            dailyStock: menuItems.dailyStock,
            stockRemaining: menuItems.stockRemaining,
            stockResetDate: menuItems.stockResetDate,
            categoryName: menuCategories.name,
            modifierGroups: menuItems.modifierGroups,
          })
          .from(menuItems)
          .innerJoin(menuCategories, eq(menuCategories.id, menuItems.categoryId))
          .where(eq(menuItems.restaurantId, restaurant.id))
          .orderBy(asc(menuCategories.sortOrder), asc(menuItems.sortOrder))
      : Promise.resolve([]),
    canSpatial ? getMyActiveShift(restaurant.id, context.user.id) : Promise.resolve(null),
  ])

  const todayIst = istDateString()
  const floorMenuItems = menuRows.map((m) => ({
    id: m.id,
    name: m.name,
    priceInr: m.priceInr,
    diet: m.diet,
    isAvailable: m.isAvailable,
    categoryName: m.categoryName,
    modifierGroups: m.modifierGroups,
    dailyStock: m.dailyStock,
    stockRemaining:
      m.dailyStock !== null && m.dailyStock > 0
        ? m.stockResetDate === todayIst
          ? (m.stockRemaining ?? m.dailyStock)
          : m.dailyStock
        : null,
  }))

  const tableZones = Array.from(new Set(portalData.tables.map((t) => t.zone)))
  const initialScene = resolveFloorScene(branding.floorScene, tableZones)

  return (
    <div className="grid gap-4">
      <PageHeader
        title={canSpatial ? '3D Floor Plan' : 'Live Floor Map'}
        description={
          canSpatial
            ? 'Orbit 360°, manage live orders, kitchen prep, bills & QR modes — open Fullscreen for end-to-end floor command.'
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
          initialRequests={portalData.serviceRequests}
          menuItems={floorMenuItems}
          tablePin={tablePin}
          initialShift={myShift}
          userRole={role}
          soundDefault={orderConfig.soundAlerts}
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
