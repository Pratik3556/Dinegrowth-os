import { and, desc, eq, inArray, isNotNull, sql } from 'drizzle-orm'
import { PageHeader } from '@/components/ui/brand'
import { GuestsManager, type GuestRow } from '@/components/dashboard/guests-manager'
import { db } from '@/lib/db'
import { bookings, guests, orders, tableSessions } from '@/lib/db/schema'
import { requireContext } from '@/lib/auth/context'
import { can } from '@/lib/permissions'
import { hasFeature } from '@/lib/plan-features'
import { istDateString } from '@/lib/format'

export const metadata = { title: 'Guest book' }
export const dynamic = 'force-dynamic'

const LIVE_ORDER_LABEL: Record<string, string> = {
  pending_verification: 'Order verifying',
  approved: 'Sent to kitchen',
  sent_to_kitchen: 'Queued in kitchen',
  preparing: 'Cooking',
  ready: 'Food ready',
  served: 'Served',
  completed: 'Paid & completed',
}

export default async function GuestsPage() {
  const context = await requireContext('guests:read')
  const restaurantId = context.restaurant.id

  const [guestRows, highPartyRows, exportAllowed, activeSessions, dineOrders] = await Promise.all([
    db
      .select()
      .from(guests)
      .where(eq(guests.restaurantId, restaurantId))
      .orderBy(desc(guests.updatedAt))
      .limit(1000),
    db
      .select({ guestId: bookings.guestId })
      .from(bookings)
      .where(and(eq(bookings.restaurantId, restaurantId), isNotNull(bookings.guestId)))
      .groupBy(bookings.guestId)
      .having(sql`max(${bookings.partySize}) >= 6`),
    hasFeature(restaurantId, 'guests_export'),
    db
      .select()
      .from(tableSessions)
      .where(
        and(
          eq(tableSessions.restaurantId, restaurantId),
          inArray(tableSessions.status, ['open', 'bill_requested']),
        ),
      ),
    db
      .select({
        guestPhone: orders.guestPhone,
        tableLabel: orders.tableLabel,
        status: orders.status,
        totalInr: orders.totalInr,
        sessionId: orders.sessionId,
      })
      .from(orders)
      .where(and(eq(orders.restaurantId, restaurantId), isNotNull(orders.guestPhone))),
  ])

  const highPartyIds = new Set(highPartyRows.map((row) => row.guestId).filter(Boolean) as string[])
  const sessionByPhone = new Map<string, (typeof activeSessions)[number]>()
  for (const s of activeSessions) {
    if (s.guestPhone && !sessionByPhone.has(s.guestPhone)) {
      sessionByPhone.set(s.guestPhone, s)
    }
  }

  const orderStatsByPhone = new Map<string, { count: number; totalInr: number; latestStatus: string; tableLabel: string }>()
  for (const o of dineOrders) {
    if (!o.guestPhone || o.status === 'cancelled') continue
    const cur = orderStatsByPhone.get(o.guestPhone) ?? {
      count: 0,
      totalInr: 0,
      latestStatus: o.status,
      tableLabel: o.tableLabel,
    }
    cur.count += 1
    cur.totalInr += o.totalInr
    cur.latestStatus = o.status
    cur.tableLabel = o.tableLabel
    orderStatsByPhone.set(o.guestPhone, cur)
  }

  const rows: GuestRow[] = guestRows.map((guest) => {
    const activeSess = sessionByPhone.get(guest.phone)
    const ordStats = orderStatsByPhone.get(guest.phone)
    let liveTableStatus: string | null = null
    if (activeSess) {
      const stage =
        activeSess.status === 'bill_requested'
          ? 'Bill requested'
          : LIVE_ORDER_LABEL[ordStats?.latestStatus ?? ''] ?? 'Table reserved'
      liveTableStatus = `Table ${activeSess.tableLabel} · ${stage}`
    } else if (ordStats) {
      liveTableStatus = `Last: Table ${ordStats.tableLabel} · ${LIVE_ORDER_LABEL[ordStats.latestStatus] ?? ordStats.latestStatus}`
    }

    return {
      id: guest.id,
      name: guest.name,
      phone: guest.phone,
      email: guest.email,
      birthday: guest.birthday,
      anniversary: guest.anniversary,
      visitCount: guest.visitCount,
      lastVisitAt: guest.lastVisitAt ? guest.lastVisitAt.toISOString() : null,
      tags: guest.tags ?? [],
      marketingOptIn: guest.marketingOptIn,
      notes: guest.notes,
      highParty: highPartyIds.has(guest.id),
      liveTableStatus,
      isTableActive: Boolean(activeSess),
      dineInOrdersCount: ordStats?.count ?? 0,
      dineInSpendInr: ordStats?.totalInr ?? 0,
    }
  })

  return (
    <div className="grid gap-6">
      <PageHeader
        eyebrow="Guest book · +91 phone-first"
        title="Your regulars, in your own list"
        description="Every booking, feedback and voucher ties to one +91 profile. Segment regulars, win back lapsed guests, spot birthdays this week and export the list whenever you want."
      />
      <GuestsManager
        guests={rows}
        canWrite={can(context.role, 'guests:write')}
        canExport={can(context.role, 'guests:export') && exportAllowed}
        exportUrl="/api/guests/export"
        todayIso={istDateString()}
      />
    </div>
  )
}
