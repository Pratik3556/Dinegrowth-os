import { and, eq, gte, isNull, or } from 'drizzle-orm'
import { headers } from 'next/headers'
import { db } from '@/lib/db'
import { bookings, guests, restaurants } from '@/lib/db/schema'
import { verifyCronRequest } from '@/lib/cron'
import { sendWhatsApp } from '@/lib/whatsapp'
import { sendEmail } from '@/lib/email/brevo'
import { reviewCheckinEmail } from '@/lib/email/templates'
import { addDaysToDateString, formatTimeLabel, istDateString } from '@/lib/format'
import { resolveAppUrl } from '@/lib/urls'
import { archiveOverflowEmailLogs } from '@/lib/agency/sheet-archive'

const HOUR = 3_600_000

/** "2026-12-25" + "19:30" in Asia/Kolkata → epoch ms. */
function slotStartMs(dateStr: string, timeStr: string): number {
  const [y, m, d] = dateStr.split('-').map(Number)
  const [hh, mm] = timeStr.split(':').map(Number)
  return Date.UTC(y!, m! - 1, d!, hh!, mm!) - 330 * 60_000
}

/**
 * T-2h booking reminders and T+2h post-visit check-ins.
 * Secured with CRON_SECRET; safe to run hourly — every send is stamped so retries never duplicate.
 */
export async function GET(request: Request) {
  const check = verifyCronRequest(request)
  if (!check.ok) return Response.json({ error: check.error }, { status: check.status })

  const now = Date.now()
  const today = istDateString()
  const appUrl = resolveAppUrl(await headers())

  // Look at yesterday → tomorrow to cover services that cross midnight.
  const candidates = await db
    .select({ booking: bookings, restaurant: restaurants, guest: guests })
    .from(bookings)
    .innerJoin(restaurants, eq(restaurants.id, bookings.restaurantId))
    .leftJoin(guests, eq(guests.id, bookings.guestId))
    .where(
      and(
        gte(bookings.bookingDate, addDaysToDateString(today, -1)),
        or(isNull(bookings.remindedAt), isNull(bookings.followUpSentAt)),
      ),
    )

  let reminders = 0
  let checkins = 0

  for (const { booking, restaurant, guest } of candidates) {
    const start = slotStartMs(booking.bookingDate, booking.bookingTime)

    // Booking reminder: two hours out, until 15 minutes after the slot begins.
    if (
      !booking.remindedAt &&
      booking.status === 'confirmed' &&
      now >= start - 2 * HOUR &&
      now < start + 15 * 60_000
    ) {
      const result = await sendWhatsApp({
        to: booking.guestPhone,
        restaurantId: restaurant.id,
        kind: 'booking_reminder',
        guestId: booking.guestId,
        bookingId: booking.id,
        body: `Reminder — your table at ${restaurant.name} is today at ${formatTimeLabel(booking.bookingTime)} for ${booking.partySize} ${booking.partySize === 1 ? 'guest' : 'guests'}. Ref ${booking.code}.${restaurant.googleMapsUrl ? ` Directions: ${restaurant.googleMapsUrl}` : ''} Reply here if you're running late.`,
      })
      if (result.status !== 'failed') {
        await db
          .update(bookings)
          .set({ remindedAt: new Date(), updatedAt: new Date() })
          .where(eq(bookings.id, booking.id))
        reminders++
      }
    }

    // Post-visit check-in: two hours after the seated time until 14 hours later.
    if (
      !booking.followUpSentAt &&
      ['completed', 'seated'].includes(booking.status) &&
      now >= start + 2 * HOUR &&
      now < start + 14 * HOUR
    ) {
      const reviewUrl = `${appUrl}/r/${restaurant.slug}/review?b=${booking.code}`
      // Only message guests who opted in on WhatsApp, otherwise use email if we have it.
      if (guest?.marketingOptIn) {
        const result = await sendWhatsApp({
          to: booking.guestPhone,
          restaurantId: restaurant.id,
          kind: 'review_checkin',
          guestId: booking.guestId,
          bookingId: booking.id,
          body: `How was your visit to ${restaurant.name}? Tap to rate 1–5: ${reviewUrl}${restaurant.googleReviewUrl ? ' — if we did well, you can share it on Google in one more tap.' : ''}`,
        })
        if (result.status !== 'failed') {
          await db
            .update(bookings)
            .set({ followUpSentAt: new Date(), updatedAt: new Date() })
            .where(eq(bookings.id, booking.id))
          checkins++
        }
      } else if (booking.guestEmail) {
        const mail = reviewCheckinEmail({
          restaurantName: restaurant.name,
          guestName: booking.guestName,
          reviewUrl,
        })
        const result = await sendEmail({
          to: booking.guestEmail,
          toName: booking.guestName,
          subject: mail.subject,
          html: mail.html,
          restaurantId: restaurant.id,
          kind: 'review_checkin',
          guestId: booking.guestId,
          bookingId: booking.id,
        })
        if (result.status !== 'failed') {
          await db
            .update(bookings)
            .set({ followUpSentAt: new Date(), updatedAt: new Date() })
            .where(eq(bookings.id, booking.id))
          checkins++
        }
      } else {
        // No consented channel — close the job so we do not revisit it every hour.
        await db
          .update(bookings)
          .set({ followUpSentAt: new Date(), updatedAt: new Date() })
          .where(eq(bookings.id, booking.id))
      }
    }
  }

  // Keep Neon message_logs lean (latest 100 rows); archive older rows to Google Sheets if configured.
  const archiveResult = await archiveOverflowEmailLogs(100).catch((err) => ({
    ok: false,
    archived: 0,
    error: (err as Error).message,
  }))

  return Response.json({
    ok: true,
    date: today,
    checked: candidates.length,
    remindersSent: reminders,
    checkinsSent: checkins,
    archivedEmailLogs: archiveResult.archived,
  })
}

export const dynamic = 'force-dynamic'
export const revalidate = 0
