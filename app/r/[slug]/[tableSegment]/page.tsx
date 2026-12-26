import { cookies } from 'next/headers'
import { and, asc, eq } from 'drizzle-orm'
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
  searchParams,
}: {
  params: Promise<{ slug: string; tableSegment: string }>
  searchParams: Promise<{ table?: string }>
}) {
  const { slug, tableSegment } = await params
  const query = await searchParams
  const queryTable = query.table?.trim().slice(0, 24) || ''
  const isGeneralDine = tableSegment === 'dine'
  if (!isGeneralDine && !tableSegment.startsWith('dine-')) notFound()
  const uniqueCode = isGeneralDine ? '' : tableSegment.slice('dine-'.length).trim()
  if (!isGeneralDine && !uniqueCode) notFound()

  // Pure in-memory demo QR flow (/r/dinegrowth-example/dine or /r/dinegrowth-example/dine-DEMO1)
  if (isDemoSlug(slug)) {
    const demoTableList = Object.values(DEMO_TABLES).map((t) => ({ label: t.label, zone: t.zone }))
    const demoTable = isGeneralDine
      ? queryTable
        ? { label: queryTable, zone: 'Dine-in', qrCode: 'dine' }
        : null
      : (DEMO_TABLES[uniqueCode.toUpperCase()] ?? {
          label: 'T1',
          zone: 'Main Dining',
          qrCode: uniqueCode.toUpperCase(),
        })
    const needsTablePicker = isGeneralDine && !queryTable
    const jar = await cookies()
    const proof = verifyTablePinProof(jar.get(tablePinCookieName(DEMO_RESTAURANT_ID))?.value, DEMO_RESTAURANT_ID)
    const themeVars = brandingCssVars(DEMO_BRANDING)

    return (
      <div style={themeVars as React.CSSProperties}>
        <DineInTableExperience
          restaurant={DEMO_RESTAURANT_VIEW}
          categories={DEMO_CATEGORIES}
          tableLabel={demoTable?.label ?? ''}
          tableZone={demoTable?.zone ?? ''}
          tableCode={demoTable?.qrCode ?? 'DEMO1'}
          tableSelectable={needsTablePicker}
          availableTables={needsTablePicker ? demoTableList : []}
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

  const [categories, jar, activeTables] = await Promise.all([
    getPublicMenu(restaurant.id),
    cookies(),
    db
      .select({ label: restaurantTables.label, zone: restaurantTables.zone, qrCode: restaurantTables.qrCode })
      .from(restaurantTables)
      .where(and(eq(restaurantTables.restaurantId, restaurant.id), eq(restaurantTables.isActive, true)))
      .orderBy(asc(restaurantTables.zone), asc(restaurantTables.label)),
  ])

  const matchedQueryTable =
    isGeneralDine && queryTable
      ? activeTables.find((t) => t.label.toLowerCase() === queryTable.toLowerCase()) ?? {
          label: queryTable,
          zone: 'Dine-in',
          qrCode: 'dine',
        }
      : null
  const lockedTable = isGeneralDine
    ? matchedQueryTable
    : activeTables.find((t) => t.qrCode === uniqueCode) ?? null
  if (!isGeneralDine && !lockedTable) notFound()
  const needsTablePicker = isGeneralDine && !lockedTable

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
        tableLabel={lockedTable?.label ?? ''}
        tableZone={lockedTable?.zone ?? ''}
        tableCode={lockedTable?.qrCode ?? 'dine'}
        tableSelectable={needsTablePicker}
        availableTables={needsTablePicker ? activeTables.map((t) => ({ label: t.label, zone: t.zone })) : []}
        initialPinVerified={proof.valid}
        orderFlow={orderConfig.orderFlow}
        gstPercent={orderConfig.gstPercent}
        serviceChargePercent={orderConfig.serviceChargePercent}
        primaryColor={branding.primaryColor}
      />
    </div>
  )
}
