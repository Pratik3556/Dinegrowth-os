import { and, eq, inArray, ne } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '@/lib/db'
import {
  agencyInvoices,
  bookingSettings,
  bookings,
  enquiries,
  feedbackResponses,
  financeEntries,
  guests,
  menuCategories,
  menuItems,
  messageLogs,
  orderEvents,
  orderItems,
  orders,
  restaurantMembers,
  restaurantTables,
  restaurants,
  serviceRequests,
  staffShifts,
  subscriptions,
  tableSessions,
  teamInvites,
  trackingEvents,
  trackingLinks,
  users,
  vouchers,
  whatsappRules,
} from '@/lib/db/schema'
import {
  base64ToUint8,
  deleteRestaurantMediaPrefix,
  exportRestaurantMedia,
  isSafeMediaKey,
  putMediaObject,
  type ExportedMediaObject,
} from '@/lib/storage/r2'

export const BACKUP_FORMAT = 'dinegrowth-backup' as const
export const BACKUP_VERSION = 1 as const

const mediaEntrySchema = z.object({
  key: z.string().min(1).max(512),
  contentType: z.string().min(1).max(128),
  size: z.number().int().min(0),
  base64: z.string(),
})

const genericRowSchema = z.record(z.string(), z.unknown())

export const restaurantBackupSchema = z.object({
  format: z.literal(BACKUP_FORMAT),
  version: z.literal(BACKUP_VERSION),
  exportedAt: z.string(),
  source: z.object({
    restaurantId: z.string().uuid(),
    slug: z.string().min(1),
    name: z.string().min(1),
    city: z.string().default(''),
  }),
  counts: z.record(z.string(), z.number().int().min(0)).default({}),
  mediaMeta: z
    .object({
      totalBytes: z.number().int().min(0).default(0),
      omitted: z.number().int().min(0).default(0),
    })
    .optional(),
  tables: z.object({
    restaurant: genericRowSchema,
    bookingSettings: genericRowSchema.nullable().optional(),
    subscription: genericRowSchema.nullable().optional(),
    users: z.array(genericRowSchema).default([]),
    restaurantMembers: z.array(genericRowSchema).default([]),
    teamInvites: z.array(genericRowSchema).default([]),
    menuCategories: z.array(genericRowSchema).default([]),
    menuItems: z.array(genericRowSchema).default([]),
    restaurantTables: z.array(genericRowSchema).default([]),
    guests: z.array(genericRowSchema).default([]),
    bookings: z.array(genericRowSchema).default([]),
    enquiries: z.array(genericRowSchema).default([]),
    vouchers: z.array(genericRowSchema).default([]),
    feedbackResponses: z.array(genericRowSchema).default([]),
    whatsappRules: z.array(genericRowSchema).default([]),
    messageLogs: z.array(genericRowSchema).default([]),
    trackingLinks: z.array(genericRowSchema).default([]),
    trackingEvents: z.array(genericRowSchema).default([]),
    tableSessions: z.array(genericRowSchema).default([]),
    orders: z.array(genericRowSchema).default([]),
    orderItems: z.array(genericRowSchema).default([]),
    orderEvents: z.array(genericRowSchema).default([]),
    serviceRequests: z.array(genericRowSchema).default([]),
    staffShifts: z.array(genericRowSchema).default([]),
    financeEntries: z.array(genericRowSchema).default([]),
    agencyInvoices: z.array(genericRowSchema).default([]),
  }),
  media: z.array(mediaEntrySchema).default([]),
})

export type RestaurantBackupPayload = z.infer<typeof restaurantBackupSchema> & {
  media: ExportedMediaObject[]
}

export type BackupPreviewSummary = {
  restaurantId: string
  slug: string
  name: string
  city: string
  exportedAt: string
  counts: {
    menuCategories: number
    menuItems: number
    tables: number
    orders: number
    tableSessions: number
    guests: number
    bookings: number
    enquiries: number
    reviews: number
    vouchers: number
    financeEntries: number
    staff: number
    invites: number
    shifts: number
    links: number
    mediaFiles: number
    mediaBytes: number
    mediaOmitted: number
    invoices: number
  }
}

function toDate(value: unknown): Date | null {
  if (value === null || value === undefined || value === '') return null
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value
  const d = new Date(String(value))
  return Number.isNaN(d.getTime()) ? null : d
}

function toDateReq(value: unknown): Date {
  return toDate(value) ?? new Date()
}

function strOrNull(value: unknown): string | null {
  if (value === null || value === undefined) return null
  return String(value)
}

function num(value: unknown, fallback = 0): number {
  const n = Number(value)
  return Number.isFinite(n) ? n : fallback
}

function bool(value: unknown, fallback = false): boolean {
  if (typeof value === 'boolean') return value
  return fallback
}

function rewriteMediaUrl(
  url: string | null | undefined,
  oldRestaurantId: string,
  targetRestaurantId: string,
): string | null {
  if (!url) return null
  if (oldRestaurantId === targetRestaurantId) return url
  return url.replaceAll(
    `/restaurants/${oldRestaurantId}/`,
    `/restaurants/${targetRestaurantId}/`,
  )
}

function rewriteMediaKey(
  key: string,
  oldRestaurantId: string,
  targetRestaurantId: string,
): string {
  if (oldRestaurantId === targetRestaurantId) return key
  return key.replace(
    `restaurants/${oldRestaurantId}/`,
    `restaurants/${targetRestaurantId}/`,
  )
}

async function insertInChunks<T>(
  rows: T[],
  chunkSize: number,
  fn: (chunk: T[]) => Promise<unknown>,
) {
  for (let i = 0; i < rows.length; i += chunkSize) {
    await fn(rows.slice(i, i + chunkSize))
  }
}

export async function exportRestaurantBackup(
  restaurantId: string,
): Promise<{ ok: true; backup: RestaurantBackupPayload; filename: string } | { ok: false; error: string }> {
  const [restaurant] = await db
    .select()
    .from(restaurants)
    .where(eq(restaurants.id, restaurantId))
    .limit(1)

  if (!restaurant) {
    return { ok: false, error: 'Sub-account not found.' }
  }

  // Sequential queries keep Neon serverless pool usage at 1 connection on Workers free tier
  const [bookingSetting] = await db
    .select()
    .from(bookingSettings)
    .where(eq(bookingSettings.restaurantId, restaurantId))
    .limit(1)

  const [subscription] = await db
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.restaurantId, restaurantId))
    .limit(1)

  const memberRows = await db
    .select()
    .from(restaurantMembers)
    .where(eq(restaurantMembers.restaurantId, restaurantId))

  const memberUserIds = [...new Set(memberRows.map((m) => m.userId))]
  const userRows =
    memberUserIds.length > 0
      ? await db
          .select({
            id: users.id,
            email: users.email,
            name: users.name,
            phone: users.phone,
            emailVerifiedAt: users.emailVerifiedAt,
            createdAt: users.createdAt,
            updatedAt: users.updatedAt,
          })
          .from(users)
          .where(inArray(users.id, memberUserIds))
      : []

  const inviteRows = await db.select().from(teamInvites).where(eq(teamInvites.restaurantId, restaurantId))
  const categoryRows = await db.select().from(menuCategories).where(eq(menuCategories.restaurantId, restaurantId))
  const itemRows = await db.select().from(menuItems).where(eq(menuItems.restaurantId, restaurantId))
  const tableRows = await db.select().from(restaurantTables).where(eq(restaurantTables.restaurantId, restaurantId))
  const guestRows = await db.select().from(guests).where(eq(guests.restaurantId, restaurantId))
  const bookingRows = await db.select().from(bookings).where(eq(bookings.restaurantId, restaurantId))
  const enquiryRows = await db.select().from(enquiries).where(eq(enquiries.restaurantId, restaurantId))
  const voucherRows = await db.select().from(vouchers).where(eq(vouchers.restaurantId, restaurantId))
  const feedbackRows = await db.select().from(feedbackResponses).where(eq(feedbackResponses.restaurantId, restaurantId))
  const waRuleRows = await db.select().from(whatsappRules).where(eq(whatsappRules.restaurantId, restaurantId))
  const msgLogRows = await db.select().from(messageLogs).where(eq(messageLogs.restaurantId, restaurantId))
  const linkRows = await db.select().from(trackingLinks).where(eq(trackingLinks.restaurantId, restaurantId))
  const eventRows = await db.select().from(trackingEvents).where(eq(trackingEvents.restaurantId, restaurantId))
  const sessionRows = await db.select().from(tableSessions).where(eq(tableSessions.restaurantId, restaurantId))
  const orderRows = await db.select().from(orders).where(eq(orders.restaurantId, restaurantId))
  const orderItemRows = await db.select().from(orderItems).where(eq(orderItems.restaurantId, restaurantId))
  const orderEventRows = await db.select().from(orderEvents).where(eq(orderEvents.restaurantId, restaurantId))
  const serviceReqRows = await db.select().from(serviceRequests).where(eq(serviceRequests.restaurantId, restaurantId))
  const shiftRows = await db.select().from(staffShifts).where(eq(staffShifts.restaurantId, restaurantId))
  const financeRows = await db.select().from(financeEntries).where(eq(financeEntries.restaurantId, restaurantId))
  const invoiceRows = await db.select().from(agencyInvoices).where(eq(agencyInvoices.restaurantId, restaurantId))

  const mediaExport = await exportRestaurantMedia(restaurantId)

  const counts = {
    menuCategories: categoryRows.length,
    menuItems: itemRows.length,
    tables: tableRows.length,
    orders: orderRows.length,
    orderItems: orderItemRows.length,
    orderEvents: orderEventRows.length,
    tableSessions: sessionRows.length,
    serviceRequests: serviceReqRows.length,
    guests: guestRows.length,
    bookings: bookingRows.length,
    enquiries: enquiryRows.length,
    reviews: feedbackRows.length,
    vouchers: voucherRows.length,
    financeEntries: financeRows.length,
    staff: memberRows.length,
    invites: inviteRows.length,
    shifts: shiftRows.length,
    links: linkRows.length,
    linkEvents: eventRows.length,
    whatsappRules: waRuleRows.length,
    messageLogs: msgLogRows.length,
    invoices: invoiceRows.length,
    mediaFiles: mediaExport.items.length,
  }

  const backup: RestaurantBackupPayload = {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    source: {
      restaurantId: restaurant.id,
      slug: restaurant.slug,
      name: restaurant.name,
      city: restaurant.city,
    },
    counts,
    mediaMeta: {
      totalBytes: mediaExport.totalBytes,
      omitted: mediaExport.omitted,
    },
    tables: {
      restaurant: restaurant as unknown as Record<string, unknown>,
      bookingSettings: (bookingSetting ?? null) as unknown as Record<string, unknown> | null,
      subscription: (subscription ?? null) as unknown as Record<string, unknown> | null,
      users: userRows as unknown as Record<string, unknown>[],
      restaurantMembers: memberRows as unknown as Record<string, unknown>[],
      teamInvites: inviteRows as unknown as Record<string, unknown>[],
      menuCategories: categoryRows as unknown as Record<string, unknown>[],
      menuItems: itemRows as unknown as Record<string, unknown>[],
      restaurantTables: tableRows as unknown as Record<string, unknown>[],
      guests: guestRows as unknown as Record<string, unknown>[],
      bookings: bookingRows as unknown as Record<string, unknown>[],
      enquiries: enquiryRows as unknown as Record<string, unknown>[],
      vouchers: voucherRows as unknown as Record<string, unknown>[],
      feedbackResponses: feedbackRows as unknown as Record<string, unknown>[],
      whatsappRules: waRuleRows as unknown as Record<string, unknown>[],
      messageLogs: msgLogRows as unknown as Record<string, unknown>[],
      trackingLinks: linkRows as unknown as Record<string, unknown>[],
      trackingEvents: eventRows as unknown as Record<string, unknown>[],
      tableSessions: sessionRows as unknown as Record<string, unknown>[],
      orders: orderRows as unknown as Record<string, unknown>[],
      orderItems: orderItemRows as unknown as Record<string, unknown>[],
      orderEvents: orderEventRows as unknown as Record<string, unknown>[],
      serviceRequests: serviceReqRows as unknown as Record<string, unknown>[],
      staffShifts: shiftRows as unknown as Record<string, unknown>[],
      financeEntries: financeRows as unknown as Record<string, unknown>[],
      agencyInvoices: invoiceRows as unknown as Record<string, unknown>[],
    },
    media: mediaExport.items,
  }

  const dateStamp = new Date().toISOString().slice(0, 10)
  const safeSlug = restaurant.slug.replace(/[^a-zA-Z0-9-]/g, '-').toLowerCase()
  return {
    ok: true,
    backup,
    filename: `dinegrowth-backup-${safeSlug}-${dateStamp}.json`,
  }
}

export async function restoreRestaurantBackup(
  rawPayload: unknown,
  options?: { targetRestaurantId?: string },
): Promise<
  | {
      ok: true
      restaurantId: string
      slug: string
      name: string
      mode: 'recreated' | 'restored_into_existing'
      restoredCounts: Record<string, number>
      restoredMedia: number
      skippedMedia: number
    }
  | { ok: false; error: string }
> {
  const parsed = restaurantBackupSchema.safeParse(rawPayload)
  if (!parsed.success) {
    return {
      ok: false,
      error: `Invalid backup file: ${parsed.error.issues[0]?.message ?? 'Unrecognized format.'}`,
    }
  }

  const backup = parsed.data
  const oldRestId = backup.source.restaurantId
  const t = backup.tables
  const restRow = t.restaurant

  const targetRestaurantId = options?.targetRestaurantId?.trim() || oldRestId
  const sourceSlug = String(restRow.slug ?? backup.source.slug).trim()
  const sourceName = String(restRow.name ?? backup.source.name).trim()

  if (!sourceSlug || !sourceName) {
    return { ok: false, error: 'Backup file is missing outlet name or slug.' }
  }

  // Validate target or check slug conflicts before touching any data
  let targetExisting: { id: string; slug: string; name: string } | null = null
  if (options?.targetRestaurantId) {
    const [found] = await db
      .select({ id: restaurants.id, slug: restaurants.slug, name: restaurants.name })
      .from(restaurants)
      .where(eq(restaurants.id, targetRestaurantId))
      .limit(1)
    if (!found) {
      return { ok: false, error: 'Target sub-account not found.' }
    }
    targetExisting = found
  } else {
    const [existingById] = await db
      .select({ id: restaurants.id, slug: restaurants.slug, name: restaurants.name })
      .from(restaurants)
      .where(eq(restaurants.id, oldRestId))
      .limit(1)

    if (existingById) {
      targetExisting = existingById
    } else {
      const [slugTaken] = await db
        .select({ id: restaurants.id, slug: restaurants.slug, name: restaurants.name })
        .from(restaurants)
        .where(and(eq(restaurants.slug, sourceSlug), ne(restaurants.id, oldRestId)))
        .limit(1)
      if (slugTaken) {
        return {
          ok: false,
          error: `An active sub-account already uses slug "${sourceSlug}" (${slugTaken.name}). Open that sub-account and use "Restore Backup" there instead.`,
        }
      }
    }
  }

  const effectiveSlug = targetExisting ? targetExisting.slug : sourceSlug
  const mode: 'recreated' | 'restored_into_existing' = targetExisting
    ? 'restored_into_existing'
    : 'recreated'

  // Validate media entries before writing anything
  const validMedia: Array<{ key: string; contentType: string; bytes: Uint8Array }> = []
  let skippedMedia = 0
  const expectedPrefix = `restaurants/${oldRestId}/`
  for (const item of backup.media) {
    if (!item.key.startsWith(expectedPrefix) || !isSafeMediaKey(item.key)) {
      skippedMedia += 1
      continue
    }
    const nextKey = rewriteMediaKey(item.key, oldRestId, targetRestaurantId)
    if (!isSafeMediaKey(nextKey)) {
      skippedMedia += 1
      continue
    }
    try {
      const bytes = base64ToUint8(item.base64)
      validMedia.push({ key: nextKey, contentType: item.contentType, bytes })
    } catch {
      skippedMedia += 1
    }
  }

  // Atomic DB restore
  await db.transaction(async (tx) => {
    // 1. Upsert users and map old user IDs -> live user IDs by email
    const userIdMap = new Map<string, string>()
    for (const rawUser of t.users) {
      const oldUid = String(rawUser.id ?? '').trim()
      const email = String(rawUser.email ?? '').trim().toLowerCase()
      if (!oldUid || !email) continue

      const [existingUser] = await tx
        .select({ id: users.id })
        .from(users)
        .where(eq(users.email, email))
        .limit(1)

      if (existingUser) {
        userIdMap.set(oldUid, existingUser.id)
        continue
      }

      const [inserted] = await tx
        .insert(users)
        .values({
          id: oldUid,
          email,
          name: strOrNull(rawUser.name),
          phone: strOrNull(rawUser.phone),
          emailVerifiedAt: toDate(rawUser.emailVerifiedAt),
          createdAt: toDateReq(rawUser.createdAt),
          updatedAt: toDateReq(rawUser.updatedAt),
        })
        .onConflictDoNothing()
        .returning({ id: users.id })

      if (inserted) {
        userIdMap.set(oldUid, inserted.id)
      } else {
        const [fallback] = await tx
          .select({ id: users.id })
          .from(users)
          .where(eq(users.email, email))
          .limit(1)
        if (fallback) userIdMap.set(oldUid, fallback.id)
      }
    }

    const mapUid = (value: unknown): string | null => {
      const id = strOrNull(value)
      if (!id) return null
      return userIdMap.get(id) ?? null
    }

    // 2. Upsert restaurant row (keeping target's id & slug when restoring into an existing outlet)
    const restaurantValues = {
      id: targetRestaurantId,
      slug: effectiveSlug,
      name: String(restRow.name ?? sourceName),
      city: String(restRow.city ?? backup.source.city ?? 'Mumbai'),
      locality: strOrNull(restRow.locality),
      cuisine: String(restRow.cuisine ?? 'Multi-cuisine'),
      format: String(restRow.format ?? 'Full-service restaurant'),
      description: strOrNull(restRow.description),
      phone: String(restRow.phone ?? ''),
      whatsappNumber: String(restRow.whatsappNumber ?? ''),
      notificationEmail: String(restRow.notificationEmail ?? ''),
      googleReviewUrl: strOrNull(restRow.googleReviewUrl),
      googleMapsUrl: strOrNull(restRow.googleMapsUrl),
      logoUrl: rewriteMediaUrl(strOrNull(restRow.logoUrl), oldRestId, targetRestaurantId),
      coverImageUrl: rewriteMediaUrl(strOrNull(restRow.coverImageUrl), oldRestId, targetRestaurantId),
      operatingHours: strOrNull(restRow.operatingHours),
      gstin: strOrNull(restRow.gstin),
      isAcceptingBookings: bool(restRow.isAcceptingBookings, true),
      profileCompletedAt: toDate(restRow.profileCompletedAt),
      branding: (restRow.branding ?? {}) as typeof restaurants.$inferInsert.branding,
      socialLinks: (restRow.socialLinks ?? {}) as typeof restaurants.$inferInsert.socialLinks,
      orderConfig: (restRow.orderConfig ?? {}) as typeof restaurants.$inferInsert.orderConfig,
      ordersVersion: Math.max(1, num(restRow.ordersVersion, 1)),
      accountStatus: (String(restRow.accountStatus ?? 'active') as typeof restaurants.$inferInsert.accountStatus),
      agencyNotes: strOrNull(restRow.agencyNotes),
      onboardingToken: strOrNull(restRow.onboardingToken),
      renewalRemindedAt: toDate(restRow.renewalRemindedAt),
      createdAt: toDateReq(restRow.createdAt),
      updatedAt: new Date(),
    }

    if (targetExisting) {
      // Clear existing restaurant operational rows cleanly in safe dependency order before restoring
      await tx.delete(orderItems).where(eq(orderItems.restaurantId, targetRestaurantId))
      await tx.delete(orderEvents).where(eq(orderEvents.restaurantId, targetRestaurantId))
      await tx.delete(orders).where(eq(orders.restaurantId, targetRestaurantId))
      await tx.delete(tableSessions).where(eq(tableSessions.restaurantId, targetRestaurantId))
      await tx.delete(serviceRequests).where(eq(serviceRequests.restaurantId, targetRestaurantId))
      await tx.delete(teamInvites).where(eq(teamInvites.restaurantId, targetRestaurantId))
      await tx.delete(staffShifts).where(eq(staffShifts.restaurantId, targetRestaurantId))
      await tx.delete(restaurantMembers).where(eq(restaurantMembers.restaurantId, targetRestaurantId))
      await tx.delete(financeEntries).where(eq(financeEntries.restaurantId, targetRestaurantId))
      await tx.delete(feedbackResponses).where(eq(feedbackResponses.restaurantId, targetRestaurantId))
      await tx.delete(vouchers).where(eq(vouchers.restaurantId, targetRestaurantId))
      await tx.delete(bookings).where(eq(bookings.restaurantId, targetRestaurantId))
      await tx.delete(enquiries).where(eq(enquiries.restaurantId, targetRestaurantId))
      await tx.delete(guests).where(eq(guests.restaurantId, targetRestaurantId))
      await tx.delete(trackingEvents).where(eq(trackingEvents.restaurantId, targetRestaurantId))
      await tx.delete(trackingLinks).where(eq(trackingLinks.restaurantId, targetRestaurantId))
      await tx.delete(whatsappRules).where(eq(whatsappRules.restaurantId, targetRestaurantId))
      await tx.delete(messageLogs).where(eq(messageLogs.restaurantId, targetRestaurantId))
      await tx.delete(menuItems).where(eq(menuItems.restaurantId, targetRestaurantId))
      await tx.delete(menuCategories).where(eq(menuCategories.restaurantId, targetRestaurantId))
      await tx.delete(restaurantTables).where(eq(restaurantTables.restaurantId, targetRestaurantId))
      await tx.delete(bookingSettings).where(eq(bookingSettings.restaurantId, targetRestaurantId))
      await tx.delete(subscriptions).where(eq(subscriptions.restaurantId, targetRestaurantId))

      const { id: _ignoreId, ...updateFields } = restaurantValues
      await tx.update(restaurants).set(updateFields).where(eq(restaurants.id, targetRestaurantId))
    } else {
      await tx.insert(restaurants).values(restaurantValues)
    }

    // 3. Booking settings
    if (t.bookingSettings) {
      const bs = t.bookingSettings
      await tx.insert(bookingSettings).values({
        restaurantId: targetRestaurantId,
        slotIntervalMinutes: num(bs.slotIntervalMinutes, 30),
        maxCoversPerSlot: num(bs.maxCoversPerSlot, 24),
        maxPartySize: num(bs.maxPartySize, 12),
        minPartySize: num(bs.minPartySize, 1),
        serviceWindows: (bs.serviceWindows ?? []) as typeof bookingSettings.$inferInsert.serviceWindows,
        blackoutDates: (bs.blackoutDates ?? []) as string[],
        advanceDays: num(bs.advanceDays, 30),
        autoConfirm: bool(bs.autoConfirm, true),
        updatedAt: toDateReq(bs.updatedAt),
      })
    }

    // 4. Subscription
    if (t.subscription) {
      const sub = t.subscription
      await tx.insert(subscriptions).values({
        id: strOrNull(sub.id) ?? undefined,
        restaurantId: targetRestaurantId,
        plan: String(sub.plan ?? 'digital_setup') as typeof subscriptions.$inferInsert.plan,
        status: String(sub.status ?? 'trialing') as typeof subscriptions.$inferInsert.status,
        amountInr: num(sub.amountInr, 0),
        billingEmail: strOrNull(sub.billingEmail),
        billingName: strOrNull(sub.billingName),
        gstin: strOrNull(sub.gstin),
        razorpaySubscriptionId: strOrNull(sub.razorpaySubscriptionId),
        razorpayPaymentId: strOrNull(sub.razorpayPaymentId),
        currentPeriodStart: toDate(sub.currentPeriodStart),
        currentPeriodEnd: toDate(sub.currentPeriodEnd),
        createdAt: toDateReq(sub.createdAt),
        updatedAt: toDateReq(sub.updatedAt),
      })
    }

    // 5. Memberships (restores owner & all staff with original PIN hashes!)
    const memberValues = t.restaurantMembers
      .map((m) => {
        const uid = mapUid(m.userId)
        if (!uid) return null
        return {
          id: strOrNull(m.id) ?? undefined,
          restaurantId: targetRestaurantId,
          userId: uid,
          role: String(m.role ?? 'waiter') as typeof restaurantMembers.$inferInsert.role,
          pinHash: strOrNull(m.pinHash),
          createdAt: toDateReq(m.createdAt),
        }
      })
      .filter((v): v is NonNullable<typeof v> => v !== null)

    await insertInChunks(memberValues, 100, (chunk) =>
      tx.insert(restaurantMembers).values(chunk).onConflictDoNothing(),
    )

    // 6. Team invites
    const inviteValues = t.teamInvites.map((inv) => ({
      id: strOrNull(inv.id) ?? undefined,
      restaurantId: targetRestaurantId,
      email: String(inv.email ?? '').toLowerCase(),
      role: String(inv.role ?? 'host') as typeof teamInvites.$inferInsert.role,
      tokenHash: String(inv.tokenHash ?? ''),
      invitedByUserId: mapUid(inv.invitedByUserId),
      expiresAt: toDateReq(inv.expiresAt),
      acceptedAt: toDate(inv.acceptedAt),
      createdAt: toDateReq(inv.createdAt),
    }))
    await insertInChunks(inviteValues, 100, (chunk) =>
      tx.insert(teamInvites).values(chunk).onConflictDoNothing(),
    )

    // 7. Menu categories & items
    await insertInChunks(
      t.menuCategories.map((c) => ({
        id: String(c.id),
        restaurantId: targetRestaurantId,
        name: String(c.name ?? ''),
        description: strOrNull(c.description),
        sortOrder: num(c.sortOrder, 0),
        station: String(c.station ?? 'kitchen') as typeof menuCategories.$inferInsert.station,
        isActive: bool(c.isActive, true),
        availableDays: (c.availableDays ?? []) as number[],
        availableStart: strOrNull(c.availableStart),
        availableEnd: strOrNull(c.availableEnd),
        createdAt: toDateReq(c.createdAt),
      })),
      100,
      (chunk) => tx.insert(menuCategories).values(chunk).onConflictDoNothing(),
    )

    await insertInChunks(
      t.menuItems.map((item) => ({
        id: String(item.id),
        restaurantId: targetRestaurantId,
        categoryId: String(item.categoryId),
        name: String(item.name ?? ''),
        description: strOrNull(item.description),
        priceInr: num(item.priceInr, 0),
        diet: String(item.diet ?? 'veg') as typeof menuItems.$inferInsert.diet,
        isJain: bool(item.isJain, false),
        spiceLevel: num(item.spiceLevel, 0),
        allergens: (item.allergens ?? []) as string[],
        isAvailable: bool(item.isAvailable, true),
        isSignature: bool(item.isSignature, false),
        imageUrl: rewriteMediaUrl(strOrNull(item.imageUrl), oldRestId, targetRestaurantId),
        modifierGroups: (item.modifierGroups ?? []) as typeof menuItems.$inferInsert.modifierGroups,
        dailyStock: item.dailyStock === null || item.dailyStock === undefined ? null : num(item.dailyStock),
        stockRemaining:
          item.stockRemaining === null || item.stockRemaining === undefined ? null : num(item.stockRemaining),
        stockResetDate: strOrNull(item.stockResetDate),
        sortOrder: num(item.sortOrder, 0),
        createdAt: toDateReq(item.createdAt),
        updatedAt: toDateReq(item.updatedAt),
      })),
      100,
      (chunk) => tx.insert(menuItems).values(chunk).onConflictDoNothing(),
    )

    // 8. Tables
    await insertInChunks(
      t.restaurantTables.map((tb) => ({
        id: String(tb.id),
        restaurantId: targetRestaurantId,
        label: String(tb.label ?? ''),
        zone: String(tb.zone ?? 'Main Dining'),
        seats: num(tb.seats, 4),
        qrCode: String(tb.qrCode ?? ''),
        layoutX: tb.layoutX === null || tb.layoutX === undefined ? null : num(tb.layoutX),
        layoutY: tb.layoutY === null || tb.layoutY === undefined ? null : num(tb.layoutY),
        shape: String(tb.shape ?? 'square'),
        isActive: bool(tb.isActive, true),
        createdAt: toDateReq(tb.createdAt),
      })),
      100,
      (chunk) => tx.insert(restaurantTables).values(chunk).onConflictDoNothing(),
    )

    // 9. Guests
    await insertInChunks(
      t.guests.map((g) => ({
        id: String(g.id),
        restaurantId: targetRestaurantId,
        phone: String(g.phone ?? ''),
        name: strOrNull(g.name),
        email: strOrNull(g.email),
        birthday: strOrNull(g.birthday),
        anniversary: strOrNull(g.anniversary),
        visitCount: num(g.visitCount, 0),
        lastVisitAt: toDate(g.lastVisitAt),
        tags: (g.tags ?? []) as string[],
        marketingOptIn: bool(g.marketingOptIn, false),
        notes: strOrNull(g.notes),
        source: strOrNull(g.source),
        createdAt: toDateReq(g.createdAt),
        updatedAt: toDateReq(g.updatedAt),
      })),
      150,
      (chunk) => tx.insert(guests).values(chunk).onConflictDoNothing(),
    )

    // 10. Tracking links & events
    await insertInChunks(
      t.trackingLinks.map((l) => ({
        id: String(l.id),
        restaurantId: targetRestaurantId,
        code: String(l.code ?? ''),
        label: String(l.label ?? ''),
        channel: String(l.channel ?? 'other') as typeof trackingLinks.$inferInsert.channel,
        destinationPath: String(l.destinationPath ?? '/'),
        clicks: num(l.clicks, 0),
        conversions: num(l.conversions, 0),
        createdAt: toDateReq(l.createdAt),
      })),
      150,
      (chunk) => tx.insert(trackingLinks).values(chunk).onConflictDoNothing(),
    )

    await insertInChunks(
      t.trackingEvents.map((e) => ({
        id: String(e.id),
        restaurantId: targetRestaurantId,
        trackingLinkId: strOrNull(e.trackingLinkId),
        type: String(e.type ?? 'click') as typeof trackingEvents.$inferInsert.type,
        metadata: (e.metadata ?? {}) as Record<string, unknown>,
        createdAt: toDateReq(e.createdAt),
      })),
      200,
      (chunk) => tx.insert(trackingEvents).values(chunk).onConflictDoNothing(),
    )

    // 11. Bookings & enquiries
    await insertInChunks(
      t.bookings.map((b) => ({
        id: String(b.id),
        restaurantId: targetRestaurantId,
        guestId: strOrNull(b.guestId),
        code: String(b.code ?? ''),
        guestName: String(b.guestName ?? ''),
        guestPhone: String(b.guestPhone ?? ''),
        guestEmail: strOrNull(b.guestEmail),
        partySize: num(b.partySize, 2),
        bookingDate: String(b.bookingDate),
        bookingTime: String(b.bookingTime ?? '19:00'),
        status: String(b.status ?? 'confirmed') as typeof bookings.$inferInsert.status,
        occasion: strOrNull(b.occasion),
        notes: strOrNull(b.notes),
        source: String(b.source ?? 'website') as typeof bookings.$inferInsert.source,
        trackingLinkId: strOrNull(b.trackingLinkId),
        marketingOptIn: bool(b.marketingOptIn, false),
        remindedAt: toDate(b.remindedAt),
        followUpSentAt: toDate(b.followUpSentAt),
        createdAt: toDateReq(b.createdAt),
        updatedAt: toDateReq(b.updatedAt),
      })),
      120,
      (chunk) => tx.insert(bookings).values(chunk).onConflictDoNothing(),
    )

    await insertInChunks(
      t.enquiries.map((en) => ({
        id: String(en.id),
        restaurantId: targetRestaurantId,
        name: String(en.name ?? ''),
        phone: String(en.phone ?? ''),
        email: strOrNull(en.email),
        kind: String(en.kind ?? 'Private dining'),
        preferredDate: strOrNull(en.preferredDate),
        partySize: en.partySize === null || en.partySize === undefined ? null : num(en.partySize),
        message: String(en.message ?? ''),
        status: String(en.status ?? 'new') as typeof enquiries.$inferInsert.status,
        source: strOrNull(en.source),
        trackingLinkId: strOrNull(en.trackingLinkId),
        createdAt: toDateReq(en.createdAt),
        updatedAt: toDateReq(en.updatedAt),
      })),
      120,
      (chunk) => tx.insert(enquiries).values(chunk).onConflictDoNothing(),
    )

    // 12. Vouchers & reviews
    await insertInChunks(
      t.vouchers.map((v) => ({
        id: String(v.id),
        restaurantId: targetRestaurantId,
        code: String(v.code ?? ''),
        title: String(v.title ?? ''),
        description: strOrNull(v.description),
        guestId: strOrNull(v.guestId),
        issuedToPhone: strOrNull(v.issuedToPhone),
        status: String(v.status ?? 'active') as typeof vouchers.$inferInsert.status,
        redeemedAt: toDate(v.redeemedAt),
        redeemedByUserId: mapUid(v.redeemedByUserId),
        expiresAt: toDate(v.expiresAt),
        createdAt: toDateReq(v.createdAt),
      })),
      120,
      (chunk) => tx.insert(vouchers).values(chunk).onConflictDoNothing(),
    )

    await insertInChunks(
      t.feedbackResponses.map((fb) => ({
        id: String(fb.id),
        restaurantId: targetRestaurantId,
        guestId: strOrNull(fb.guestId),
        bookingId: strOrNull(fb.bookingId),
        channel: String(fb.channel ?? 'public') as typeof feedbackResponses.$inferInsert.channel,
        rating: num(fb.rating, 5),
        comment: strOrNull(fb.comment),
        alertedManager: bool(fb.alertedManager, false),
        googleClickAt: toDate(fb.googleClickAt),
        createdAt: toDateReq(fb.createdAt),
      })),
      150,
      (chunk) => tx.insert(feedbackResponses).values(chunk).onConflictDoNothing(),
    )

    // 13. Automation & message logs
    await insertInChunks(
      t.whatsappRules.map((wr) => ({
        id: String(wr.id),
        restaurantId: targetRestaurantId,
        keyword: String(wr.keyword ?? ''),
        response: String(wr.response ?? ''),
        isActive: bool(wr.isActive, true),
        hitCount: num(wr.hitCount, 0),
        sortOrder: num(wr.sortOrder, 0),
        createdAt: toDateReq(wr.createdAt),
        updatedAt: toDateReq(wr.updatedAt),
      })),
      150,
      (chunk) => tx.insert(whatsappRules).values(chunk).onConflictDoNothing(),
    )

    await insertInChunks(
      t.messageLogs.map((ml) => ({
        id: String(ml.id),
        restaurantId: targetRestaurantId,
        channel: String(ml.channel ?? 'email') as typeof messageLogs.$inferInsert.channel,
        kind: String(ml.kind ?? 'system'),
        toAddress: String(ml.toAddress ?? ''),
        guestId: strOrNull(ml.guestId),
        bookingId: strOrNull(ml.bookingId),
        status: String(ml.status ?? 'sent') as typeof messageLogs.$inferInsert.status,
        provider: strOrNull(ml.provider),
        providerMessageId: strOrNull(ml.providerMessageId),
        subject: strOrNull(ml.subject),
        bodyPreview: strOrNull(ml.bodyPreview),
        error: strOrNull(ml.error),
        createdAt: toDateReq(ml.createdAt),
      })),
      150,
      (chunk) => tx.insert(messageLogs).values(chunk).onConflictDoNothing(),
    )

    // 14. Table sessions, orders, order items, order events & service requests
    await insertInChunks(
      t.tableSessions.map((ts) => ({
        id: String(ts.id),
        restaurantId: targetRestaurantId,
        tableId: strOrNull(ts.tableId),
        tableLabel: String(ts.tableLabel ?? ''),
        guestName: strOrNull(ts.guestName),
        guestPhone: strOrNull(ts.guestPhone),
        status: String(ts.status ?? 'open') as typeof tableSessions.$inferInsert.status,
        paymentMethod: strOrNull(ts.paymentMethod) as typeof tableSessions.$inferInsert.paymentMethod,
        discountInr: num(ts.discountInr, 0),
        discountLabel: strOrNull(ts.discountLabel),
        tipInr: num(ts.tipInr, 0),
        splitCount: Math.max(1, num(ts.splitCount, 1)),
        openedAt: toDateReq(ts.openedAt),
        closedAt: toDate(ts.closedAt),
      })),
      150,
      (chunk) => tx.insert(tableSessions).values(chunk).onConflictDoNothing(),
    )

    await insertInChunks(
      t.orders.map((o) => ({
        id: String(o.id),
        restaurantId: targetRestaurantId,
        sessionId: strOrNull(o.sessionId),
        tableId: strOrNull(o.tableId),
        tableLabel: String(o.tableLabel ?? ''),
        orderNumber: String(o.orderNumber ?? ''),
        guestName: strOrNull(o.guestName),
        guestPhone: strOrNull(o.guestPhone),
        source: String(o.source ?? 'qr'),
        status: String(o.status ?? 'completed') as typeof orders.$inferInsert.status,
        notes: strOrNull(o.notes),
        subtotalInr: num(o.subtotalInr, 0),
        taxInr: num(o.taxInr, 0),
        serviceChargeInr: num(o.serviceChargeInr, 0),
        totalInr: num(o.totalInr, 0),
        verifiedByUserId: mapUid(o.verifiedByUserId),
        assignedToUserId: mapUid(o.assignedToUserId),
        idempotencyKey: strOrNull(o.idempotencyKey),
        revision: Math.max(1, num(o.revision, 1)),
        exceptionFlag: bool(o.exceptionFlag, false),
        verifiedAt: toDate(o.verifiedAt),
        kitchenStartedAt: toDate(o.kitchenStartedAt),
        readyAt: toDate(o.readyAt),
        servedAt: toDate(o.servedAt),
        cancelledReason: strOrNull(o.cancelledReason),
        createdAt: toDateReq(o.createdAt),
        updatedAt: toDateReq(o.updatedAt),
      })),
      100,
      (chunk) => tx.insert(orders).values(chunk).onConflictDoNothing(),
    )

    await insertInChunks(
      t.orderItems.map((oi) => ({
        id: String(oi.id),
        orderId: String(oi.orderId),
        restaurantId: targetRestaurantId,
        menuItemId: strOrNull(oi.menuItemId),
        nameSnapshot: String(oi.nameSnapshot ?? ''),
        priceInrSnapshot: num(oi.priceInrSnapshot, 0),
        dietSnapshot: String(oi.dietSnapshot ?? 'veg') as typeof orderItems.$inferInsert.dietSnapshot,
        isJainSnapshot: bool(oi.isJainSnapshot, false),
        station: String(oi.station ?? 'kitchen') as typeof orderItems.$inferInsert.station,
        quantity: Math.max(1, num(oi.quantity, 1)),
        isJain: bool(oi.isJain, false),
        selectedModifiers: (oi.selectedModifiers ?? []) as typeof orderItems.$inferInsert.selectedModifiers,
        notes: strOrNull(oi.notes),
        prepared: bool(oi.prepared, false),
        stockDeducted: bool(oi.stockDeducted, false),
        stockRestoredQty: num(oi.stockRestoredQty, 0),
        wasteQty: num(oi.wasteQty, 0),
      })),
      150,
      (chunk) => tx.insert(orderItems).values(chunk).onConflictDoNothing(),
    )

    await insertInChunks(
      t.orderEvents.map((ev) => ({
        id: String(ev.id),
        restaurantId: targetRestaurantId,
        orderId: strOrNull(ev.orderId),
        sessionId: strOrNull(ev.sessionId),
        eventType: String(ev.eventType ?? 'note'),
        fromStatus: strOrNull(ev.fromStatus),
        toStatus: strOrNull(ev.toStatus),
        actorUserId: mapUid(ev.actorUserId),
        actorRole: strOrNull(ev.actorRole),
        actorName: strOrNull(ev.actorName),
        reason: strOrNull(ev.reason),
        requiresApproval: bool(ev.requiresApproval, false),
        approvedByUserId: mapUid(ev.approvedByUserId),
        approvedAt: toDate(ev.approvedAt),
        amountDeltaInr: num(ev.amountDeltaInr, 0),
        metadata: (ev.metadata ?? {}) as Record<string, unknown>,
        createdAt: toDateReq(ev.createdAt),
      })),
      150,
      (chunk) => tx.insert(orderEvents).values(chunk).onConflictDoNothing(),
    )

    await insertInChunks(
      t.serviceRequests.map((sr) => ({
        id: String(sr.id),
        restaurantId: targetRestaurantId,
        tableLabel: String(sr.tableLabel ?? ''),
        type: String(sr.type ?? 'call_waiter') as typeof serviceRequests.$inferInsert.type,
        note: strOrNull(sr.note),
        resolvedAt: toDate(sr.resolvedAt),
        resolvedByUserId: mapUid(sr.resolvedByUserId),
        createdAt: toDateReq(sr.createdAt),
      })),
      150,
      (chunk) => tx.insert(serviceRequests).values(chunk).onConflictDoNothing(),
    )

    // 15. Shifts & finance ledger
    const shiftValues = t.staffShifts
      .map((sh) => {
        const uid = mapUid(sh.userId)
        if (!uid) return null
        return {
          id: String(sh.id),
          restaurantId: targetRestaurantId,
          userId: uid,
          status: String(sh.status ?? 'ended') as typeof staffShifts.$inferInsert.status,
          startedAt: toDateReq(sh.startedAt),
          endedAt: toDate(sh.endedAt),
          breakStartedAt: toDate(sh.breakStartedAt),
          totalBreakMinutes: num(sh.totalBreakMinutes, 0),
          updatedAt: toDateReq(sh.updatedAt),
        }
      })
      .filter((v): v is NonNullable<typeof v> => v !== null)

    await insertInChunks(shiftValues, 150, (chunk) =>
      tx.insert(staffShifts).values(chunk).onConflictDoNothing(),
    )

    await insertInChunks(
      t.financeEntries.map((fe) => ({
        id: String(fe.id),
        restaurantId: targetRestaurantId,
        type: String(fe.type ?? 'expense') as typeof financeEntries.$inferInsert.type,
        category: String(fe.category ?? 'General'),
        title: String(fe.title ?? ''),
        amountInr: num(fe.amountInr, 0),
        paymentMode: String(fe.paymentMode ?? 'upi') as typeof financeEntries.$inferInsert.paymentMode,
        entryDate: String(fe.entryDate),
        vendor: strOrNull(fe.vendor),
        notes: strOrNull(fe.notes),
        createdByUserId: mapUid(fe.createdByUserId),
        createdAt: toDateReq(fe.createdAt),
      })),
      150,
      (chunk) => tx.insert(financeEntries).values(chunk).onConflictDoNothing(),
    )

    // 16. Agency invoices (only insert missing invoice numbers so live billing history is preserved)
    await insertInChunks(
      t.agencyInvoices.map((inv) => ({
        id: String(inv.id),
        invoiceNumber: String(inv.invoiceNumber ?? ''),
        restaurantId: targetRestaurantId,
        amountInr: num(inv.amountInr, 0),
        gstPercent: num(inv.gstPercent, 18),
        gstInr: num(inv.gstInr, 0),
        totalInr: num(inv.totalInr, 0),
        sacCode: String(inv.sacCode ?? '998314'),
        periodLabel: String(inv.periodLabel ?? ''),
        status: String(inv.status ?? 'unpaid'),
        notes: strOrNull(inv.notes),
        issuedAt: toDateReq(inv.issuedAt),
        paidAt: toDate(inv.paidAt),
      })),
      100,
      (chunk) => tx.insert(agencyInvoices).values(chunk).onConflictDoNothing(),
    )
  })

  // Restore R2 media after DB transaction succeeds
  if (targetExisting && validMedia.length > 0) {
    await deleteRestaurantMediaPrefix(targetRestaurantId)
  }

  let restoredMedia = 0
  for (const file of validMedia) {
    try {
      await putMediaObject({
        key: file.key,
        data: file.bytes,
        contentType: file.contentType,
      })
      restoredMedia += 1
    } catch {
      skippedMedia += 1
    }
  }

  return {
    ok: true,
    restaurantId: targetRestaurantId,
    slug: effectiveSlug,
    name: sourceName,
    mode,
    restoredCounts: {
      menuCategories: t.menuCategories.length,
      menuItems: t.menuItems.length,
      tables: t.restaurantTables.length,
      orders: t.orders.length,
      guests: t.guests.length,
      bookings: t.bookings.length,
      staff: t.restaurantMembers.length,
      reviews: t.feedbackResponses.length,
      financeEntries: t.financeEntries.length,
    },
    restoredMedia,
    skippedMedia,
  }
}
