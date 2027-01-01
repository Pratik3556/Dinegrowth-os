import { headers } from 'next/headers'
import { NextResponse } from 'next/server'
import { and, eq, isNull } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '@/lib/db'
import {
  bookingSettings,
  menuCategories,
  menuItems,
  restaurantMembers,
  restaurants,
  restaurantTables,
  teamInvites,
  users,
} from '@/lib/db/schema'
import { getContext } from '@/lib/auth/context'
import { can, ROLE_LABELS } from '@/lib/permissions'
import { bumpOrdersVersion } from '@/lib/services/orders'
import { sendEmail } from '@/lib/email/brevo'
import { quickSetupCompleteEmail, teamInviteEmail } from '@/lib/email/templates'
import { randomToken, sha256 } from '@/lib/security'
import { resolveAppUrl } from '@/lib/urls'
import { isValidUpiId, readPaymentConfig } from '@/lib/upi'

export const dynamic = 'force-dynamic'

function makeQrCode(): string {
  return (
    randomToken(6)
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '')
      .slice(0, 8) || `t${Date.now().toString(36).slice(-5)}`
  )
}

const zoneSchema = z.object({
  name: z.string().trim().min(1).max(40),
  prefix: z.string().trim().max(10).default('T'),
  start: z.number().int().min(1).max(500),
  end: z.number().int().min(1).max(500),
  seats: z.number().int().min(1).max(24).default(4),
  shape: z.enum(['square', 'round', 'booth', 'rect']).default('square'),
})

const menuItemInputSchema = z.object({
  name: z.string().trim().min(1).max(120),
  priceInr: z.number().int().min(1).max(100_000),
  diet: z.enum(['veg', 'non_veg', 'egg', 'jain']).default('veg'),
  isJain: z.boolean().default(false),
  description: z.string().trim().max(260).optional(),
})

const menuGroupSchema = z.object({
  categoryName: z.string().trim().min(1).max(60),
  station: z.enum(['kitchen', 'tandoor', 'bar', 'bakery', 'dessert']).default('kitchen'),
  items: z.array(menuItemInputSchema).max(60),
})

const staffInviteSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  role: z.enum(['manager', 'host', 'waiter', 'kitchen']).default('waiter'),
})

const quickSetupSchema = z.object({
  format: z.string().trim().min(2).max(60).optional(),
  dietaryFocus: z.enum(['veg_non_veg', 'pure_veg', 'veg_jain', 'multi_diet']).optional(),
  gstPercent: z.number().finite().min(0).max(28).optional(),
  serviceChargePercent: z.number().finite().min(0).max(20).optional(),
  zones: z.array(zoneSchema).max(12).default([]),
  menu: z.array(menuGroupSchema).max(20).default([]),
  staff: z.array(staffInviteSchema).max(30).default([]),
  orderFlow: z.enum(['waiter_verified', 'direct_to_kitchen', 'waiter_only']).optional(),
  upi: z
    .object({
      enabled: z.boolean().default(false),
      upiId: z.string().trim().max(120).optional(),
      merchantName: z.string().trim().max(120).optional(),
    })
    .optional(),
  links: z
    .object({
      googleReviewUrl: z.string().trim().max(500).optional(),
      googleMapsUrl: z.string().trim().max(500).optional(),
      instagram: z.string().trim().max(500).optional(),
      operatingHours: z.string().trim().max(160).optional(),
      gstin: z.string().trim().max(20).optional(),
    })
    .optional(),
  bookings: z
    .object({
      slotIntervalMinutes: z.number().int().min(15).max(120).optional(),
      maxCoversPerSlot: z.number().int().min(2).max(500).optional(),
      maxPartySize: z.number().int().min(1).max(50).optional(),
      autoConfirm: z.boolean().optional(),
      lunchStart: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional(),
      lunchEnd: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional(),
      dinnerStart: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional(),
      dinnerEnd: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional(),
    })
    .optional(),
})

type QuickSetupPayload = z.infer<typeof quickSetupSchema>

function optionalHttps(value?: string): string | null {
  const trimmed = value?.trim()
  if (!trimmed) return null
  if (/^https?:\/\/[^\s]+$/i.test(trimmed)) return trimmed
  return null
}

async function scheduleBackground(promise: Promise<unknown>) {
  try {
    const cf = await import('@opennextjs/cloudflare')
    const ctx = cf.getCloudflareContext?.() as { ctx?: { waitUntil?: (p: Promise<unknown>) => void } } | undefined
    ctx?.ctx?.waitUntil?.(promise)
  } catch {
    /* local Node dev does not expose waitUntil */
  }
}

async function executeQuickSetup(params: {
  restaurantId: string
  restaurantName: string
  restaurantSlug: string
  existingBranding: Record<string, unknown>
  existingSocialLinks: Record<string, unknown>
  existingOrderConfig: Record<string, unknown>
  ownerUserId: string
  ownerName: string
  ownerEmail: string
  appUrl: string
  data: QuickSetupPayload
}) {
  const {
    restaurantId,
    restaurantName,
    restaurantSlug,
    existingBranding,
    existingSocialLinks,
    existingOrderConfig,
    ownerUserId,
    ownerName,
    ownerEmail,
    appUrl,
    data,
  } = params

  let zonesCreated = 0
  let tablesCreated = 0
  let categoriesCreated = 0
  let dishesCreated = 0
  let invitesCreated = 0
  let invitesEmailed = 0
  let upiConfigured = false
  let bookingsUpdated = false
  let linksUpdated = false

  // 1. Zones & Tables
  if (data.zones.length > 0) {
    const existingTables = await db
      .select({ label: restaurantTables.label })
      .from(restaurantTables)
      .where(eq(restaurantTables.restaurantId, restaurantId))
    const existingLabels = new Set(existingTables.map((t) => t.label.toLowerCase()))
    let baseIdx = existingTables.length

    for (const zone of data.zones) {
      const low = Math.min(zone.start, zone.end)
      const high = Math.min(low + 49, Math.max(zone.start, zone.end))
      const toInsert: Array<typeof restaurantTables.$inferInsert> = []

      for (let num = low; num <= high; num += 1) {
        const label = `${zone.prefix}${num}`.trim().slice(0, 24)
        if (!label || existingLabels.has(label.toLowerCase())) continue
        existingLabels.add(label.toLowerCase())
        const col = baseIdx % 5
        const row = Math.floor(baseIdx / 5) % 5
        baseIdx += 1
        toInsert.push({
          restaurantId,
          label,
          zone: zone.name,
          seats: zone.seats,
          shape: zone.shape,
          qrCode: makeQrCode(),
          layoutX: 160 + col * 170,
          layoutY: 180 + row * 190,
          isActive: true,
        })
      }

      if (toInsert.length > 0) {
        await db.insert(restaurantTables).values(toInsert).onConflictDoNothing()
        tablesCreated += toInsert.length
        zonesCreated += 1
      }
    }
  }

  // 2. Menu categories & dishes
  if (data.menu.length > 0) {
    const existingCats = await db
      .select({ id: menuCategories.id, name: menuCategories.name })
      .from(menuCategories)
      .where(eq(menuCategories.restaurantId, restaurantId))
    const catByName = new Map(existingCats.map((c) => [c.name.trim().toLowerCase(), c.id]))

    const existingItems = await db
      .select({ categoryId: menuItems.categoryId, name: menuItems.name })
      .from(menuItems)
      .where(eq(menuItems.restaurantId, restaurantId))
    const itemKeySet = new Set(existingItems.map((i) => `${i.categoryId}:${i.name.trim().toLowerCase()}`))

    let catSort = existingCats.length
    let itemSort = existingItems.length

    for (const group of data.menu) {
      if (group.items.length === 0) continue
      const normCat = group.categoryName.trim().toLowerCase()
      let categoryId = catByName.get(normCat)
      if (!categoryId) {
        const [insertedCat] = await db
          .insert(menuCategories)
          .values({
            restaurantId,
            name: group.categoryName.trim(),
            station: group.station,
            sortOrder: catSort++,
            isActive: true,
          })
          .returning({ id: menuCategories.id })
        if (!insertedCat) continue
        categoryId = insertedCat.id
        catByName.set(normCat, categoryId)
        categoriesCreated += 1
      }

      const newItems: Array<typeof menuItems.$inferInsert> = []
      for (const dish of group.items) {
        const key = `${categoryId}:${dish.name.trim().toLowerCase()}`
        if (itemKeySet.has(key)) continue
        itemKeySet.add(key)
        newItems.push({
          restaurantId,
          categoryId,
          name: dish.name.trim(),
          description: dish.description?.trim() || null,
          priceInr: dish.priceInr,
          diet: dish.diet,
          isJain: dish.diet === 'jain' || Boolean(dish.isJain),
          isAvailable: true,
          sortOrder: itemSort++,
        })
      }

      if (newItems.length > 0) {
        await db.insert(menuItems).values(newItems)
        dishesCreated += newItems.length
      }
    }
  }

  // 3. Staff invites
  if (data.staff.length > 0) {
    const seenEmails = new Set<string>()
    for (const member of data.staff) {
      const email = member.email.toLowerCase()
      if (seenEmails.has(email)) continue
      seenEmails.add(email)

      const existingMember = await db
        .select({ id: restaurantMembers.id })
        .from(restaurantMembers)
        .innerJoin(users, eq(users.id, restaurantMembers.userId))
        .where(and(eq(restaurantMembers.restaurantId, restaurantId), eq(users.email, email)))
        .limit(1)
      if (existingMember.length > 0) continue

      const [existingInvite] = await db
        .select({ id: teamInvites.id })
        .from(teamInvites)
        .where(
          and(
            eq(teamInvites.restaurantId, restaurantId),
            eq(teamInvites.email, email),
            isNull(teamInvites.acceptedAt),
          ),
        )
        .limit(1)
      if (existingInvite) continue

      const token = randomToken(24)
      await db.insert(teamInvites).values({
        restaurantId,
        email,
        role: member.role,
        tokenHash: sha256(token),
        invitedByUserId: ownerUserId,
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      })
      invitesCreated += 1

      const inviteUrl = `${appUrl}/login?email=${encodeURIComponent(email)}&invite=${token}`
      const mail = teamInviteEmail({
        restaurantName,
        roleLabel: ROLE_LABELS[member.role],
        inviterName: ownerName,
        inviteUrl,
      })
      const sendRes = await sendEmail({
        to: email,
        subject: mail.subject,
        html: mail.html,
        restaurantId,
        kind: 'team_invite',
      })
      if (sendRes.status === 'sent') invitesEmailed += 1
    }
  }

  // 4. Restaurant links, hours, GSTIN, UPI & quick-setup completion marker
  const nextBranding: Record<string, unknown> = {
    ...existingBranding,
    quickSetupCompletedAt: new Date().toISOString(),
    ...(data.dietaryFocus ? { dietaryFocus: data.dietaryFocus } : {}),
  }

  if (data.upi?.upiId && isValidUpiId(data.upi.upiId)) {
    const prevPay = readPaymentConfig(existingBranding)
    nextBranding.paymentConfig = {
      ...prevPay,
      enabled: data.upi.enabled ?? true,
      provider: 'upi_qr',
      mode: 'dynamic_upi',
      upiId: data.upi.upiId.trim(),
      merchantName: data.upi.merchantName?.trim() || restaurantName,
      autoShowOnBillAttend: true,
      showUpiAppLinks: true,
      confirmedAt: new Date().toISOString(),
      confirmedBy: ownerName,
    }
    upiConfigured = true
  }

  const nextSocials = { ...existingSocialLinks }
  const nextOrderConfig: Record<string, unknown> = {
    ...existingOrderConfig,
    ...(data.orderFlow ? { orderFlow: data.orderFlow } : {}),
    ...(data.gstPercent !== undefined ? { gstPercent: data.gstPercent } : {}),
    ...(data.serviceChargePercent !== undefined ? { serviceChargePercent: data.serviceChargePercent } : {}),
  }
  const hasOrderConfigChange =
    Boolean(data.orderFlow) ||
    data.gstPercent !== undefined ||
    data.serviceChargePercent !== undefined

  const restaurantPatch: Partial<typeof restaurants.$inferInsert> = {
    branding: nextBranding as typeof restaurants.$inferInsert.branding,
    ...(data.format ? { format: data.format } : {}),
    ...(hasOrderConfigChange
      ? {
          orderConfig: nextOrderConfig as typeof restaurants.$inferInsert.orderConfig,
        }
      : {}),
    updatedAt: new Date(),
  }

  if (data.links) {
    const reviewUrl = optionalHttps(data.links.googleReviewUrl)
    const mapsUrl = optionalHttps(data.links.googleMapsUrl)
    const igUrl = optionalHttps(data.links.instagram)
    if (reviewUrl) {
      restaurantPatch.googleReviewUrl = reviewUrl
      linksUpdated = true
    }
    if (mapsUrl) {
      restaurantPatch.googleMapsUrl = mapsUrl
      linksUpdated = true
    }
    if (igUrl) {
      nextSocials.instagram = igUrl
      restaurantPatch.socialLinks = nextSocials as typeof restaurants.$inferInsert.socialLinks
      linksUpdated = true
    }
    if (data.links.operatingHours?.trim()) {
      restaurantPatch.operatingHours = data.links.operatingHours.trim()
      linksUpdated = true
    }
    if (data.links.gstin?.trim()) {
      restaurantPatch.gstin = data.links.gstin.trim().toUpperCase()
      linksUpdated = true
    }
  }

  await db.update(restaurants).set(restaurantPatch).where(eq(restaurants.id, restaurantId))

  // 5. Booking settings
  if (data.bookings) {
    const windows: Array<{ name: string; start: string; end: string }> = []
    if (data.bookings.lunchStart && data.bookings.lunchEnd) {
      windows.push({ name: 'Lunch', start: data.bookings.lunchStart, end: data.bookings.lunchEnd })
    }
    if (data.bookings.dinnerStart && data.bookings.dinnerEnd) {
      windows.push({ name: 'Dinner', start: data.bookings.dinnerStart, end: data.bookings.dinnerEnd })
    }

    await db
      .update(bookingSettings)
      .set({
        ...(data.bookings.slotIntervalMinutes ? { slotIntervalMinutes: data.bookings.slotIntervalMinutes } : {}),
        ...(data.bookings.maxCoversPerSlot ? { maxCoversPerSlot: data.bookings.maxCoversPerSlot } : {}),
        ...(data.bookings.maxPartySize ? { maxPartySize: data.bookings.maxPartySize } : {}),
        ...(data.bookings.autoConfirm !== undefined ? { autoConfirm: data.bookings.autoConfirm } : {}),
        ...(windows.length > 0 ? { serviceWindows: windows } : {}),
        updatedAt: new Date(),
      })
      .where(eq(bookingSettings.restaurantId, restaurantId))
    bookingsUpdated = true
  }

  if (tablesCreated > 0 || dishesCreated > 0 || categoriesCreated > 0) {
    await bumpOrdersVersion(restaurantId)
  }

  // 6. Always send "Setup done" confirmation email to the owner
  const summaryRows: Array<[string, string]> = [
    ...(data.format ? ([['Restaurant type', data.format]] as Array<[string, string]>) : []),
    ['Tables created', tablesCreated > 0 ? `${tablesCreated} across ${zonesCreated} zone${zonesCreated === 1 ? '' : 's'}` : 'Skipped / unchanged'],
    ['Menu items added', dishesCreated > 0 ? `${dishesCreated} dishes in ${categoriesCreated || data.menu.length} categories` : 'Skipped / unchanged'],
    ...(data.gstPercent !== undefined || data.serviceChargePercent !== undefined
      ? ([['Bill tax & charge', `GST ${data.gstPercent ?? 5}% · Service ${data.serviceChargePercent ?? 0}%`]] as Array<[string, string]>)
      : []),
    ['Staff invites', invitesCreated > 0 ? `${invitesCreated} invited` : 'None added'],
    ['UPI payments', upiConfigured ? `Ready (${data.upi?.upiId})` : 'Add anytime in Payments'],
    ['Links & booking hours', linksUpdated || bookingsUpdated ? 'Saved' : 'Defaults kept'],
  ]

  const mail = quickSetupCompleteEmail({
    restaurantName,
    ownerName,
    dashboardUrl: `${appUrl}/dashboard`,
    qrStudioUrl: `${appUrl}/dashboard/qr`,
    floorMapUrl: `${appUrl}/dashboard/floor`,
    summaryRows,
  })
  const emailResult = await sendEmail({
    to: ownerEmail,
    subject: mail.subject,
    html: mail.html,
    restaurantId,
    kind: 'quick_setup_complete',
  })

  return {
    summary: {
      zonesCreated,
      tablesCreated,
      categoriesCreated,
      dishesCreated,
      invitesCreated,
      invitesEmailed,
      upiConfigured,
      bookingsUpdated,
      linksUpdated,
    },
    emailed: emailResult.status === 'sent',
  }
}

export async function POST(request: Request) {
  const context = await getContext()
  if (!context) {
    return NextResponse.json({ ok: false, error: 'Please sign in again.' }, { status: 401 })
  }
  if (!can(context.role, 'settings:write')) {
    return NextResponse.json(
      { ok: false, error: 'Only owners or managers can run quick setup.' },
      { status: 403 },
    )
  }

  const parsed = quickSetupSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error.issues[0]?.message ?? 'Please check the setup details.' },
      { status: 400 },
    )
  }

  if (parsed.data.upi?.enabled && parsed.data.upi?.upiId && !isValidUpiId(parsed.data.upi.upiId)) {
    return NextResponse.json(
      { ok: false, error: 'Enter a valid UPI ID (example: yourcafe@icici).' },
      { status: 400 },
    )
  }

  const headerList = await headers()
  const appUrl = resolveAppUrl(headerList)
  const task = executeQuickSetup({
    restaurantId: context.restaurant.id,
    restaurantName: context.restaurant.name,
    restaurantSlug: context.restaurant.slug,
    existingBranding: (context.restaurant.branding as Record<string, unknown>) ?? {},
    existingSocialLinks: (context.restaurant.socialLinks as Record<string, unknown>) ?? {},
    existingOrderConfig: (context.restaurant.orderConfig as Record<string, unknown>) ?? {},
    ownerUserId: context.user.id,
    ownerName: context.user.name?.trim() || context.user.email,
    ownerEmail: context.user.email,
    appUrl,
    data: parsed.data,
  })

  // Ensure Cloudflare Workers finishes writes + sends the completion email even if the tab closes after 30s
  await scheduleBackground(task)

  try {
    const result = await task
    return NextResponse.json({
      ok: true,
      ...result,
      ownerEmail: context.user.email,
    })
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Something went wrong during setup.'
    return NextResponse.json({ ok: false, error: msg }, { status: 500 })
  }
}
