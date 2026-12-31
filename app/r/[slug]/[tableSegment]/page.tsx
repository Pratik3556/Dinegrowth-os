import { cookies } from 'next/headers'
import { and, asc, desc, eq, inArray } from 'drizzle-orm'
import { notFound, redirect } from 'next/navigation'
import {
  DineInTableExperience,
  type InitialActiveTableSession,
} from '@/components/site/dinein-table-experience'
import { db } from '@/lib/db'
import { orderItems, orders, restaurantTables, tableSessions } from '@/lib/db/schema'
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
import {
  tableOrderHistoryCookieName,
  tablePinCookieName,
  verifyTableOrderHistory,
  verifyTablePinProof,
} from '@/lib/table-pin'
import { readTableQrStateMap, resolveTableQrMode } from '@/lib/table-qr-mode'
import { readPaymentConfig, toPublicPaymentConfig } from '@/lib/upi'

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

  const proof = verifyTablePinProof(jar.get(tablePinCookieName(restaurant.id))?.value, restaurant.id)
  let initialActiveSession: InitialActiveTableSession | null = null
  let initialQrMode: 'ordering' | 'payment' | 'review' = 'ordering'

  // For a specific table QR, check active session AND 5-minute post-payment review window!
  if (lockedTable) {
    const [openSessionRows, lastClosedRows] = await Promise.all([
      db
        .select()
        .from(tableSessions)
        .where(
          and(
            eq(tableSessions.restaurantId, restaurant.id),
            eq(tableSessions.tableLabel, lockedTable.label),
            inArray(tableSessions.status, ['open', 'bill_requested']),
          ),
        )
        .orderBy(desc(tableSessions.openedAt))
        .limit(1),
      db
        .select({ closedAt: tableSessions.closedAt })
        .from(tableSessions)
        .where(
          and(
            eq(tableSessions.restaurantId, restaurant.id),
            eq(tableSessions.tableLabel, lockedTable.label),
            eq(tableSessions.status, 'closed'),
          ),
        )
        .orderBy(desc(tableSessions.closedAt))
        .limit(1),
    ])

    const openSession = openSessionRows[0] ?? null
    const lastClosedAtMs = lastClosedRows[0]?.closedAt?.getTime() ?? null
    const qrOverrides = readTableQrStateMap(restaurant.branding)
    const qrResolution = resolveTableQrMode({
      hasActiveSession: Boolean(openSession),
      activeSessionId: openSession?.id ?? null,
      lastClosedAtMs,
      override: qrOverrides[lockedTable.qrCode] ?? null,
    })
    initialQrMode = qrResolution.mode

    // Redirect straight to the restaurant review portal during the 5-min post-payment window
    // (or when staff manually switched a free table QR to Review mode).
    if (qrResolution.mode === 'review') {
      redirect(`/r/${slug}/review?t=${encodeURIComponent(lockedTable.qrCode)}`)
    }

    // Hydrate the SAME guest & full order history for this open table ONLY after PIN verification
    // (never leaks another guest's phone number to an unverified scanner).
    if (openSession && proof.valid) {
      const sessOrders = await db
        .select()
        .from(orders)
        .where(and(eq(orders.sessionId, openSession.id), eq(orders.restaurantId, restaurant.id)))
        .orderBy(desc(orders.createdAt))

      const orderIds = sessOrders.map((o) => o.id)
      const itemsRows =
        orderIds.length > 0
          ? await db
              .select()
              .from(orderItems)
              .where(and(eq(orderItems.restaurantId, restaurant.id), inArray(orderItems.orderId, orderIds)))
          : []

      const itemsByOrder = new Map<string, typeof itemsRows>()
      for (const row of itemsRows) {
        const list = itemsByOrder.get(row.orderId) ?? []
        list.push(row)
        itemsByOrder.set(row.orderId, list)
      }

      const billTotalInr = sessOrders
        .filter((o) => o.status !== 'cancelled')
        .reduce((sum, o) => sum + o.totalInr, 0)

      const ownedOrderNumbers = new Set(
        verifyTableOrderHistory(
          jar.get(tableOrderHistoryCookieName(restaurant.id))?.value,
          restaurant.id,
        ),
      )
      const isSameDevice = sessOrders.some((o) => ownedOrderNumbers.has(o.orderNumber))

      initialActiveSession = {
        sessionId: openSession.id,
        tableLabel: openSession.tableLabel,
        guestName: isSameDevice ? (openSession.guestName ?? '') : '',
        guestPhone: isSameDevice ? (openSession.guestPhone ?? '') : '',
        sessionStatus: openSession.status,
        billTotalInr,
        orders: sessOrders.map((o) => ({
          orderNumber: o.orderNumber,
          tableLabel: o.tableLabel,
          status: o.status,
          cancelledReason: o.cancelledReason ?? null,
          sessionStatus: openSession.status,
          totalInr: o.totalInr,
          billTotalInr,
          items: (itemsByOrder.get(o.id) ?? []).map((it) => ({
            name: it.nameSnapshot,
            quantity: it.quantity,
            isJain: it.isJain,
            selectedModifiers: it.selectedModifiers ?? [],
          })),
        })),
      }
    }
  }

  const view = toRestaurantView(restaurant)
  const branding = resolveBranding(restaurant.branding)
  const orderConfig = resolveOrderConfig(restaurant.orderConfig)
  const themeVars = brandingCssVars(branding)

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
        initialActiveSession={initialActiveSession}
        orderFlow={orderConfig.orderFlow}
        gstPercent={orderConfig.gstPercent}
        serviceChargePercent={orderConfig.serviceChargePercent}
        primaryColor={branding.primaryColor}
        paymentConfig={toPublicPaymentConfig(readPaymentConfig(restaurant.branding), restaurant.name)}
        initialQrMode={initialQrMode}
      />
    </div>
  )
}
