import { cookies } from 'next/headers'
import { and, eq } from 'drizzle-orm'
import { notFound } from 'next/navigation'
import { DineInTableExperience } from '@/components/site/dinein-table-experience'
import { db } from '@/lib/db'
import { restaurantTables } from '@/lib/db/schema'
import {
  getPublicMenu,
  getPublicRestaurant,
  toRestaurantView,
} from '@/lib/services/public'
import { brandingCssVars, resolveBranding, resolveOrderConfig } from '@/lib/branding'
import {
  DEMO_BRANDING,
  DEMO_CATEGORIES,
  DEMO_ORDER_CONFIG,
  DEMO_RESTAURANT_ID,
  DEMO_RESTAURANT_VIEW,
  DEMO_TABLES,
  DEMO_TABLE_PIN,
  isDemoSlug,
} from '@/lib/demo-outlet'
import { tablePinCookieName, verifyTablePinProof } from '@/lib/table-pin'

export const dynamic = 'force-dynamic'

export default async function DineInTablePage({
  params,
}: {
  params: Promise<{ slug: string; tableSegment: string }>
}) {
  const { slug, tableSegment } = await params
  if (!tableSegment.startsWith('dine-')) notFound()
  const uniqueCode = tableSegment.slice('dine-'.length).trim()
  if (!uniqueCode) notFound()

  // Pure in-memory demo QR flow (/r/dinegrowth-example/dine-DEMO1)
  if (isDemoSlug(slug)) {
    const demoTable = DEMO_TABLES[uniqueCode.toUpperCase()] ?? {
      label: 'T1',
      zone: 'Main Dining',
      qrCode: uniqueCode.toUpperCase(),
    }
    const jar = await cookies()
    const proof = verifyTablePinProof(jar.get(tablePinCookieName(DEMO_RESTAURANT_ID))?.value, DEMO_RESTAURANT_ID)
    const themeVars = brandingCssVars(DEMO_BRANDING)

    return (
      <div style={themeVars as React.CSSProperties}>
        <DineInTableExperience
          restaurant={DEMO_RESTAURANT_VIEW}
          categories={DEMO_CATEGORIES}
          tableLabel={demoTable.label}
          tableZone={demoTable.zone}
          tableCode={demoTable.qrCode}
          initialPinVerified={proof.valid}
          orderFlow={DEMO_ORDER_CONFIG.orderFlow}
          gstPercent={DEMO_ORDER_CONFIG.gstPercent}
          serviceChargePercent={DEMO_ORDER_CONFIG.serviceChargePercent}
          primaryColor={DEMO_BRANDING.primaryColor}
          isDemo
          demoPin={DEMO_TABLE_PIN}
        />
      </div>
    )
  }

  const restaurant = await getPublicRestaurant(slug)
  if (!restaurant) notFound()

  const [table] = await db
    .select()
    .from(restaurantTables)
    .where(
      and(
        eq(restaurantTables.restaurantId, restaurant.id),
        eq(restaurantTables.qrCode, uniqueCode),
        eq(restaurantTables.isActive, true),
      ),
    )
    .limit(1)
  if (!table) notFound()

  const [categories, jar] = await Promise.all([
    getPublicMenu(restaurant.id),
    cookies(),
  ])

  const view = toRestaurantView(restaurant)
  const branding = resolveBranding(restaurant.branding)
  const orderConfig = resolveOrderConfig(restaurant.orderConfig)
  const themeVars = brandingCssVars(branding)
  const proof = verifyTablePinProof(jar.get(tablePinCookieName(restaurant.id))?.value, restaurant.id)

  return (
    <div style={themeVars as React.CSSProperties}>
      <DineInTableExperience
        restaurant={view}
        categories={categories}
        tableLabel={table.label}
        tableZone={table.zone}
        tableCode={table.qrCode}
        initialPinVerified={proof.valid}
        orderFlow={orderConfig.orderFlow}
        gstPercent={orderConfig.gstPercent}
        serviceChargePercent={orderConfig.serviceChargePercent}
        primaryColor={branding.primaryColor}
      />
    </div>
  )
}
