import { gte } from 'drizzle-orm'
import { db } from '@/lib/db'
import { bookings, guests, orders, restaurants, subscriptions } from '@/lib/db/schema'
import { getPlan, type PlanKey } from '@/lib/billing'
import { addDaysToDateString, istDateString } from '@/lib/format'

export type AnalyticsRange = '7d' | '30d' | '90d'

function toIstDay(d: Date): string {
  return new Date(d.getTime() + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10)
}

function pctDelta(curr: number, prev: number): number | null {
  if (prev <= 0) return curr > 0 ? 100 : null
  return Math.round(((curr - prev) / prev) * 100)
}

export async function getRichAgencyAnalytics(range: AnalyticsRange = '30d') {
  const days = range === '7d' ? 7 : range === '90d' ? 90 : 30
  const today = istDateString()
  const startDate = new Date(Date.now() - days * 86_400_000)
  const prevStartDate = new Date(Date.now() - days * 2 * 86_400_000)
  const fourteenDaysAgo = new Date(Date.now() - 14 * 86_400_000)

  const [allRestaurants, allSubs, ordersWindow, bookingsWindow, allGuests] = await Promise.all([
    db.select().from(restaurants),
    db.select().from(subscriptions),
    db
      .select({
        restaurantId: orders.restaurantId,
        status: orders.status,
        source: orders.source,
        totalInr: orders.totalInr,
        createdAt: orders.createdAt,
      })
      .from(orders)
      .where(gte(orders.createdAt, prevStartDate)),
    db
      .select({
        restaurantId: bookings.restaurantId,
        status: bookings.status,
        createdAt: bookings.createdAt,
      })
      .from(bookings)
      .where(gte(bookings.createdAt, startDate)),
    db
      .select({
        restaurantId: guests.restaurantId,
        visitCount: guests.visitCount,
      })
      .from(guests),
  ])

  const subMap = new Map(allSubs.map((s) => [s.restaurantId, s]))

  // Account status + Plan MRR breakdown
  const statusBreakdown = { active: 0, trial: 0, suspended: 0 }
  const planMrr = new Map<PlanKey, { key: PlanKey; name: string; mrrInr: number; count: number }>()
  for (const key of ['digital_setup', 'growth_partnership', 'automation_setup'] as PlanKey[]) {
    planMrr.set(key, { key, name: getPlan(key).name, mrrInr: 0, count: 0 })
  }

  let totalMrr = 0
  for (const r of allRestaurants) {
    statusBreakdown[r.accountStatus] += 1
    const sub = subMap.get(r.id)
    const pk: PlanKey = sub?.plan ?? 'digital_setup'
    const entry = planMrr.get(pk)!
    entry.count += 1
    if (r.accountStatus === 'active') {
      const amt = sub?.amountInr ?? 0
      entry.mrrInr += amt
      totalMrr += amt
    }
  }

  // Orders: current vs previous period + daily series + source mix
  const currOrders: typeof ordersWindow = []
  const prevOrders: typeof ordersWindow = []
  const active14dSet = new Set<string>()
  const activeRangeSet = new Set<string>()

  const dayBuckets = new Map<string, { day: string; orders: number; revenueInr: number }>()
  for (let i = days - 1; i >= 0; i -= 1) {
    const key = addDaysToDateString(today, -i)
    dayBuckets.set(key, { day: key, orders: 0, revenueInr: 0 })
  }

  let gmvCurr = 0
  let gmvPrev = 0
  let completedCount = 0
  const sourceCounts = { qr: 0, staff: 0, other: 0 }
  const outletStats = new Map<string, { orders: number; revenueInr: number }>()

  for (const o of ordersWindow) {
    if (o.createdAt >= fourteenDaysAgo) active14dSet.add(o.restaurantId)
    if (o.createdAt >= startDate) {
      currOrders.push(o)
      activeRangeSet.add(o.restaurantId)

      const k = toIstDay(o.createdAt)
      const bucket = dayBuckets.get(k)
      if (bucket) {
        bucket.orders += 1
        if (o.status === 'completed') bucket.revenueInr += o.totalInr
      }

      if (o.status === 'completed') {
        gmvCurr += o.totalInr
        completedCount += 1
      }

      if (o.source === 'qr' || o.source === 'dine_in_qr') sourceCounts.qr += 1
      else if (o.source === 'waiter' || o.source === 'manual' || o.source === 'staff') {
        sourceCounts.staff += 1
      } else {
        sourceCounts.other += 1
      }

      const os = outletStats.get(o.restaurantId) ?? { orders: 0, revenueInr: 0 }
      os.orders += 1
      if (o.status === 'completed') os.revenueInr += o.totalInr
      outletStats.set(o.restaurantId, os)
    } else {
      prevOrders.push(o)
      if (o.status === 'completed') gmvPrev += o.totalInr
    }
  }

  // Booking status health
  const bookingCounts = { confirmed: 0, seated: 0, completed: 0, no_show: 0, cancelled: 0 }
  for (const b of bookingsWindow) {
    bookingCounts[b.status] += 1
  }

  // Guest retention
  let repeatGuests = 0
  let oneTimeGuests = 0
  for (const g of allGuests) {
    if (g.visitCount >= 2) repeatGuests += 1
    else oneTimeGuests += 1
  }

  // Top outlets
  const topOutlets = allRestaurants
    .map((r) => {
      const os = outletStats.get(r.id) ?? { orders: 0, revenueInr: 0 }
      return {
        id: r.id,
        name: r.name,
        city: r.city,
        accountStatus: r.accountStatus,
        orders: os.orders,
        revenueInr: os.revenueInr,
      }
    })
    .sort((a, b) => b.revenueInr - a.revenueInr || b.orders - a.orders)
    .slice(0, 6)

  // Quiet / At-Risk outlets (active or trial with 0 orders in last 14 days)
  const quietOutlets = allRestaurants
    .filter((r) => r.accountStatus !== 'suspended' && !active14dSet.has(r.id))
    .map((r) => ({
      id: r.id,
      name: r.name,
      city: r.city,
      accountStatus: r.accountStatus,
      daysSinceCreated: Math.max(0, Math.floor((Date.now() - r.createdAt.getTime()) / 86_400_000)),
    }))
    .slice(0, 8)

  return {
    range,
    kpis: {
      mrrInr: totalMrr,
      gmvInr: gmvCurr,
      gmvDeltaPct: pctDelta(gmvCurr, gmvPrev),
      ordersCount: currOrders.length,
      ordersDeltaPct: pctDelta(currOrders.length, prevOrders.length),
      avgOrderValueInr: completedCount > 0 ? Math.round(gmvCurr / completedCount) : 0,
      activeOutletsCount: activeRangeSet.size,
      totalOutletsCount: allRestaurants.length,
    },
    dailySeries: Array.from(dayBuckets.values()),
    statusBreakdown,
    planBreakdown: Array.from(planMrr.values()),
    sourceCounts,
    bookingCounts,
    guestRetention: {
      total: allGuests.length,
      repeat: repeatGuests,
      oneTime: oneTimeGuests,
      repeatPct: allGuests.length > 0 ? Math.round((repeatGuests / allGuests.length) * 100) : 0,
    },
    topOutlets,
    quietOutlets,
  }
}

export type RichAgencyAnalytics = Awaited<ReturnType<typeof getRichAgencyAnalytics>>
