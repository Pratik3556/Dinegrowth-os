import { and, asc, eq, inArray, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import {
  bookingSettings,
  bookings,
  enquiries,
  guests,
  menuCategories,
  menuItems,
  restaurants,
  trackingEvents,
  trackingLinks,
  type BookingSettingsRow,
  type ModifierGroup,
  type Restaurant,
} from '@/lib/db/schema'
import { istDateString, istTimeString } from '@/lib/format'
import {
  ACTIVE_BOOKING_STATUSES,
  BOOKING_ERROR_COPY,
  bookingCode,
  generateSlots,
  isSlotAvailable,
  validateBookingSlot,
  type SlotRules,
} from '@/lib/bookings'
import { formatDateLabel, formatTimeLabel } from '@/lib/format'
import { sendEmail } from '@/lib/email/brevo'
import {
  bookingConfirmationEmail,
  bookingNotificationEmail,
  enquiryNotificationEmail,
} from '@/lib/email/templates'
import { sendWhatsApp } from '@/lib/whatsapp'
import type { z } from 'zod'
import type { enquirySchema, publicBookingSchema } from '@/lib/validation'

export type PublicMenuCategory = {
  id: string
  name: string
  description: string | null
  items: Array<{
    id: string
    name: string
    description: string | null
    priceInr: number
    diet: 'veg' | 'non_veg' | 'egg' | 'jain'
    isJain: boolean
    spiceLevel: number
    allergens: string[]
    isAvailable: boolean
    isSignature: boolean
    modifierGroups?: ModifierGroup[]
    dailyStock?: number | null
    stockRemaining?: number | null
  }>
}

export type PublicRestaurantView = {
  id: string
  slug: string
  name: string
  city: string
  locality: string | null
  cuisine: string
  format: string
  description: string | null
  phone: string
  whatsappNumber: string
  googleReviewUrl: string | null
  googleMapsUrl: string | null
  logoUrl: string | null
  coverImageUrl: string | null
  operatingHours: string | null
  isAcceptingBookings: boolean
}

export function toRestaurantView(r: Restaurant): PublicRestaurantView {
  return {
    id: r.id,
    slug: r.slug,
    name: r.name,
    city: r.city,
    locality: r.locality,
    cuisine: r.cuisine,
    format: r.format,
    description: r.description,
    phone: r.phone,
    whatsappNumber: r.whatsappNumber,
    googleReviewUrl: r.googleReviewUrl,
    googleMapsUrl: r.googleMapsUrl,
    logoUrl: r.logoUrl,
    coverImageUrl: r.coverImageUrl,
    operatingHours: r.operatingHours,
    isAcceptingBookings: r.isAcceptingBookings,
  }
}

export async function getPublicRestaurant(slug: string): Promise<Restaurant | null> {
  const [row] = await db.select().from(restaurants).where(eq(restaurants.slug, slug)).limit(1)
  return row ?? null
}

export async function getPublicMenu(restaurantId: string): Promise<PublicMenuCategory[]> {
  const [categories, items] = await Promise.all([
    db
      .select()
      .from(menuCategories)
      .where(and(eq(menuCategories.restaurantId, restaurantId), eq(menuCategories.isActive, true)))
      .orderBy(asc(menuCategories.sortOrder), asc(menuCategories.createdAt)),
    db
      .select()
      .from(menuItems)
      .where(eq(menuItems.restaurantId, restaurantId))
      .orderBy(asc(menuItems.sortOrder), asc(menuItems.createdAt)),
  ])

  const nowIst = new Date(Date.now() + 5.5 * 60 * 60 * 1000)
  const istDayOfWeek = nowIst.getUTCDay() // 0 = Sun ... 6 = Sat
  const istTime = istTimeString() // "HH:MM"
  const todayIst = istDateString()

  return categories
    .filter((category) => {
      // Combo / Happy Hour time-based visibility
      if (category.availableDays && category.availableDays.length > 0) {
        if (!category.availableDays.includes(istDayOfWeek)) return false
      }
      if (category.availableStart && category.availableEnd) {
        if (category.availableStart <= category.availableEnd) {
          if (istTime < category.availableStart || istTime > category.availableEnd) return false
        } else {
          // Overnight window (e.g. 22:00 - 02:00)
          if (istTime < category.availableStart && istTime > category.availableEnd) return false
        }
      }
      return true
    })
    .map((category) => ({
      id: category.id,
      name: category.name,
      description: category.description,
      items: items
        .filter((item) => item.categoryId === category.id)
        .map((item) => {
          const remaining =
            item.dailyStock !== null && item.dailyStock > 0
              ? item.stockResetDate === todayIst
                ? (item.stockRemaining ?? item.dailyStock)
                : item.dailyStock
              : null
          return {
            id: item.id,
            name: item.name,
            description: item.description,
            priceInr: item.priceInr,
            diet: item.diet,
            isJain: item.isJain,
            spiceLevel: item.spiceLevel,
            allergens: item.allergens ?? [],
            isAvailable: item.isAvailable && (remaining === null || remaining > 0),
            isSignature: item.isSignature,
            modifierGroups: item.modifierGroups ?? [],
            dailyStock: item.dailyStock,
            stockRemaining: remaining,
          }
        }),
    }))
    .filter((category) => category.items.length > 0)
}

export async function getBookingSettingsRow(restaurantId: string): Promise<BookingSettingsRow | null> {
  const [row] = await db
    .select()
    .from(bookingSettings)
    .where(eq(bookingSettings.restaurantId, restaurantId))
    .limit(1)
  return row ?? null
}

export function toSlotRules(settings: BookingSettingsRow): SlotRules {
  return {
    slotIntervalMinutes: settings.slotIntervalMinutes,
    maxCoversPerSlot: settings.maxCoversPerSlot,
    maxPartySize: settings.maxPartySize,
    minPartySize: settings.minPartySize,
    serviceWindows: settings.serviceWindows,
    blackoutDates: settings.blackoutDates ?? [],
    advanceDays: settings.advanceDays,
  }
}

export const DEFAULT_SLOT_RULES: SlotRules = {
  slotIntervalMinutes: 30,
  maxCoversPerSlot: 24,
  maxPartySize: 12,
  minPartySize: 1,
  serviceWindows: [
    { name: 'Lunch', start: '12:00', end: '15:00' },
    { name: 'Dinner', start: '19:00', end: '23:00' },
  ],
  blackoutDates: [],
  advanceDays: 30,
}

export type SlotAvailability = {
  time: string
  label: string
  windowName: string
  available: boolean
  remainingCovers: number
}

export async function listSlotAvailability(
  restaurantId: string,
  rules: SlotRules,
  date: string,
  partySize: number,
): Promise<SlotAvailability[]> {
  const slots = generateSlots(rules, date)
  if (slots.length === 0) return []

  const rows = await db
    .select({
      time: bookings.bookingTime,
      covers: sql<number>`coalesce(sum(${bookings.partySize}), 0)::int`,
    })
    .from(bookings)
    .where(
      and(
        eq(bookings.restaurantId, restaurantId),
        eq(bookings.bookingDate, date),
        inArray(bookings.status, [...ACTIVE_BOOKING_STATUSES]),
      ),
    )
    .groupBy(bookings.bookingTime)

  const coversByTime = new Map(rows.map((r) => [r.time, Number(r.covers)]))

  return slots.map((slot) => {
    const covers = coversByTime.get(slot.time) ?? 0
    return {
      ...slot,
      available: isSlotAvailable(rules, covers, partySize),
      remainingCovers: Math.max(0, rules.maxCoversPerSlot - covers),
    }
  })
}

function channelToSource(channel: string): 'website' | 'qr' | 'whatsapp' {
  if (channel === 'whatsapp') return 'whatsapp'
  if (channel === 'table_tent' || channel === 'takeaway_flyer' || channel === 'review_stand') return 'qr'
  return 'website'
}

/** Resolves a tracked link code scoped to a single restaurant. */
export async function resolveTrackingLink(restaurantId: string, code: string | undefined) {
  if (!code) return null
  const [link] = await db
    .select()
    .from(trackingLinks)
    .where(and(eq(trackingLinks.code, code), eq(trackingLinks.restaurantId, restaurantId)))
    .limit(1)
  return link ?? null
}

export type PublicBookingInput = z.infer<typeof publicBookingSchema>

export type BookTableResult =
  | {
      ok: true
      booking: {
        id: string
        code: string
        guestName: string
        partySize: number
        date: string
        time: string
        status: string
      }
    }
  | { ok: false; error: string; status: number }

/**
 * Creates a direct booking inside a transaction guarded by a per-restaurant/date advisory lock,
 * so concurrent requests cannot oversell the same slot.
 */
export async function bookTable(
  restaurant: Restaurant,
  input: PublicBookingInput,
): Promise<BookTableResult> {
  if (!restaurant.isAcceptingBookings) {
    return { ok: false, error: 'Online bookings are paused right now. Please call us to reserve.', status: 409 }
  }

  const settings = await getBookingSettingsRow(restaurant.id)
  const rules = settings ? toSlotRules(settings) : DEFAULT_SLOT_RULES
  const link = await resolveTrackingLink(restaurant.id, input.linkCode)

  const dateLabel = formatDateLabel(input.date, { year: true })
  const timeLabel = formatTimeLabel(input.time)

  try {
    const outcome = await db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`booking:${restaurant.id}:${input.date}`}))`)

      const [coverRow] = await tx
        .select({ covers: sql<number>`coalesce(sum(${bookings.partySize}), 0)::int` })
        .from(bookings)
        .where(
          and(
            eq(bookings.restaurantId, restaurant.id),
            eq(bookings.bookingDate, input.date),
            eq(bookings.bookingTime, input.time),
            inArray(bookings.status, [...ACTIVE_BOOKING_STATUSES]),
          ),
        )

      const validation = validateBookingSlot(
        rules,
        { date: input.date, time: input.time, partySize: input.partySize },
        Number(coverRow?.covers ?? 0),
      )
      if (!validation.ok) {
        return { ok: false as const, error: BOOKING_ERROR_COPY[validation.error], status: 409 }
      }

      const [guest] = await tx
        .insert(guests)
        .values({
          restaurantId: restaurant.id,
          phone: input.phone,
          name: input.guestName,
          email: input.email ?? null,
          marketingOptIn: input.marketingOptIn ?? false,
          source: link?.label ?? input.source ?? 'website',
        })
        .onConflictDoUpdate({
          target: [guests.restaurantId, guests.phone],
          set: {
            name: input.guestName,
            email: sql`coalesce(${input.email ?? null}, ${guests.email})`,
            marketingOptIn: sql`${guests.marketingOptIn} or ${input.marketingOptIn ?? false}`,
            updatedAt: new Date(),
          },
        })
        .returning()

      let booking: typeof bookings.$inferSelect | undefined
      for (let attempt = 0; attempt < 5 && !booking; attempt++) {
        const inserted = await tx
          .insert(bookings)
          .values({
            restaurantId: restaurant.id,
            guestId: guest!.id,
            code: bookingCode(),
            guestName: input.guestName,
            guestPhone: input.phone,
            guestEmail: input.email ?? null,
            partySize: input.partySize,
            bookingDate: input.date,
            bookingTime: input.time,
            status: 'confirmed',
            occasion: input.occasion || null,
            notes: input.notes || null,
            source: link ? channelToSource(link.channel) : input.source ?? 'website',
            trackingLinkId: link?.id ?? null,
            marketingOptIn: input.marketingOptIn ?? false,
          })
          .onConflictDoNothing({ target: bookings.code })
          .returning()
        booking = inserted[0]
      }

      if (!booking) throw new Error('Could not allocate a booking reference')

      if (link) {
        await tx
          .update(trackingLinks)
          .set({ conversions: sql`${trackingLinks.conversions} + 1` })
          .where(eq(trackingLinks.id, link.id))
        await tx.insert(trackingEvents).values({
          restaurantId: restaurant.id,
          trackingLinkId: link.id,
          type: 'booking',
          metadata: { bookingId: booking.id, partySize: input.partySize, channel: link.channel },
        })
      }

      return { ok: true as const, booking }
    })

    if (!outcome.ok) return outcome

    const { booking } = outcome

    const tasks: Promise<unknown>[] = []

    if (input.email) {
      const guestMail = bookingConfirmationEmail({
        restaurantName: restaurant.name,
        guestName: booking.guestName,
        code: booking.code,
        dateLabel,
        timeLabel,
        partySize: booking.partySize,
        mapsUrl: restaurant.googleMapsUrl,
        restaurantPhone: restaurant.phone,
      })
      tasks.push(
        sendEmail({
          to: input.email,
          toName: booking.guestName,
          subject: guestMail.subject,
          html: guestMail.html,
          replyTo: { email: restaurant.notificationEmail, name: restaurant.name },
          restaurantId: restaurant.id,
          kind: 'booking_confirmation',
          guestId: booking.guestId,
          bookingId: booking.id,
        }),
      )
    }

    const notifyMail = bookingNotificationEmail({
      restaurantName: restaurant.name,
      code: booking.code,
      guestName: booking.guestName,
      guestPhone: booking.guestPhone,
      guestEmail: booking.guestEmail,
      partySize: booking.partySize,
      dateLabel,
      timeLabel,
      occasion: booking.occasion,
      notes: booking.notes,
      source: booking.source,
    })
    tasks.push(
      sendEmail({
        to: restaurant.notificationEmail,
        subject: notifyMail.subject,
        html: notifyMail.html,
        replyTo: input.email ? { email: input.email, name: booking.guestName } : undefined,
        restaurantId: restaurant.id,
        kind: 'booking_notification',
        bookingId: booking.id,
      }),
    )

    tasks.push(
      sendWhatsApp({
        to: booking.guestPhone,
        restaurantId: restaurant.id,
        kind: 'booking_confirmation',
        guestId: booking.guestId,
        bookingId: booking.id,
        body: `Table confirmed at ${restaurant.name} — ${booking.partySize} guests on ${dateLabel} at ${timeLabel}. Ref ${booking.code}.${restaurant.googleMapsUrl ? ` Directions: ${restaurant.googleMapsUrl}` : ''}`,
      }),
    )

    await Promise.allSettled(tasks)

    return {
      ok: true,
      booking: {
        id: booking.id,
        code: booking.code,
        guestName: booking.guestName,
        partySize: booking.partySize,
        date: booking.bookingDate,
        time: booking.bookingTime,
        status: booking.status,
      },
    }
  } catch (error) {
    console.log('[v0] bookTable failed:', (error as Error).message)
    return { ok: false, error: 'We could not save that booking. Please try again or call us.', status: 500 }
  }
}

export type PublicEnquiryInput = z.infer<typeof enquirySchema>

export async function submitEnquiry(
  restaurant: Restaurant,
  input: PublicEnquiryInput,
  linkCode?: string,
): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  try {
    const link = await resolveTrackingLink(restaurant.id, linkCode)
    const [row] = await db
      .insert(enquiries)
      .values({
        restaurantId: restaurant.id,
        name: input.name,
        phone: input.phone,
        email: input.email ?? null,
        kind: input.kind,
        preferredDate: input.preferredDate || null,
        partySize: input.partySize ?? null,
        message: input.message,
        source: link?.label ?? 'website',
        trackingLinkId: link?.id ?? null,
      })
      .returning({ id: enquiries.id })

    if (link) {
      await db
        .update(trackingLinks)
        .set({ conversions: sql`${trackingLinks.conversions} + 1` })
        .where(eq(trackingLinks.id, link.id))
      await db.insert(trackingEvents).values({
        restaurantId: restaurant.id,
        trackingLinkId: link.id,
        type: 'enquiry',
        metadata: { enquiryId: row!.id, kind: input.kind },
      })
    }

    const mail = enquiryNotificationEmail({
      restaurantName: restaurant.name,
      name: input.name,
      phone: input.phone,
      email: input.email,
      kind: input.kind,
      preferredDate: input.preferredDate,
      partySize: input.partySize,
      message: input.message,
    })
    await sendEmail({
      to: restaurant.notificationEmail,
      subject: mail.subject,
      html: mail.html,
      replyTo: input.email ? { email: input.email, name: input.name } : undefined,
      restaurantId: restaurant.id,
      kind: 'enquiry_notification',
    })

    return { ok: true, id: row!.id }
  } catch (error) {
    console.log('[v0] submitEnquiry failed:', (error as Error).message)
    return { ok: false, error: 'We could not send that enquiry. Please WhatsApp us instead.' }
  }
}
