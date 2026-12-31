import { and, desc, eq, inArray } from 'drizzle-orm'
import { db } from '@/lib/db'
import {
  financeEntries,
  orderEvents,
  orderItems,
  orders,
  tableSessions,
  type FinanceEntryType,
  type PaymentMode,
} from '@/lib/db/schema'
import { addDaysToDateString, istDateString } from '@/lib/format'

import { sanitizeSplitPayments, type SplitPayments } from '@/lib/upi'

export const EXPENSE_CATEGORIES = [
  'Ingredients & Groceries',
  'Staff Salary & Tips',
  'Rent & Utilities',
  'Gas & Electricity',
  'Packaging & Disposables',
  'Marketing & Ads',
  'Maintenance & Repairs',
  'Software & Subscriptions',
  'Miscellaneous',
] as const

export const INCOME_CATEGORIES = [
  'Catering & Events',
  'Private Dining',
  'Takeaway Cash',
  'Aggregator Payout',
  'Merchandise / Other',
] as const

export const PAYMENT_MODE_LABELS: Record<PaymentMode, string> = {
  upi: 'UPI',
  cash: 'Cash',
  card: 'Card',
  bank_transfer: 'Bank transfer',
  other: 'Other',
}

function toIstDateKey(d: Date): string {
  const istOffsetMs = 5.5 * 60 * 60 * 1000
  return new Date(d.getTime() + istOffsetMs).toISOString().slice(0, 10)
}

export type FinanceOverview = {
  today: string
  range: '7d' | '30d' | '90d' | 'all'
  todayRevenueInr: number
  todayExpensesInr: number
  rangeDineInRevenueInr: number
  rangeOtherIncomeInr: number
  rangeTotalRevenueInr: number
  paidAdjustmentsInr: number
  netAdjustedRevenueInr: number
  rangeExpensesInr: number
  rangeNetProfitInr: number
  openBillsInr: number
  openBillsCount: number
  paidBillsCount: number
  avgOrderValueInr: number
  gstCollectedInr: number
  serviceChargeInr: number
  paymentBreakdown: Array<{ mode: PaymentMode; label: string; amountInr: number; count: number }>
  dailySeries: Array<{ day: string; revenueInr: number; expenseInr: number }>
  expenseByCategory: Array<{ category: string; amountInr: number }>
  topDishes: Array<{ name: string; quantity: number; revenueInr: number }>
  entries: Array<{
    id: string
    type: FinanceEntryType
    category: string
    title: string
    amountInr: number
    paymentMode: PaymentMode
    entryDate: string
    vendor: string | null
    notes: string | null
  }>
}

export async function getFinanceOverview(
  restaurantId: string,
  range: '7d' | '30d' | '90d' | 'all' = '30d',
): Promise<FinanceOverview> {
  const today = istDateString()
  const cutoffDate =
    range === '7d'
      ? addDaysToDateString(today, -6)
      : range === '30d'
        ? addDaysToDateString(today, -29)
        : range === '90d'
          ? addDaysToDateString(today, -89)
          : '1970-01-01'

  const [allOrders, allSessions, allEntries, allItems, lifecycleEvents] = await Promise.all([
    db
      .select()
      .from(orders)
      .where(and(eq(orders.restaurantId, restaurantId), inArray(orders.status, ['pending_verification', 'approved', 'sent_to_kitchen', 'preparing', 'ready', 'served', 'completed']))),
    db
      .select()
      .from(tableSessions)
      .where(eq(tableSessions.restaurantId, restaurantId)),
    db
      .select()
      .from(financeEntries)
      .where(eq(financeEntries.restaurantId, restaurantId))
      .orderBy(desc(financeEntries.entryDate), desc(financeEntries.createdAt)),
    db
      .select({
        orderId: orderItems.orderId,
        name: orderItems.nameSnapshot,
        qty: orderItems.quantity,
        price: orderItems.priceInrSnapshot,
      })
      .from(orderItems)
      .where(eq(orderItems.restaurantId, restaurantId)),
    db
      .select({
        eventType: orderEvents.eventType,
        sessionId: orderEvents.sessionId,
        amountDeltaInr: orderEvents.amountDeltaInr,
        metadata: orderEvents.metadata,
        createdAt: orderEvents.createdAt,
      })
      .from(orderEvents)
      .where(
        and(
          eq(orderEvents.restaurantId, restaurantId),
          inArray(orderEvents.eventType, ['session_adjusted', 'session_reversed', 'session_closed']),
        ),
      ),
  ])

  const adjEvents = lifecycleEvents.filter(
    (e) => e.eventType === 'session_adjusted' || e.eventType === 'session_reversed',
  )
  const splitBySession = new Map<string, SplitPayments>()
  for (const ev of lifecycleEvents) {
    if (ev.eventType !== 'session_closed' || !ev.sessionId) continue
    const rawSplit = (ev.metadata as { splitPayments?: SplitPayments } | null)?.splitPayments
    const parsed = sanitizeSplitPayments(rawSplit)
    if (parsed) splitBySession.set(ev.sessionId, parsed)
  }

  const sessionMap = new Map(allSessions.map((s) => [s.id, s]))

  // Split paid/completed vs open/pending bills
  const completedOrders = allOrders.filter((o) => o.status === 'completed')
  const openOrders = allOrders.filter((o) => o.status !== 'completed')
  const openSessions = allSessions.filter((s) => s.status !== 'closed')

  const openBillsInr = openOrders.reduce((s, o) => s + o.totalInr, 0)
  const openBillsCount = openSessions.length

  // Filter by selected date range (IST date key)
  const rangeCompleted = completedOrders.filter((o) => toIstDateKey(o.updatedAt) >= cutoffDate)
  const rangeEntries = allEntries.filter((e) => e.entryDate >= cutoffDate)

  const todayDineIn = completedOrders
    .filter((o) => toIstDateKey(o.updatedAt) === today)
    .reduce((s, o) => s + o.totalInr, 0)
  const todayOtherIncome = allEntries
    .filter((e) => e.entryDate === today && e.type === 'income')
    .reduce((s, e) => s + e.amountInr, 0)
  const todayExpensesInr = allEntries
    .filter((e) => e.entryDate === today && e.type === 'expense')
    .reduce((s, e) => s + e.amountInr, 0)

  const rangeDineInRevenueInr = rangeCompleted.reduce((s, o) => s + o.totalInr, 0)
  const rangeOtherIncomeInr = rangeEntries
    .filter((e) => e.type === 'income')
    .reduce((s, e) => s + e.amountInr, 0)
  const rangeExpensesInr = rangeEntries
    .filter((e) => e.type === 'expense')
    .reduce((s, e) => s + e.amountInr, 0)

  const paidAdjustmentsInr = adjEvents
    .filter((e) => toIstDateKey(e.createdAt) >= cutoffDate)
    .reduce((s, e) => s + e.amountDeltaInr, 0)
  const rangeTotalRevenueInr = rangeDineInRevenueInr + rangeOtherIncomeInr
  const netAdjustedRevenueInr = rangeTotalRevenueInr + paidAdjustmentsInr
  const rangeNetProfitInr = netAdjustedRevenueInr - rangeExpensesInr

  const gstCollectedInr = rangeCompleted.reduce((s, o) => s + o.taxInr, 0)
  const serviceChargeInr = rangeCompleted.reduce((s, o) => s + o.serviceChargeInr, 0)

  // Count distinct closed sessions paid in range (fallback to completed orders)
  const paidSessionIds = new Set<string>()
  for (const o of rangeCompleted) {
    paidSessionIds.add(o.sessionId ?? o.id)
  }
  const paidBillsCount = paidSessionIds.size
  const avgOrderValueInr = paidBillsCount > 0 ? Math.round(rangeDineInRevenueInr / paidBillsCount) : 0

  // Payment breakdown (respects split UPI/Cash/Card tender recorded on session close!)
  const payMap = new Map<PaymentMode, { amountInr: number; count: number }>()
  const accountedSplitSessions = new Set<string>()
  for (const o of rangeCompleted) {
    if (o.sessionId && splitBySession.has(o.sessionId)) {
      if (accountedSplitSessions.has(o.sessionId)) continue
      accountedSplitSessions.add(o.sessionId)
      const split = splitBySession.get(o.sessionId)!
      const entries: Array<[PaymentMode, number | undefined]> = [
        ['upi', split.upiInr],
        ['cash', split.cashInr],
        ['card', split.cardInr],
        ['other', split.otherInr],
      ]
      for (const [m, amt] of entries) {
        if (!amt || amt <= 0) continue
        const cur = payMap.get(m) ?? { amountInr: 0, count: 0 }
        cur.amountInr += amt
        cur.count += 1
        payMap.set(m, cur)
      }
      continue
    }
    const sess = o.sessionId ? sessionMap.get(o.sessionId) : undefined
    const mode: PaymentMode = sess?.paymentMethod ?? 'upi'
    const cur = payMap.get(mode) ?? { amountInr: 0, count: 0 }
    cur.amountInr += o.totalInr
    cur.count += 1
    payMap.set(mode, cur)
  }
  for (const e of rangeEntries) {
    if (e.type !== 'income') continue
    const cur = payMap.get(e.paymentMode) ?? { amountInr: 0, count: 0 }
    cur.amountInr += e.amountInr
    cur.count += 1
    payMap.set(e.paymentMode, cur)
  }
  const paymentBreakdown = Array.from(payMap.entries())
    .map(([mode, stats]) => ({
      mode,
      label: PAYMENT_MODE_LABELS[mode],
      amountInr: stats.amountInr,
      count: stats.count,
    }))
    .sort((a, b) => b.amountInr - a.amountInr)

  // 14-day Revenue vs Expense series
  const days = Array.from({ length: 14 }, (_, i) => addDaysToDateString(today, i - 13))
  const revByDay = new Map<string, number>()
  const expByDay = new Map<string, number>()
  for (const d of days) {
    revByDay.set(d, 0)
    expByDay.set(d, 0)
  }
  for (const o of completedOrders) {
    const k = toIstDateKey(o.updatedAt)
    if (revByDay.has(k)) revByDay.set(k, (revByDay.get(k) ?? 0) + o.totalInr)
  }
  for (const e of allEntries) {
    if (e.type === 'income' && revByDay.has(e.entryDate)) {
      revByDay.set(e.entryDate, (revByDay.get(e.entryDate) ?? 0) + e.amountInr)
    }
    if (e.type === 'expense' && expByDay.has(e.entryDate)) {
      expByDay.set(e.entryDate, (expByDay.get(e.entryDate) ?? 0) + e.amountInr)
    }
  }
  const dailySeries = days.map((day) => ({
    day,
    revenueInr: revByDay.get(day) ?? 0,
    expenseInr: expByDay.get(day) ?? 0,
  }))

  // Expenses by category
  const expCatMap = new Map<string, number>()
  for (const e of rangeEntries) {
    if (e.type !== 'expense') continue
    expCatMap.set(e.category, (expCatMap.get(e.category) ?? 0) + e.amountInr)
  }
  const expenseByCategory = Array.from(expCatMap.entries())
    .map(([category, amountInr]) => ({ category, amountInr }))
    .sort((a, b) => b.amountInr - a.amountInr)

  // Top dishes (from completed orders in range)
  const completedIdSet = new Set(rangeCompleted.map((o) => o.id))
  const dishMap = new Map<string, { quantity: number; revenueInr: number }>()
  for (const item of allItems) {
    if (!completedIdSet.has(item.orderId)) continue
    const cur = dishMap.get(item.name) ?? { quantity: 0, revenueInr: 0 }
    cur.quantity += item.qty
    cur.revenueInr += item.qty * item.price
    dishMap.set(item.name, cur)
  }
  const topDishes = Array.from(dishMap.entries())
    .map(([name, stats]) => ({ name, ...stats }))
    .sort((a, b) => b.revenueInr - a.revenueInr)
    .slice(0, 6)

  return {
    today,
    range,
    todayRevenueInr: todayDineIn + todayOtherIncome,
    todayExpensesInr,
    rangeDineInRevenueInr,
    rangeOtherIncomeInr,
    rangeTotalRevenueInr,
    paidAdjustmentsInr,
    netAdjustedRevenueInr,
    rangeExpensesInr,
    rangeNetProfitInr,
    openBillsInr,
    openBillsCount,
    paidBillsCount,
    avgOrderValueInr,
    gstCollectedInr,
    serviceChargeInr,
    paymentBreakdown,
    dailySeries,
    expenseByCategory,
    topDishes,
    entries: rangeEntries.map((e) => ({
      id: e.id,
      type: e.type,
      category: e.category,
      title: e.title,
      amountInr: e.amountInr,
      paymentMode: e.paymentMode,
      entryDate: e.entryDate,
      vendor: e.vendor,
      notes: e.notes,
    })),
  }
}
