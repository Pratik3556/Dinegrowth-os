import { and, eq, gte, isNull, or } from 'drizzle-orm'
import { headers } from 'next/headers'
import { db } from '@/lib/db'
import { bookings, guests, restaurants, subscriptions } from '@/lib/db/schema'
import { verifyCronRequest } from '@/lib/cron'
import { sendWhatsApp } from '@/lib/whatsapp'
import { sendEmail } from '@/lib/email/brevo'
import { renewalReminderEmail, reviewCheckinEmail } from '@/lib/email/templates'
import { getPlan } from '@/lib/billing'
import { formatDateLabel } from '@/lib/format'
import { addDaysToDateString, formatTimeLabel, istDateString } from '@/lib/format'
import { resolveAppUrl } from '@/lib/urls'
import { archiveOverflowEmailLogs } from '@/lib/agency/sheet-archive'
import { appendJobRun, readInfraSnapshot } from '@/lib/agency/infrastructure/store'
import { collectInfrastructureSnapshot } from '@/lib/agency/infrastructure/collector'
import { generateAndSendDailyInfraReport } from '@/lib/agency/infrastructure/daily-report'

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

  const startedAt = Date.now()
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

  // Trial expiry & renewal reminders (7 days before period end, sent once per cycle).
  let renewalsSent = 0
  try {
    const sevenDaysMs = 7 * 86_400_000
    const renewalRows = await db
      .select({ restaurant: restaurants, sub: subscriptions })
      .from(restaurants)
      .innerJoin(subscriptions, eq(subscriptions.restaurantId, restaurants.id))
      .where(isNull(restaurants.renewalRemindedAt))

    for (const { restaurant, sub } of renewalRows) {
      if (!sub.currentPeriodEnd || restaurant.accountStatus === 'suspended') continue
      const diffMs = sub.currentPeriodEnd.getTime() - now
      if (diffMs > 0 && diffMs <= sevenDaysMs) {
        const dueDateLabel = formatDateLabel(istDateString(sub.currentPeriodEnd), { year: true })
        const mail = renewalReminderEmail({
          restaurantName: restaurant.name,
          planName: getPlan(sub.plan).name,
          amountInr: sub.amountInr,
          dueDateLabel,
          isTrial: restaurant.accountStatus === 'trial',
          supportEmail: 'hello@dinegrowth.in',
        })
        await sendEmail({
          to: restaurant.notificationEmail,
          subject: mail.subject,
          html: mail.html,
          restaurantId: restaurant.id,
          kind: 'renewal_reminder',
        })
        await db
          .update(restaurants)
          .set({ renewalRemindedAt: new Date() })
          .where(eq(restaurants.id, restaurant.id))
        renewalsSent += 1
      }
    }
  } catch (err) {
    console.log('[v0] renewal reminder check skipped:', (err as Error).message)
  }

  // Keep Neon message_logs lean (latest 100 rows); archive older rows to Google Sheets if configured.
  const archiveStart = Date.now()
  const archiveResult = await archiveOverflowEmailLogs(100).catch((err) => ({
    ok: false,
    archived: 0,
    error: (err as Error).message,
  }))
  const archiveDurationMs = Date.now() - archiveStart

  if (archiveResult.archived > 0 || !archiveResult.ok) {
    await appendJobRun({
      jobKey: 'sheet_archive',
      status: archiveResult.ok ? 'ok' : 'failed',
      durationMs: archiveDurationMs,
      summary: { archived: archiveResult.archived },
      error: archiveResult.ok ? null : (archiveResult as { error?: string }).error ?? 'Archive failed',
    })
  }

  await appendJobRun({
    jobKey: 'cron_reminders',
    status: 'ok',
    durationMs: Date.now() - startedAt,
    summary: { checked: candidates.length, reminders, checkins, renewalsSent },
  })

  // Daily PDF Infrastructure Health Report at 09:00 IST (03:30 UTC) — zero PDF data saved to DB!
  // Hourly cron hits once per UTC hour; UTC hour 3 = 08:30–09:29 IST (exactly once daily).
  let dailyReportSent = false
  const utcHour = new Date(now).getUTCHours()
  if (utcHour === 3) {
    try {
      const reportRes = await generateAndSendDailyInfraReport({ syncSource: 'cron_piggyback' })
      dailyReportSent = reportRes.ok
    } catch {
      // Non-fatal daily report hook
    }
  }

  // Piggyback a lightweight R2 infra snapshot ONLY if > 6h stale (Neon is ALREADY awake right now!).
  let infraCollected = dailyReportSent
  if (!dailyReportSent) {
    try {
      const prev = await readInfraSnapshot()
      const ageMs = prev?.lastSyncedAt ? Date.now() - Date.parse(prev.lastSyncedAt) : Infinity
      if (!Number.isFinite(ageMs) || ageMs >= 6 * 3_600_000) {
        await collectInfrastructureSnapshot({
          syncSource: 'cron_piggyback',
          includeDbQuery: true,
          sendAlertEmails: true,
        })
        infraCollected = true
      }
    } catch {
      // Non-fatal monitoring hook
    }
  }

  return Response.json({
    ok: true,
    date: today,
    checked: candidates.length,
    remindersSent: reminders,
    checkinsSent: checkins,
    renewalsSent,
    archivedEmailLogs: archiveResult.archived,
    infraCollected,
    dailyReportSent,
  })
}

export const dynamic = 'force-dynamic'
export const revalidate = 0
