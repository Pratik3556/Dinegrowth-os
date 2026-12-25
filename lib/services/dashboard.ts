import { and, count, desc, eq, gte, inArray, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import {
  bookings,
  enquiries,
  feedbackResponses,
  guests,
  messageLogs,
  trackingEvents,
  trackingLinks,
  vouchers,
} from '@/lib/db/schema'
import { addDaysToDateString, istDateString } from '@/lib/format'

export type ChannelStat = {
  channel: string
  label: string
  clicks: number
  conversions: number
}

const CHANNEL_LABELS: Record<string, string> = {
  instagram: 'Instagram',
  google: 'Google Business Profile',
  meta_ads: 'Meta Ads',
  table_tent: 'Table tent QR',
  takeaway_flyer: 'Takeaway flyer',
  review_stand: 'Review stand',
  whatsapp: 'WhatsApp',
  other: 'Other',
}

export function channelLabel(channel: string): string {
  return CHANNEL_LABELS[channel] ?? channel
}

export async function getChannelStats(restaurantId: string): Promise<ChannelStat[]> {
  const rows = await db
    .select({
      channel: trackingLinks.channel,
      clicks: sql<number>`coalesce(sum(${trackingLinks.clicks}), 0)::int`,
      conversions: sql<number>`coalesce(sum(${trackingLinks.conversions}), 0)::int`,
    })
    .from(trackingLinks)
    .where(eq(trackingLinks.restaurantId, restaurantId))
    .groupBy(trackingLinks.channel)

  return rows
    .map((row) => ({
      channel: row.channel,
      label: channelLabel(row.channel),
      clicks: Number(row.clicks),
      conversions: Number(row.conversions),
    }))
    .sort((a, b) => b.conversions - a.conversions || b.clicks - a.clicks)
}

export type DashboardMetrics = Awaited<ReturnType<typeof getDashboardMetrics>>

export async function getDashboardMetrics(restaurantId: string) {
  const today = istDateString()
  const now = new Date()
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 86_400_000)
  const fourteenDaysAgo = new Date(now.getTime() - 14 * 86_400_000)
  const fourteenDaysAgoDate = addDaysToDateString(today, -13)

  const [
    coversRow,
    tonightRows,
    pendingEnquiryRow,
    latestEnquiries,
    newGuestRow,
    guestDayRows,
    reviewClickRow,
    feedbackRow,
    voucherRows,
    channelStats,
    recentLogs,
    lowFeedbackRows,
  ] = await Promise.all([
    db
      .select({
        covers: sql<number>`coalesce(sum(${bookings.partySize}), 0)::int`,
        bookings: count(),
      })
      .from(bookings)
      .where(
        and(
          eq(bookings.restaurantId, restaurantId),
          eq(bookings.bookingDate, today),
          inArray(bookings.status, ['confirmed', 'seated', 'completed']),
        ),
      ),
    db
      .select()
      .from(bookings)
      .where(
        and(
          eq(bookings.restaurantId, restaurantId),
          eq(bookings.bookingDate, today),
          inArray(bookings.status, ['confirmed', 'seated']),
        ),
      )
      .orderBy(bookings.bookingTime)
      .limit(6),
    db
      .select({ value: count() })
      .from(enquiries)
      .where(and(eq(enquiries.restaurantId, restaurantId), eq(enquiries.status, 'new'))),
    db
      .select()
      .from(enquiries)
      .where(and(eq(enquiries.restaurantId, restaurantId), eq(enquiries.status, 'new')))
      .orderBy(desc(enquiries.createdAt))
      .limit(3),
    db
      .select({ value: count() })
      .from(guests)
      .where(and(eq(guests.restaurantId, restaurantId), gte(guests.createdAt, thirtyDaysAgo))),
    db
      .select({
        day: sql<string>`to_char(${guests.createdAt} AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD')`,
        value: count(),
      })
      .from(guests)
      .where(and(eq(guests.restaurantId, restaurantId), gte(guests.createdAt, fourteenDaysAgo)))
      .groupBy(sql`1`),
    db
      .select({ value: count() })
      .from(trackingEvents)
      .where(
        and(
          eq(trackingEvents.restaurantId, restaurantId),
          eq(trackingEvents.type, 'review_click'),
          gte(trackingEvents.createdAt, thirtyDaysAgo),
        ),
      ),
    db
      .select({
        total: count(),
        low: sql<number>`coalesce(sum(case when ${feedbackResponses.rating} <= 3 then 1 else 0 end), 0)::int`,
        avg: sql<number>`coalesce(avg(${feedbackResponses.rating}), 0)::float`,
      })
      .from(feedbackResponses)
      .where(
        and(
          eq(feedbackResponses.restaurantId, restaurantId),
          gte(feedbackResponses.createdAt, thirtyDaysAgo),
        ),
      ),
    db
      .select({
        redeemed30: sql<number>`coalesce(sum(case when ${vouchers.status} = 'redeemed' and ${vouchers.redeemedAt} >= ${thirtyDaysAgo} then 1 else 0 end), 0)::int`,
        active: sql<number>`coalesce(sum(case when ${vouchers.status} = 'active' then 1 else 0 end), 0)::int`,
        total: count(),
      })
      .from(vouchers)
      .where(eq(vouchers.restaurantId, restaurantId)),
    getChannelStats(restaurantId),
    db
      .select()
      .from(messageLogs)
      .where(eq(messageLogs.restaurantId, restaurantId))
      .orderBy(desc(messageLogs.createdAt))
      .limit(5),
    db
      .select({
        id: feedbackResponses.id,
        rating: feedbackResponses.rating,
        comment: feedbackResponses.comment,
        alertedManager: feedbackResponses.alertedManager,
        createdAt: feedbackResponses.createdAt,
        guestName: guests.name,
        guestPhone: guests.phone,
      })
      .from(feedbackResponses)
      .leftJoin(guests, eq(guests.id, feedbackResponses.guestId))
      .where(
        and(
          eq(feedbackResponses.restaurantId, restaurantId),
          sql`${feedbackResponses.rating} <= 3`,
          gte(feedbackResponses.createdAt, thirtyDaysAgo),
        ),
      )
      .orderBy(desc(feedbackResponses.createdAt))
      .limit(3),
  ])

  const guestDayMap = new Map(guestDayRows.map((row) => [row.day, Number(row.value)]))
  const newGuestsByDay = Array.from({ length: 14 }, (_, index) => {
    const day = addDaysToDateString(fourteenDaysAgoDate, index)
    return { day, value: guestDayMap.get(day) ?? 0 }
  })

  return {
    today,
    coversToday: Number(coversRow[0]?.covers ?? 0),
    bookingsToday: Number(coversRow[0]?.bookings ?? 0),
    tonight: tonightRows,
    pendingEnquiries: Number(pendingEnquiryRow[0]?.value ?? 0),
    latestEnquiries,
    newGuests30d: Number(newGuestRow[0]?.value ?? 0),
    newGuestsByDay,
    reviewClicks30d: Number(reviewClickRow[0]?.value ?? 0),
    feedback30d: {
      total: Number(feedbackRow[0]?.total ?? 0),
      low: Number(feedbackRow[0]?.low ?? 0),
      average: Number(feedbackRow[0]?.avg ?? 0),
    },
    lowFeedback: lowFeedbackRows,
    vouchers: {
      redeemed30d: Number(voucherRows[0]?.redeemed30 ?? 0),
      active: Number(voucherRows[0]?.active ?? 0),
      total: Number(voucherRows[0]?.total ?? 0),
    },
    channelStats,
    topChannel: channelStats[0] ?? null,
    recentLogs,
  }
}

export type DigestWindowStats = {
  covers: number
  bookings: number
  newGuests: number
  enquiries: number
  reviewClicks: number
  vouchersRedeemed: number
  topChannel: { label: string; conversions: number } | null
}

/** Stats for the Monday owner digest (previous 7 days). */
export async function getDigestStats(
  restaurantId: string,
  from: Date,
  to: Date,
): Promise<DigestWindowStats> {
  const fromDate = istDateString(from)
  const toDate = istDateString(new Date(to.getTime() - 86_400_000))

  const [coversRow, newGuestRow, enquiryRow, reviewRow, voucherRow, channelStats] = await Promise.all([
    db
      .select({
        covers: sql<number>`coalesce(sum(${bookings.partySize}), 0)::int`,
        bookings: count(),
      })
      .from(bookings)
      .where(
        and(
          eq(bookings.restaurantId, restaurantId),
          gte(bookings.bookingDate, fromDate),
          sql`${bookings.bookingDate} <= ${toDate}`,
          inArray(bookings.status, ['confirmed', 'seated', 'completed']),
        ),
      ),
    db
      .select({ value: count() })
      .from(guests)
      .where(
        and(
          eq(guests.restaurantId, restaurantId),
          gte(guests.createdAt, from),
          sql`${guests.createdAt} < ${to}`,
        ),
      ),
    db
      .select({ value: count() })
      .from(enquiries)
      .where(
        and(
          eq(enquiries.restaurantId, restaurantId),
          gte(enquiries.createdAt, from),
          sql`${enquiries.createdAt} < ${to}`,
        ),
      ),
    db
      .select({ value: count() })
      .from(trackingEvents)
      .where(
        and(
          eq(trackingEvents.restaurantId, restaurantId),
          eq(trackingEvents.type, 'review_click'),
          gte(trackingEvents.createdAt, from),
          sql`${trackingEvents.createdAt} < ${to}`,
        ),
      ),
    db
      .select({ value: count() })
      .from(vouchers)
      .where(
        and(
          eq(vouchers.restaurantId, restaurantId),
          eq(vouchers.status, 'redeemed'),
          gte(vouchers.redeemedAt, from),
          sql`${vouchers.redeemedAt} < ${to}`,
        ),
      ),
    getChannelStats(restaurantId),
  ])

  const top = channelStats[0]
  return {
    covers: Number(coversRow[0]?.covers ?? 0),
    bookings: Number(coversRow[0]?.bookings ?? 0),
    newGuests: Number(newGuestRow[0]?.value ?? 0),
    enquiries: Number(enquiryRow[0]?.value ?? 0),
    reviewClicks: Number(reviewRow[0]?.value ?? 0),
    vouchersRedeemed: Number(voucherRow[0]?.value ?? 0),
    topChannel: top ? { label: top.label, conversions: top.conversions } : null,
  }
}
