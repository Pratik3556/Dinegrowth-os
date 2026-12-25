import { and, eq, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import {
  bookings,
  feedbackResponses,
  guests,
  trackingEvents,
  type Restaurant,
} from '@/lib/db/schema'
import { normalizeIndianPhone } from '@/lib/phone'
import { sendEmail } from '@/lib/email/brevo'
import { feedbackAlertEmail } from '@/lib/email/templates'

export type FeedbackInput = {
  rating: number
  comment?: string
  guestName?: string
  phone?: string
  bookingCode?: string
  channel: 'public' | 'whatsapp' | 'email'
}

export type FeedbackResult =
  | { ok: true; id: string; googleUrl: string | null; escalated: boolean }
  | { ok: false; error: string }

/**
 * Stores a 1-5 rating. Ratings of 4-5 get a Google review link; 1-3 go to a private comment box
 * and alert the restaurant's notification inbox. No incentive or gating is applied to low scores.
 */
export async function recordFeedback(
  restaurant: Restaurant,
  input: FeedbackInput,
): Promise<FeedbackResult> {
  if (!Number.isInteger(input.rating) || input.rating < 1 || input.rating > 5) {
    return { ok: false, error: 'Rating must be between 1 and 5.' }
  }
  const comment = input.comment?.trim().slice(0, 800) || null
  const phone = normalizeIndianPhone(input.phone ?? null)

  try {
    let guestId: string | null = null
    if (phone) {
      const [existing] = await db
        .select({ id: guests.id })
        .from(guests)
        .where(and(eq(guests.restaurantId, restaurant.id), eq(guests.phone, phone)))
        .limit(1)
      if (existing) {
        guestId = existing.id
      } else {
        const [created] = await db
          .insert(guests)
          .values({
            restaurantId: restaurant.id,
            phone,
            name: input.guestName?.trim().slice(0, 80) || null,
            source: 'review_checkin',
          })
          .onConflictDoUpdate({
            target: [guests.restaurantId, guests.phone],
            set: { updatedAt: new Date() },
          })
          .returning({ id: guests.id })
        guestId = created?.id ?? null
      }
    }

    let bookingId: string | null = null
    if (input.bookingCode) {
      const [booking] = await db
        .select({ id: bookings.id, guestId: bookings.guestId })
        .from(bookings)
        .where(and(eq(bookings.restaurantId, restaurant.id), eq(bookings.code, input.bookingCode)))
        .limit(1)
      if (booking) {
        bookingId = booking.id
        guestId = guestId ?? booking.guestId
      }
    }

    const isLow = input.rating <= 3
    const [row] = await db
      .insert(feedbackResponses)
      .values({
        restaurantId: restaurant.id,
        guestId,
        bookingId,
        channel: input.channel,
        rating: input.rating,
        comment,
        alertedManager: false,
      })
      .returning({ id: feedbackResponses.id })

    let escalated = false
    if (isLow && comment) {
      const mail = feedbackAlertEmail({
        restaurantName: restaurant.name,
        guestName: input.guestName,
        guestPhone: phone ?? 'Not shared',
        rating: input.rating,
        comment,
      })
      const sent = await sendEmail({
        to: restaurant.notificationEmail,
        subject: mail.subject,
        html: mail.html,
        restaurantId: restaurant.id,
        kind: 'feedback_alert',
        guestId,
        bookingId,
      })
      escalated = sent.status === 'sent' || sent.status === 'dry_run'
      if (escalated) {
        await db
          .update(feedbackResponses)
          .set({ alertedManager: true })
          .where(eq(feedbackResponses.id, row!.id))
      }
    }

    const googleUrl =
      !isLow && restaurant.googleReviewUrl
        ? `/api/public/${restaurant.slug}/review-click?f=${row!.id}`
        : null

    return { ok: true, id: row!.id, googleUrl, escalated }
  } catch (error) {
    console.log('[v0] recordFeedback failed:', (error as Error).message)
    return { ok: false, error: 'We could not save your feedback. Please try again.' }
  }
}

/** Marks the Google click on a 4-5 star response and returns the destination, or null. */
export async function resolveReviewRedirect(
  restaurant: Restaurant,
  feedbackId: string,
): Promise<string | null> {
  if (!restaurant.googleReviewUrl) return null
  const [row] = await db
    .select({ id: feedbackResponses.id, rating: feedbackResponses.rating })
    .from(feedbackResponses)
    .where(
      and(eq(feedbackResponses.id, feedbackId), eq(feedbackResponses.restaurantId, restaurant.id)),
    )
    .limit(1)
  if (!row || row.rating < 4) return null

  await db
    .update(feedbackResponses)
    .set({ googleClickAt: new Date() })
    .where(eq(feedbackResponses.id, row.id))

  await db.insert(trackingEvents).values({
    restaurantId: restaurant.id,
    type: 'review_click',
    metadata: { feedbackId: row.id, source: 'review_booster' },
  })

  return restaurant.googleReviewUrl
}

/** Used by the T+2h cron to open a check-in conversation for completed visits. */
export async function markReviewCheckinSent(bookingId: string): Promise<void> {
  await db
    .update(bookings)
    .set({ followUpSentAt: sql`now()`, updatedAt: new Date() })
    .where(eq(bookings.id, bookingId))
}
