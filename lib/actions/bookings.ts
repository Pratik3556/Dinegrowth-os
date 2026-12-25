'use server'

import { revalidatePath } from 'next/cache'
import { and, eq, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { bookingSettings, bookings, enquiries, guests } from '@/lib/db/schema'
import { authorize } from '@/lib/auth/context'
import { bookingSettingsSchema, bookingStatusValues } from '@/lib/validation'

export type BookingActionResult = { ok: true } | { ok: false; error: string }

export async function updateBookingStatus(
  id: string,
  status: (typeof bookingStatusValues)[number],
): Promise<BookingActionResult> {
  if (!bookingStatusValues.includes(status)) {
    return { ok: false, error: 'Unknown booking status.' }
  }
  let context
  try {
    context = await authorize('bookings:write')
  } catch (error) {
    return { ok: false, error: (error as Error).message }
  }
  const restaurantId = context.restaurant.id

  try {
    const result = await db.transaction(async (tx) => {
      const [booking] = await tx
        .select()
        .from(bookings)
        .where(and(eq(bookings.id, id), eq(bookings.restaurantId, restaurantId)))
        .limit(1)
        .for('update')
      if (!booking) return { ok: false as const, error: 'That booking no longer exists.' }
      if (booking.status === status) return { ok: true as const }

      await tx
        .update(bookings)
        .set({ status, updatedAt: new Date() })
        .where(and(eq(bookings.id, id), eq(bookings.restaurantId, restaurantId)))

      // A completed visit is the only event that counts toward guest loyalty.
      if (status === 'completed' && booking.status !== 'completed' && booking.guestId) {
        await tx
          .update(guests)
          .set({
            visitCount: sql`${guests.visitCount} + 1`,
            lastVisitAt: new Date(),
            updatedAt: new Date(),
          })
          .where(and(eq(guests.id, booking.guestId), eq(guests.restaurantId, restaurantId)))
      }

      return { ok: true as const }
    })

    if (result.ok) {
      revalidatePath('/dashboard/bookings')
      revalidatePath('/dashboard')
    }
    return result
  } catch (error) {
    console.log('[v0] updateBookingStatus failed:', (error as Error).message)
    return { ok: false, error: 'Could not update that booking. Please try again.' }
  }
}

export async function updateEnquiryStatus(
  id: string,
  status: 'new' | 'contacted' | 'closed',
): Promise<BookingActionResult> {
  if (!['new', 'contacted', 'closed'].includes(status)) {
    return { ok: false, error: 'Unknown enquiry status.' }
  }
  let context
  try {
    context = await authorize('bookings:write')
  } catch (error) {
    return { ok: false, error: (error as Error).message }
  }

  await db
    .update(enquiries)
    .set({ status, updatedAt: new Date() })
    .where(and(eq(enquiries.id, id), eq(enquiries.restaurantId, context.restaurant.id)))

  revalidatePath('/dashboard/bookings')
  revalidatePath('/dashboard')
  return { ok: true }
}

export type BookingRulesInput = {
  slotIntervalMinutes: number
  maxCoversPerSlot: number
  minPartySize: number
  maxPartySize: number
  advanceDays: number
  serviceWindows: Array<{ name: string; start: string; end: string }>
  blackoutDates: string[]
}

export async function updateBookingSettings(input: unknown): Promise<BookingActionResult> {
  let context
  try {
    context = await authorize('settings:write')
  } catch (error) {
    return { ok: false, error: (error as Error)?.message ?? 'Not allowed.' }
  }
  const parsed = bookingSettingsSchema.safeParse(input)
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? 'Check the booking rules.' }
  }
  const data = parsed.data
  if (data.minPartySize > data.maxPartySize) {
    return { ok: false, error: 'Minimum party size cannot be larger than the maximum.' }
  }
  for (const window of data.serviceWindows) {
    if (window.start >= window.end) {
      return { ok: false, error: `“${window.name}” should end after it starts.` }
    }
  }

  try {
    await db
      .insert(bookingSettings)
      .values({
        restaurantId: context.restaurant.id,
        slotIntervalMinutes: data.slotIntervalMinutes,
        maxCoversPerSlot: data.maxCoversPerSlot,
        minPartySize: data.minPartySize,
        maxPartySize: data.maxPartySize,
        advanceDays: data.advanceDays,
        autoConfirm: data.autoConfirm,
        serviceWindows: data.serviceWindows,
        blackoutDates: data.blackoutDates ?? [],
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: bookingSettings.restaurantId,
        set: {
          slotIntervalMinutes: data.slotIntervalMinutes,
          maxCoversPerSlot: data.maxCoversPerSlot,
          minPartySize: data.minPartySize,
          maxPartySize: data.maxPartySize,
          advanceDays: data.advanceDays,
          autoConfirm: data.autoConfirm,
          serviceWindows: data.serviceWindows,
          blackoutDates: data.blackoutDates ?? [],
          updatedAt: new Date(),
        },
      })

    revalidatePath('/dashboard/bookings')
    revalidatePath(`/r/${context.restaurant.slug}`)
    return { ok: true }
  } catch (error) {
    console.log('[v0] updateBookingSettings failed:', (error as Error).message)
    return { ok: false, error: 'Could not save the booking rules. Please try again.' }
  }
}
