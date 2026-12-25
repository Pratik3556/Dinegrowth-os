'use server'

import { revalidatePath } from 'next/cache'
import { headers } from 'next/headers'
import { and, eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { bookings, guests } from '@/lib/db/schema'
import { authorize } from '@/lib/auth/context'
import { requireFeature } from '@/lib/plan-features'
import { sendWhatsApp } from '@/lib/whatsapp'
import { sendEmail } from '@/lib/email/brevo'
import { reviewCheckinEmail } from '@/lib/email/templates'
import { formatDateLabel, formatTimeLabel } from '@/lib/format'
import { resolveAppUrl } from '@/lib/urls'

export type CheckinResult = { ok: true; channel: 'whatsapp' | 'email' } | { ok: false; error: string }

export async function sendReviewCheckin(bookingId: string): Promise<CheckinResult> {
  let context
  try {
    context = await authorize('reviews:write')
  } catch (error) {
    return { ok: false, error: (error as Error).message }
  }
  const gate = await requireFeature(context.restaurant.id, 'reviews')
  if (!gate.ok) return gate

  const [row] = await db
    .select({ booking: bookings, guest: guests })
    .from(bookings)
    .leftJoin(guests, eq(guests.id, bookings.guestId))
    .where(and(eq(bookings.id, bookingId), eq(bookings.restaurantId, context.restaurant.id)))
    .limit(1)

  if (!row) return { ok: false, error: 'That booking no longer exists.' }
  const { booking, guest } = row

  if (!['completed', 'seated'].includes(booking.status)) {
    return { ok: false, error: 'Check-ins can only be sent after the guests have been seated.' }
  }
  if (booking.followUpSentAt) {
    return { ok: false, error: 'A check-in was already sent for this visit.' }
  }

  const appUrl = resolveAppUrl(await headers())
  const reviewUrl = `${appUrl}/r/${context.restaurant.slug}/review?b=${booking.code}`
  const dateLabel = formatDateLabel(booking.bookingDate)

  if (guest?.marketingOptIn) {
    const result = await sendWhatsApp({
      to: booking.guestPhone,
      restaurantId: context.restaurant.id,
      kind: 'review_checkin',
      guestId: booking.guestId,
      bookingId: booking.id,
      body: `How was your visit to ${context.restaurant.name}? Tap to rate 1–5: ${reviewUrl}${context.restaurant.googleReviewUrl ? ' — if we did well, you can share it on Google in one more tap.' : ''}`,
    })
    if (result.status === 'failed') {
      return { ok: false, error: result.error ?? 'WhatsApp could not send the check-in.' }
    }
    await db
      .update(bookings)
      .set({ followUpSentAt: new Date(), updatedAt: new Date() })
      .where(eq(bookings.id, booking.id))
    revalidatePath('/dashboard/reviews')
    revalidatePath('/dashboard/bookings')
    return { ok: true, channel: 'whatsapp' }
  }

  if (booking.guestEmail) {
    const mail = reviewCheckinEmail({
      restaurantName: context.restaurant.name,
      guestName: booking.guestName,
      reviewUrl,
    })
    const result = await sendEmail({
      to: booking.guestEmail,
      toName: booking.guestName,
      subject: mail.subject,
      html: mail.html,
      restaurantId: context.restaurant.id,
      kind: 'review_checkin',
      guestId: booking.guestId,
      bookingId: booking.id,
    })
    if (result.status === 'failed') {
      return { ok: false, error: result.error ?? 'Email could not send the check-in.' }
    }
    await db
      .update(bookings)
      .set({ followUpSentAt: new Date(), updatedAt: new Date() })
      .where(eq(bookings.id, booking.id))
    revalidatePath('/dashboard/reviews')
    revalidatePath('/dashboard/bookings')
    return { ok: true, channel: 'email' }
  }

  return {
    ok: false,
    error: `No consented channel for ${booking.guestName} (${dateLabel}, ${formatTimeLabel(booking.bookingTime)}). Capture WhatsApp opt-in or an email first.`,
  }
}
