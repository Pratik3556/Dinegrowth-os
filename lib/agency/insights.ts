import { desc, eq, gte, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import {
  agencyAdmins,
  agencySessions,
  menuItems,
  messageLogs,
  orders,
  restaurantMembers,
  restaurants,
  restaurantTables,
  users,
} from '@/lib/db/schema'
import { resolveOrderConfig } from '@/lib/branding'
import { addDaysToDateString, istDateString } from '@/lib/format'
import { HOT_LOG_LIMIT, isSheetArchiveConfigured } from './sheet-archive'

function toIstDay(d: Date): string {
  return new Date(d.getTime() + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10)
}

export async function getAgencyAnalytics() {
  const today = istDateString()
  const thirtyDaysAgo = new Date(Date.now() - 30 * 86_400_000)

  const [allRestaurants, allOwners, recentOrders, menuCounts, tableCounts, orderCountsAll] =
    await Promise.all([
      db.select().from(restaurants),
      db
        .select({
          restaurantId: restaurantMembers.restaurantId,
          emailVerifiedAt: users.emailVerifiedAt,
        })
        .from(restaurantMembers)
        .innerJoin(users, eq(users.id, restaurantMembers.userId))
        .where(eq(restaurantMembers.role, 'owner')),
      db
        .select({
          restaurantId: orders.restaurantId,
          status: orders.status,
          totalInr: orders.totalInr,
          createdAt: orders.createdAt,
        })
        .from(orders)
        .where(gte(orders.createdAt, thirtyDaysAgo)),
      db
        .select({ restaurantId: menuItems.restaurantId, cnt: sql<number>`count(*)::int` })
        .from(menuItems)
        .groupBy(menuItems.restaurantId),
      db
        .select({ restaurantId: restaurantTables.restaurantId, cnt: sql<number>`count(*)::int` })
        .from(restaurantTables)
        .where(eq(restaurantTables.isActive, true))
        .groupBy(restaurantTables.restaurantId),
      db
        .select({ restaurantId: orders.restaurantId, cnt: sql<number>`count(*)::int` })
        .from(orders)
        .groupBy(orders.restaurantId),
    ])

  const verifiedSet = new Set(
    allOwners.filter((o) => Boolean(o.emailVerifiedAt)).map((o) => o.restaurantId),
  )
  const menuSet = new Set(menuCounts.filter((m) => m.cnt > 0).map((m) => m.restaurantId))
  const tableSet = new Set(tableCounts.filter((t) => t.cnt > 0).map((t) => t.restaurantId))
  const hasOrderSet = new Set(orderCountsAll.filter((o) => o.cnt > 0).map((o) => o.restaurantId))

  const total = allRestaurants.length
  const funnel = [
    { label: 'Created', count: total },
    { label: 'Owner OTP verified', count: allRestaurants.filter((r) => verifiedSet.has(r.id)).length },
    {
      label: 'Logo & cover uploaded',
      count: allRestaurants.filter((r) => Boolean(r.logoUrl && r.coverImageUrl)).length,
    },
    {
      label: 'Menu & tables ready',
      count: allRestaurants.filter((r) => menuSet.has(r.id) && tableSet.has(r.id)).length,
    },
    { label: 'First order received', count: allRestaurants.filter((r) => hasOrderSet.has(r.id)).length },
  ]

  const featureCounts = {
    enableTableBookings: 0,
    enableDineInOrdering: 0,
    enableWaiterPortal: 0,
    enableKitchenPortal: 0,
    enableVouchers: 0,
    enablePrivateDining: 0,
  }
  for (const r of allRestaurants) {
    const cfg = resolveOrderConfig(r.orderConfig)
    if (cfg.enableTableBookings) featureCounts.enableTableBookings += 1
    if (cfg.enableDineInOrdering) featureCounts.enableDineInOrdering += 1
    if (cfg.enableWaiterPortal) featureCounts.enableWaiterPortal += 1
    if (cfg.enableKitchenPortal) featureCounts.enableKitchenPortal += 1
    if (cfg.enableVouchers) featureCounts.enableVouchers += 1
    if (cfg.enablePrivateDining) featureCounts.enablePrivateDining += 1
  }

  const adoption = [
    { label: 'Dine-in QR ordering', count: featureCounts.enableDineInOrdering },
    { label: 'Table bookings', count: featureCounts.enableTableBookings },
    { label: 'Waiter portal', count: featureCounts.enableWaiterPortal },
    { label: 'Kitchen KDS', count: featureCounts.enableKitchenPortal },
    { label: 'Vouchers', count: featureCounts.enableVouchers },
    { label: 'Private dining', count: featureCounts.enablePrivateDining },
  ].map((item) => ({ ...item, pct: total > 0 ? Math.round((item.count / total) * 100) : 0 }))

  // 14-day daily order & revenue chart
  const dayBuckets = new Map<string, { orders: number; revenueInr: number }>()
  for (let i = 13; i >= 0; i -= 1) {
    dayBuckets.set(addDaysToDateString(today, -i), { orders: 0, revenueInr: 0 })
  }
  const outletMap = new Map<string, { orders: number; revenueInr: number }>()
  for (const o of recentOrders) {
    const key = toIstDay(o.createdAt)
    const dayBucket = dayBuckets.get(key)
    if (dayBucket) {
      dayBucket.orders += 1
      if (o.status === 'completed') dayBucket.revenueInr += o.totalInr
    }
    const oStat = outletMap.get(o.restaurantId) ?? { orders: 0, revenueInr: 0 }
    oStat.orders += 1
    if (o.status === 'completed') oStat.revenueInr += o.totalInr
    outletMap.set(o.restaurantId, oStat)
  }

  const dailySeries = Array.from(dayBuckets.entries()).map(([day, val]) => ({
    day,
    orders: val.orders,
    revenueInr: val.revenueInr,
  }))

  const topOutlets = allRestaurants
    .map((r) => {
      const stat = outletMap.get(r.id) ?? { orders: 0, revenueInr: 0 }
      return {
        id: r.id,
        name: r.name,
        city: r.city,
        orders30d: stat.orders,
        revenue30dInr: stat.revenueInr,
        accountStatus: r.accountStatus,
      }
    })
    .sort((a, b) => b.revenue30dInr - a.revenue30dInr || b.orders30d - a.orders30d)
    .slice(0, 8)

  return {
    totalOutlets: total,
    orders14d: dailySeries.reduce((s, d) => s + d.orders, 0),
    revenue14dInr: dailySeries.reduce((s, d) => s + d.revenueInr, 0),
    funnel,
    adoption,
    dailySeries,
    topOutlets,
  }
}

export async function getAgencyActivityLogs() {
  const [emailStatsRows, emails, sessions, allRestaurants, owners, menuCounts, tableCounts] =
    await Promise.all([
      db
        .select({
          status: messageLogs.status,
          cnt: sql<number>`count(*)::int`,
        })
        .from(messageLogs)
        .groupBy(messageLogs.status),
      db
        .select({
          id: messageLogs.id,
          restaurantId: messageLogs.restaurantId,
          restaurantName: restaurants.name,
          kind: messageLogs.kind,
          toAddress: messageLogs.toAddress,
          status: messageLogs.status,
          subject: messageLogs.subject,
          error: messageLogs.error,
          createdAt: messageLogs.createdAt,
        })
        .from(messageLogs)
        .leftJoin(restaurants, eq(restaurants.id, messageLogs.restaurantId))
        .orderBy(desc(messageLogs.createdAt))
        .limit(20),
    db
      .select({
        id: agencySessions.id,
        email: agencyAdmins.email,
        name: agencyAdmins.name,
        userAgent: agencySessions.userAgent,
        createdAt: agencySessions.createdAt,
        expiresAt: agencySessions.expiresAt,
      })
      .from(agencySessions)
      .innerJoin(agencyAdmins, eq(agencyAdmins.id, agencySessions.adminId))
      .orderBy(desc(agencySessions.createdAt))
      .limit(20),
    db.select().from(restaurants),
    db
      .select({
        restaurantId: restaurantMembers.restaurantId,
        email: users.email,
        emailVerifiedAt: users.emailVerifiedAt,
      })
      .from(restaurantMembers)
      .innerJoin(users, eq(users.id, restaurantMembers.userId))
      .where(eq(restaurantMembers.role, 'owner')),
    db
      .select({ restaurantId: menuItems.restaurantId, cnt: sql<number>`count(*)::int` })
      .from(menuItems)
      .groupBy(menuItems.restaurantId),
    db
      .select({ restaurantId: restaurantTables.restaurantId, cnt: sql<number>`count(*)::int` })
      .from(restaurantTables)
      .where(eq(restaurantTables.isActive, true))
      .groupBy(restaurantTables.restaurantId),
  ])

  const ownerMap = new Map(owners.map((o) => [o.restaurantId, o]))
  const menuMap = new Map(menuCounts.map((m) => [m.restaurantId, m.cnt]))
  const tableMap = new Map(tableCounts.map((t) => [t.restaurantId, t.cnt]))

  const blockers = allRestaurants
    .map((r) => {
      const owner = ownerMap.get(r.id)
      const missing: string[] = []
      if (!owner?.emailVerifiedAt) missing.push('Owner OTP')
      if (!r.logoUrl) missing.push('Logo')
      if (!r.coverImageUrl) missing.push('Cover')
      if ((menuMap.get(r.id) ?? 0) === 0) missing.push('Menu items')
      if ((tableMap.get(r.id) ?? 0) === 0) missing.push('Tables')
      return {
        id: r.id,
        name: r.name,
        city: r.city,
        ownerEmail: owner?.email ?? null,
        missing,
      }
    })
    .filter((b) => b.missing.length > 0)

  const statsMap = new Map(emailStatsRows.map((s) => [s.status, s.cnt]))
  const sent = statsMap.get('sent') ?? 0
  const failed = statsMap.get('failed') ?? 0
  const dryRun = statsMap.get('dry_run') ?? 0
  const hotTotal = sent + failed + dryRun
  const sheetConfigured = isSheetArchiveConfigured()

  return {
    emails: emails.map((e) => ({ ...e, createdAt: e.createdAt.toISOString() })),
    emailStats: {
      total: hotTotal,
      sent,
      failed,
      dryRun,
    },
    hotLimit: HOT_LOG_LIMIT,
    sheetConfigured,
    hasMoreInitial: hotTotal > 20 || sheetConfigured,
    sessions: sessions.map((s) => ({
      ...s,
      createdAt: s.createdAt.toISOString(),
      expiresAt: s.expiresAt.toISOString(),
    })),
    blockers,
  }
}

export async function getSubAccountExtras(restaurantId: string) {
  const [[restaurant], menuRow, tableRow, staffRow, ownerRow, recentOrders, recentEmails] =
    await Promise.all([
      db.select().from(restaurants).where(eq(restaurants.id, restaurantId)).limit(1),
      db
        .select({ cnt: sql<number>`count(*)::int` })
        .from(menuItems)
        .where(eq(menuItems.restaurantId, restaurantId)),
      db
        .select({ cnt: sql<number>`count(*)::int` })
        .from(restaurantTables)
        .where(sql`${restaurantTables.restaurantId} = ${restaurantId} and ${restaurantTables.isActive} = true`),
      db
        .select({ cnt: sql<number>`count(*)::int` })
        .from(restaurantMembers)
        .where(eq(restaurantMembers.restaurantId, restaurantId)),
      db
        .select({ emailVerifiedAt: users.emailVerifiedAt })
        .from(restaurantMembers)
        .innerJoin(users, eq(users.id, restaurantMembers.userId))
        .where(sql`${restaurantMembers.restaurantId} = ${restaurantId} and ${restaurantMembers.role} = 'owner'`)
        .limit(1),
      db
        .select({
          id: orders.id,
          orderNumber: orders.orderNumber,
          tableLabel: orders.tableLabel,
          totalInr: orders.totalInr,
          status: orders.status,
          createdAt: orders.createdAt,
        })
        .from(orders)
        .where(eq(orders.restaurantId, restaurantId))
        .orderBy(desc(orders.createdAt))
        .limit(6),
      db
        .select({
          id: messageLogs.id,
          kind: messageLogs.kind,
          toAddress: messageLogs.toAddress,
          status: messageLogs.status,
          subject: messageLogs.subject,
          error: messageLogs.error,
          createdAt: messageLogs.createdAt,
        })
        .from(messageLogs)
        .where(eq(messageLogs.restaurantId, restaurantId))
        .orderBy(desc(messageLogs.createdAt))
        .limit(6),
    ])

  const checklist = [
    { label: 'Owner email OTP verified', done: Boolean(ownerRow[0]?.emailVerifiedAt) },
    { label: 'Restaurant logo uploaded', done: Boolean(restaurant?.logoUrl) },
    { label: 'Cover photo uploaded', done: Boolean(restaurant?.coverImageUrl) },
    { label: `Menu items added (${menuRow[0]?.cnt ?? 0})`, done: (menuRow[0]?.cnt ?? 0) > 0 },
    { label: `Active tables configured (${tableRow[0]?.cnt ?? 0})`, done: (tableRow[0]?.cnt ?? 0) > 0 },
    { label: `Team members (${staffRow[0]?.cnt ?? 0})`, done: (staffRow[0]?.cnt ?? 0) > 1 },
  ]

  return {
    checklist,
    recentOrders: recentOrders.map((o) => ({ ...o, createdAt: o.createdAt.toISOString() })),
    recentEmails: recentEmails.map((e) => ({ ...e, createdAt: e.createdAt.toISOString() })),
  }
}
