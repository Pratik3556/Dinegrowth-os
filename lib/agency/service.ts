import { and, desc, eq, gte, inArray, ne, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import {
  bookings,
  bookingSettings,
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
  restaurants,
  restaurantTables,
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
  type AccountStatus,
} from '@/lib/db/schema'
import { deleteRestaurantMediaPrefix } from '@/lib/storage/r2'
import { getPlan, type PlanKey } from '@/lib/billing'
import { resolveOrderConfig, type RestaurantOrderConfig } from '@/lib/branding'
import { sendEmail } from '@/lib/email/brevo'
import { clientAccountCreatedEmail } from '@/lib/email/templates'
import { normalizeIndianPhone } from '@/lib/phone'
import { slugify, suggestSlug } from '@/lib/slug'
import { getAgencySettings } from './auth'

export type AgencySubAccountSummary = {
  id: string
  slug: string
  name: string
  city: string
  locality: string | null
  cuisine: string
  format: string
  phone: string
  logoUrl: string | null
  accountStatus: AccountStatus
  agencyNotes: string | null
  profileCompleted: boolean
  createdAt: string
  owner: {
    userId: string
    name: string | null
    email: string
    emailVerifiedAt: string | null
  } | null
  subscription: {
    plan: PlanKey
    planName: string
    status: string
    amountInr: number
    currentPeriodEnd: string | null
  }
  stats: {
    orders30d: number
    revenue30dInr: number
    revenueTotalInr: number
    guestsCount: number
    staffCount: number
    tablesCount: number
  }
}

export type AgencyOverviewData = {
  kpis: {
    totalAccounts: number
    activeAccounts: number
    trialAccounts: number
    suspendedAccounts: number
    verifiedOwners: number
    mrrInr: number
    orders30d: number
    revenue30dInr: number
    totalRevenueInr: number
    totalGuests: number
  }
  accounts: AgencySubAccountSummary[]
}

export async function listAgencySubAccounts(): Promise<AgencyOverviewData> {
  const thirtyDaysAgo = new Date(Date.now() - 30 * 86_400_000)

  const [
    allRestaurants,
    allMembers,
    allSubs,
    allGuestsCounts,
    allTablesCounts,
    allOrdersTotal,
    allOrders30d,
  ] = await Promise.all([
    db.select().from(restaurants).orderBy(desc(restaurants.createdAt)),
    db
      .select({
        restaurantId: restaurantMembers.restaurantId,
        role: restaurantMembers.role,
        userId: users.id,
        name: users.name,
        email: users.email,
        emailVerifiedAt: users.emailVerifiedAt,
      })
      .from(restaurantMembers)
      .innerJoin(users, eq(users.id, restaurantMembers.userId)),
    db.select().from(subscriptions),
    db
      .select({
        restaurantId: guests.restaurantId,
        cnt: sql<number>`count(*)::int`,
      })
      .from(guests)
      .groupBy(guests.restaurantId),
    db
      .select({
        restaurantId: restaurantTables.restaurantId,
        cnt: sql<number>`count(*)::int`,
      })
      .from(restaurantTables)
      .where(eq(restaurantTables.isActive, true))
      .groupBy(restaurantTables.restaurantId),
    db
      .select({
        restaurantId: orders.restaurantId,
        revenue: sql<number>`coalesce(sum(case when ${orders.status} = 'completed' then ${orders.totalInr} else 0 end), 0)::int`,
      })
      .from(orders)
      .groupBy(orders.restaurantId),
    db
      .select({
        restaurantId: orders.restaurantId,
        cnt: sql<number>`count(*)::int`,
        revenue: sql<number>`coalesce(sum(case when ${orders.status} = 'completed' then ${orders.totalInr} else 0 end), 0)::int`,
      })
      .from(orders)
      .where(gte(orders.createdAt, thirtyDaysAgo))
      .groupBy(orders.restaurantId),
  ])

  const ownerMap = new Map<string, AgencySubAccountSummary['owner']>()
  const staffCountMap = new Map<string, number>()
  for (const m of allMembers) {
    staffCountMap.set(m.restaurantId, (staffCountMap.get(m.restaurantId) ?? 0) + 1)
    if (m.role === 'owner' && !ownerMap.has(m.restaurantId)) {
      ownerMap.set(m.restaurantId, {
        userId: m.userId,
        name: m.name,
        email: m.email,
        emailVerifiedAt: m.emailVerifiedAt ? m.emailVerifiedAt.toISOString() : null,
      })
    }
  }

  const subMap = new Map(allSubs.map((s) => [s.restaurantId, s]))
  const guestMap = new Map(allGuestsCounts.map((g) => [g.restaurantId, g.cnt]))
  const tableMap = new Map(allTablesCounts.map((t) => [t.restaurantId, t.cnt]))
  const totalRevMap = new Map(allOrdersTotal.map((o) => [o.restaurantId, o.revenue]))
  const recentOrderMap = new Map(allOrders30d.map((o) => [o.restaurantId, { cnt: o.cnt, revenue: o.revenue }]))

  const accounts: AgencySubAccountSummary[] = allRestaurants.map((r) => {
    const sub = subMap.get(r.id)
    const plan: PlanKey = sub?.plan ?? 'digital_setup'
    const planInfo = getPlan(plan)
    const recent = recentOrderMap.get(r.id) ?? { cnt: 0, revenue: 0 }

    return {
      id: r.id,
      slug: r.slug,
      name: r.name,
      city: r.city,
      locality: r.locality,
      cuisine: r.cuisine,
      format: r.format,
      phone: r.phone,
      logoUrl: r.logoUrl,
      accountStatus: r.accountStatus,
      agencyNotes: r.agencyNotes,
      profileCompleted: Boolean(r.logoUrl && r.coverImageUrl),
      createdAt: r.createdAt.toISOString(),
      owner: ownerMap.get(r.id) ?? null,
      subscription: {
        plan,
        planName: planInfo.name,
        status: sub?.status ?? 'trialing',
        amountInr: sub?.amountInr ?? 0,
        currentPeriodEnd: sub?.currentPeriodEnd ? sub.currentPeriodEnd.toISOString() : null,
      },
      stats: {
        orders30d: recent.cnt,
        revenue30dInr: recent.revenue,
        revenueTotalInr: totalRevMap.get(r.id) ?? 0,
        guestsCount: guestMap.get(r.id) ?? 0,
        staffCount: staffCountMap.get(r.id) ?? 0,
        tablesCount: tableMap.get(r.id) ?? 0,
      },
    }
  })

  const kpis = {
    totalAccounts: accounts.length,
    activeAccounts: accounts.filter((a) => a.accountStatus === 'active').length,
    trialAccounts: accounts.filter((a) => a.accountStatus === 'trial').length,
    suspendedAccounts: accounts.filter((a) => a.accountStatus === 'suspended').length,
    verifiedOwners: accounts.filter((a) => Boolean(a.owner?.emailVerifiedAt)).length,
    mrrInr: accounts
      .filter((a) => a.accountStatus === 'active')
      .reduce((sum, a) => sum + a.subscription.amountInr, 0),
    orders30d: accounts.reduce((sum, a) => sum + a.stats.orders30d, 0),
    revenue30dInr: accounts.reduce((sum, a) => sum + a.stats.revenue30dInr, 0),
    totalRevenueInr: accounts.reduce((sum, a) => sum + a.stats.revenueTotalInr, 0),
    totalGuests: accounts.reduce((sum, a) => sum + a.stats.guestsCount, 0),
  }

  return { kpis, accounts }
}

export type AgencySubAccountDetail = {
  id: string
  slug: string
  name: string
  city: string
  locality: string | null
  cuisine: string
  format: string
  phone: string
  whatsappNumber: string
  notificationEmail: string
  logoUrl: string | null
  coverImageUrl: string | null
  accountStatus: AccountStatus
  agencyNotes: string | null
  createdAt: string
  updatedAt: string
  orderConfig: RestaurantOrderConfig
  owner: {
    userId: string
    name: string | null
    email: string
    emailVerifiedAt: string | null
  } | null
  subscription: {
    plan: PlanKey
    planName: string
    status: string
    amountInr: number
    currentPeriodEnd: string | null
  }
  stats: {
    ordersAll: number
    orders30d: number
    revenueAllInr: number
    revenue30dInr: number
    bookingsAll: number
    guestsCount: number
    staffCount: number
    activeTablesCount: number
    openSessionsCount: number
  }
}

export async function getAgencySubAccountDetail(restaurantId: string): Promise<AgencySubAccountDetail | null> {
  const [restaurant] = await db
    .select()
    .from(restaurants)
    .where(eq(restaurants.id, restaurantId))
    .limit(1)
  if (!restaurant) return null

  const thirtyDaysAgo = new Date(Date.now() - 30 * 86_400_000)

  const [
    members,
    subRows,
    ordersAllRows,
    orders30dRows,
    bookingsRows,
    guestsRows,
    tablesRows,
    openSessionRows,
  ] = await Promise.all([
    db
      .select({
        role: restaurantMembers.role,
        userId: users.id,
        name: users.name,
        email: users.email,
        emailVerifiedAt: users.emailVerifiedAt,
      })
      .from(restaurantMembers)
      .innerJoin(users, eq(users.id, restaurantMembers.userId))
      .where(eq(restaurantMembers.restaurantId, restaurantId)),
    db.select().from(subscriptions).where(eq(subscriptions.restaurantId, restaurantId)).limit(1),
    db
      .select({
        cnt: sql<number>`count(*)::int`,
        rev: sql<number>`coalesce(sum(case when ${orders.status} = 'completed' then ${orders.totalInr} else 0 end), 0)::int`,
      })
      .from(orders)
      .where(eq(orders.restaurantId, restaurantId)),
    db
      .select({
        cnt: sql<number>`count(*)::int`,
        rev: sql<number>`coalesce(sum(case when ${orders.status} = 'completed' then ${orders.totalInr} else 0 end), 0)::int`,
      })
      .from(orders)
      .where(sql`${orders.restaurantId} = ${restaurantId} and ${orders.createdAt} >= ${thirtyDaysAgo}`),
    db
      .select({ cnt: sql<number>`count(*)::int` })
      .from(bookings)
      .where(eq(bookings.restaurantId, restaurantId)),
    db
      .select({ cnt: sql<number>`count(*)::int` })
      .from(guests)
      .where(eq(guests.restaurantId, restaurantId)),
    db
      .select({ cnt: sql<number>`count(*)::int` })
      .from(restaurantTables)
      .where(sql`${restaurantTables.restaurantId} = ${restaurantId} and ${restaurantTables.isActive} = true`),
    db
      .select({ cnt: sql<number>`count(*)::int` })
      .from(tableSessions)
      .where(sql`${tableSessions.restaurantId} = ${restaurantId} and ${tableSessions.status} in ('open', 'bill_requested')`),
  ])

  const ownerRow = members.find((m) => m.role === 'owner') ?? null
  const sub = subRows[0]
  const plan: PlanKey = sub?.plan ?? 'digital_setup'

  return {
    id: restaurant.id,
    slug: restaurant.slug,
    name: restaurant.name,
    city: restaurant.city,
    locality: restaurant.locality,
    cuisine: restaurant.cuisine,
    format: restaurant.format,
    phone: restaurant.phone,
    whatsappNumber: restaurant.whatsappNumber,
    notificationEmail: restaurant.notificationEmail,
    logoUrl: restaurant.logoUrl,
    coverImageUrl: restaurant.coverImageUrl,
    accountStatus: restaurant.accountStatus,
    agencyNotes: restaurant.agencyNotes,
    createdAt: restaurant.createdAt.toISOString(),
    updatedAt: restaurant.updatedAt.toISOString(),
    orderConfig: resolveOrderConfig(restaurant.orderConfig),
    owner: ownerRow
      ? {
          userId: ownerRow.userId,
          name: ownerRow.name,
          email: ownerRow.email,
          emailVerifiedAt: ownerRow.emailVerifiedAt ? ownerRow.emailVerifiedAt.toISOString() : null,
        }
      : null,
    subscription: {
      plan,
      planName: getPlan(plan).name,
      status: sub?.status ?? 'trialing',
      amountInr: sub?.amountInr ?? 0,
      currentPeriodEnd: sub?.currentPeriodEnd ? sub.currentPeriodEnd.toISOString() : null,
    },
    stats: {
      ordersAll: ordersAllRows[0]?.cnt ?? 0,
      orders30d: orders30dRows[0]?.cnt ?? 0,
      revenueAllInr: ordersAllRows[0]?.rev ?? 0,
      revenue30dInr: orders30dRows[0]?.rev ?? 0,
      bookingsAll: bookingsRows[0]?.cnt ?? 0,
      guestsCount: guestsRows[0]?.cnt ?? 0,
      staffCount: members.length,
      activeTablesCount: tablesRows[0]?.cnt ?? 0,
      openSessionsCount: openSessionRows[0]?.cnt ?? 0,
    },
  }
}

export type CreateSubAccountInput = {
  name: string
  slug?: string
  city: string
  locality?: string
  cuisine: string
  format?: string
  phone: string
  ownerName: string
  ownerEmail: string
  plan: PlanKey
  accountStatus: 'active' | 'trial'
  amountInr?: number
  agencyNotes?: string
  sendWelcomeEmail?: boolean
}

export async function createClientSubAccount(input: CreateSubAccountInput): Promise<
  | { ok: true; restaurantId: string; slug: string; welcomeEmailStatus: 'sent' | 'dry_run' | 'failed' | 'skipped' }
  | { ok: false; error: string }
> {
  const name = input.name.trim()
  const city = input.city.trim()
  const cuisine = input.cuisine.trim()
  const ownerName = input.ownerName.trim()
  const ownerEmail = input.ownerEmail.trim().toLowerCase()
  if (!name || !city || !cuisine || !ownerName || !ownerEmail.includes('@')) {
    return { ok: false, error: 'Please fill all required outlet and owner details.' }
  }

  const normalizedPhone = normalizeIndianPhone(input.phone) ?? input.phone.trim()
  if (!normalizedPhone || normalizedPhone.replace(/\D/g, '').length < 10) {
    return { ok: false, error: 'Enter a valid 10-digit phone number.' }
  }

  const desiredSlug = input.slug?.trim() ? slugify(input.slug.trim()) : slugify(name)
  if (!desiredSlug || desiredSlug.length < 2) {
    return { ok: false, error: 'Enter a valid URL slug for the restaurant.' }
  }
  if (desiredSlug === 'dinegrowth-example') {
    return { ok: false, error: 'That slug is reserved for the demo outlet.' }
  }

  // Ensure slug uniqueness (auto-append number if user didn't explicitly type a conflicting slug)
  let finalSlug = desiredSlug
  const [existingBySlug] = await db
    .select({ id: restaurants.id })
    .from(restaurants)
    .where(eq(restaurants.slug, desiredSlug))
    .limit(1)
  if (existingBySlug) {
    if (input.slug?.trim()) {
      return { ok: false, error: `Slug "${desiredSlug}" is already taken.` }
    }
    let attempt = 1
    while (attempt < 20) {
      const candidate = suggestSlug(name, attempt)
      const [taken] = await db
        .select({ id: restaurants.id })
        .from(restaurants)
        .where(eq(restaurants.slug, candidate))
        .limit(1)
      if (!taken) {
        finalSlug = candidate
        break
      }
      attempt += 1
    }
  }

  const planInfo = getPlan(input.plan)
  const amountInr =
    typeof input.amountInr === 'number' && Number.isFinite(input.amountInr) && input.amountInr >= 0
      ? Math.round(input.amountInr)
      : input.accountStatus === 'active'
        ? planInfo.priceInr
        : 0

  const created = await db.transaction(async (tx) => {
    const [existingUser] = await tx
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, ownerEmail))
      .limit(1)

    let ownerUserId: string
    if (existingUser) {
      ownerUserId = existingUser.id
    } else {
      const [newUser] = await tx
        .insert(users)
        .values({
          email: ownerEmail,
          name: ownerName,
          phone: normalizedPhone,
          // Mandatory Email OTP verification before first client dashboard access!
          emailVerifiedAt: null,
        })
        .returning({ id: users.id })
      ownerUserId = newUser!.id
    }

    const [restaurant] = await tx
      .insert(restaurants)
      .values({
        slug: finalSlug,
        name,
        city,
        locality: input.locality?.trim() || null,
        cuisine,
        format: input.format?.trim() || 'Full-service restaurant',
        phone: normalizedPhone,
        whatsappNumber: normalizedPhone,
        notificationEmail: ownerEmail,
        accountStatus: input.accountStatus,
        agencyNotes: input.agencyNotes?.trim() || null,
      })
      .returning({ id: restaurants.id, slug: restaurants.slug })

    await tx.insert(restaurantMembers).values({
      restaurantId: restaurant!.id,
      userId: ownerUserId,
      role: 'owner',
    })

    await tx.insert(bookingSettings).values({
      restaurantId: restaurant!.id,
    })

    const trialEnd =
      input.accountStatus === 'trial'
        ? new Date(Date.now() + 14 * 86_400_000)
        : new Date(Date.now() + 30 * 86_400_000)

    await tx.insert(subscriptions).values({
      restaurantId: restaurant!.id,
      plan: input.plan,
      status: input.accountStatus === 'active' ? 'active' : 'trialing',
      amountInr,
      billingEmail: ownerEmail,
      billingName: ownerName,
      currentPeriodStart: new Date(),
      currentPeriodEnd: trialEnd,
    })

    return restaurant!
  })

  let welcomeEmailStatus: 'sent' | 'dry_run' | 'failed' | 'skipped' = 'skipped'
  if (input.sendWelcomeEmail !== false) {
    const settings = await getAgencySettings()
    const loginUrl = `https://${settings.appDomain}/login`
    const tpl = clientAccountCreatedEmail({
      restaurantName: name,
      ownerName,
      ownerEmail,
      city,
      planName: planInfo.name,
      loginUrl,
      supportEmail: settings.supportEmail,
    })
    const mail = await sendEmail({
      to: ownerEmail,
      toName: ownerName,
      restaurantId: created.id,
      kind: 'client_account_created',
      subject: tpl.subject,
      html: tpl.html,
    })
    welcomeEmailStatus = mail.status
  }

  return { ok: true, restaurantId: created.id, slug: created.slug, welcomeEmailStatus }
}

export async function updateAgencySubAccount(
  restaurantId: string,
  patch: {
    accountStatus?: AccountStatus
    agencyNotes?: string | null
    plan?: PlanKey
    amountInr?: number
    currentPeriodEnd?: string | null
    orderConfig?: Partial<RestaurantOrderConfig>
  },
): Promise<{ ok: true } | { ok: false; error: string }> {
  const [existing] = await db
    .select()
    .from(restaurants)
    .where(eq(restaurants.id, restaurantId))
    .limit(1)
  if (!existing) return { ok: false, error: 'Sub-account not found.' }

  const restaurantUpdates: Partial<typeof restaurants.$inferInsert> = {
    updatedAt: new Date(),
  }
  if (patch.accountStatus) restaurantUpdates.accountStatus = patch.accountStatus
  if (patch.agencyNotes !== undefined) restaurantUpdates.agencyNotes = patch.agencyNotes
  if (patch.currentPeriodEnd !== undefined) restaurantUpdates.renewalRemindedAt = null
  if (patch.orderConfig) {
    restaurantUpdates.orderConfig = {
      ...resolveOrderConfig(existing.orderConfig),
      ...patch.orderConfig,
    }
  }

  await db.update(restaurants).set(restaurantUpdates).where(eq(restaurants.id, restaurantId))

  if (
    patch.plan !== undefined ||
    patch.amountInr !== undefined ||
    patch.accountStatus !== undefined ||
    patch.currentPeriodEnd !== undefined
  ) {
    const [existingSub] = await db
      .select()
      .from(subscriptions)
      .where(eq(subscriptions.restaurantId, restaurantId))
      .limit(1)

    const nextPlan: PlanKey = patch.plan ?? existingSub?.plan ?? 'digital_setup'
    const nextAmount =
      patch.amountInr !== undefined
        ? Math.max(0, Math.round(patch.amountInr))
        : (existingSub?.amountInr ?? getPlan(nextPlan).priceInr)
    const nextSubStatus =
      patch.accountStatus === 'suspended'
        ? 'past_due'
        : patch.accountStatus === 'trial'
          ? 'trialing'
          : patch.accountStatus === 'active'
            ? 'active'
            : (existingSub?.status ?? 'trialing')
    const nextPeriodEnd =
      patch.currentPeriodEnd === undefined
        ? undefined
        : patch.currentPeriodEnd
          ? new Date(`${patch.currentPeriodEnd}T23:59:59+05:30`)
          : null

    if (existingSub) {
      await db
        .update(subscriptions)
        .set({
          plan: nextPlan,
          amountInr: nextAmount,
          status: nextSubStatus,
          ...(nextPeriodEnd !== undefined ? { currentPeriodEnd: nextPeriodEnd } : {}),
          updatedAt: new Date(),
        })
        .where(eq(subscriptions.restaurantId, restaurantId))
    } else {
      await db.insert(subscriptions).values({
        restaurantId,
        plan: nextPlan,
        amountInr: nextAmount,
        status: nextSubStatus,
        ...(nextPeriodEnd !== undefined ? { currentPeriodEnd: nextPeriodEnd } : {}),
        billingEmail: existing.notificationEmail,
      })
    }
  }

  return { ok: true }
}

export const WIPE_SCOPE_KEYS = [
  'orders',
  'menu',
  'tables',
  'guests',
  'reviews',
  'finance',
  'marketing',
  'staff',
  'branding',
] as const

export type WipeScope = (typeof WIPE_SCOPE_KEYS)[number]

async function deleteOrphanUsers(candidateUserIds: string[]): Promise<number> {
  const uniqueIds = [...new Set(candidateUserIds.filter(Boolean))]
  if (uniqueIds.length === 0) return 0

  const stillLinked = await db
    .select({ userId: restaurantMembers.userId })
    .from(restaurantMembers)
    .where(inArray(restaurantMembers.userId, uniqueIds))

  const linkedSet = new Set(stillLinked.map((row) => row.userId))
  const orphanIds = uniqueIds.filter((id) => !linkedSet.has(id))
  if (orphanIds.length === 0) return 0

  const deleted = await db
    .delete(users)
    .where(inArray(users.id, orphanIds))
    .returning({ id: users.id })

  return deleted.length
}

export async function wipeAgencySubAccountData(
  restaurantId: string,
  confirmSlug: string,
  scopes?: WipeScope[],
): Promise<
  | {
      ok: true
      deletedFiles: number
      deletedStaffCount: number
      deletedUsersCount: number
      clearedScopes: WipeScope[]
    }
  | { ok: false; error: string }
> {
  const [existing] = await db
    .select({ id: restaurants.id, slug: restaurants.slug, branding: restaurants.branding })
    .from(restaurants)
    .where(eq(restaurants.id, restaurantId))
    .limit(1)
  if (!existing) return { ok: false, error: 'Sub-account not found.' }
  if (existing.slug !== confirmSlug.trim()) {
    return { ok: false, error: `Please type "${existing.slug}" to confirm wiping selected data.` }
  }

  const allowed = new Set<string>(WIPE_SCOPE_KEYS)
  const clearedScopes =
    scopes === undefined
      ? [...WIPE_SCOPE_KEYS]
      : [...new Set(scopes.filter((scope): scope is WipeScope => allowed.has(scope)))]

  if (clearedScopes.length === 0) {
    return { ok: false, error: 'Select at least one data category to delete.' }
  }

  const has = (scope: WipeScope) => clearedScopes.includes(scope)

  let deletedFiles = 0
  let deletedStaffCount = 0
  let deletedUsersCount = 0

  // Delete all uploaded media files in R2 storage when branding/media is selected
  if (has('branding')) {
    deletedFiles = await deleteRestaurantMediaPrefix(existing.id)
  }

  // Delete operational DB data in safe dependency order
  if (has('orders')) {
    await db.delete(orderItems).where(eq(orderItems.restaurantId, existing.id))
    await db.delete(orderEvents).where(eq(orderEvents.restaurantId, existing.id))
    await db.delete(orders).where(eq(orders.restaurantId, existing.id))
    await db.delete(tableSessions).where(eq(tableSessions.restaurantId, existing.id))
    await db.delete(serviceRequests).where(eq(serviceRequests.restaurantId, existing.id))
  }

  if (has('staff')) {
    await db.delete(teamInvites).where(eq(teamInvites.restaurantId, existing.id))
    await db.delete(staffShifts).where(eq(staffShifts.restaurantId, existing.id))

    const staffMembers = await db
      .select({ userId: restaurantMembers.userId })
      .from(restaurantMembers)
      .where(and(eq(restaurantMembers.restaurantId, existing.id), ne(restaurantMembers.role, 'owner')))

    const removedMembers = await db
      .delete(restaurantMembers)
      .where(and(eq(restaurantMembers.restaurantId, existing.id), ne(restaurantMembers.role, 'owner')))
      .returning({ id: restaurantMembers.id })

    deletedStaffCount = removedMembers.length
    deletedUsersCount = await deleteOrphanUsers(staffMembers.map((m) => m.userId))
  }

  if (has('finance')) {
    await db.delete(financeEntries).where(eq(financeEntries.restaurantId, existing.id))
  }

  if (has('reviews')) {
    await db.delete(feedbackResponses).where(eq(feedbackResponses.restaurantId, existing.id))
    await db.delete(vouchers).where(eq(vouchers.restaurantId, existing.id))
  }

  if (has('guests')) {
    await db.delete(bookings).where(eq(bookings.restaurantId, existing.id))
    await db.delete(enquiries).where(eq(enquiries.restaurantId, existing.id))
    await db.delete(guests).where(eq(guests.restaurantId, existing.id))
  }

  if (has('marketing')) {
    await db.delete(trackingEvents).where(eq(trackingEvents.restaurantId, existing.id))
    await db.delete(trackingLinks).where(eq(trackingLinks.restaurantId, existing.id))
    await db.delete(whatsappRules).where(eq(whatsappRules.restaurantId, existing.id))
    await db.delete(messageLogs).where(eq(messageLogs.restaurantId, existing.id))
  }

  if (has('menu')) {
    await db.delete(menuItems).where(eq(menuItems.restaurantId, existing.id))
    await db.delete(menuCategories).where(eq(menuCategories.restaurantId, existing.id))
  }

  if (has('tables')) {
    await db.delete(restaurantTables).where(eq(restaurantTables.restaurantId, existing.id))
  }

  // Update restaurant shell fields only for the selected scopes
  const restaurantPatch: Partial<typeof restaurants.$inferInsert> = {}
  const currentBranding = { ...((existing.branding as Record<string, unknown>) ?? {}) }
  let brandingChanged = false

  if (has('orders')) {
    restaurantPatch.ordersVersion = 1
  }

  if (has('tables')) {
    if ('tableQrState' in currentBranding || 'floorScene' in currentBranding) {
      delete currentBranding.tableQrState
      delete currentBranding.floorScene
      brandingChanged = true
    }
  }

  if (has('branding')) {
    restaurantPatch.logoUrl = null
    restaurantPatch.coverImageUrl = null
    restaurantPatch.profileCompletedAt = null
    if ('paymentConfig' in currentBranding || 'qrDesign' in currentBranding) {
      delete currentBranding.paymentConfig
      delete currentBranding.qrDesign
      brandingChanged = true
    }
  }

  // Only show Quick Setup again when the outlet's core data is reset
  if (has('tables') || has('menu') || has('branding') || clearedScopes.length === WIPE_SCOPE_KEYS.length) {
    if ('quickSetupCompletedAt' in currentBranding) {
      delete currentBranding.quickSetupCompletedAt
      brandingChanged = true
    }
  }

  if (brandingChanged) {
    restaurantPatch.branding = currentBranding
  }

  if (Object.keys(restaurantPatch).length > 0) {
    restaurantPatch.updatedAt = new Date()
    await db
      .update(restaurants)
      .set(restaurantPatch)
      .where(eq(restaurants.id, existing.id))
  }

  return {
    ok: true,
    deletedFiles,
    deletedStaffCount,
    deletedUsersCount,
    clearedScopes,
  }
}

export async function deleteAgencySubAccount(
  restaurantId: string,
  confirmSlug: string,
): Promise<
  | { ok: true; deletedFiles: number; deletedUsersCount: number }
  | { ok: false; error: string }
> {
  const [existing] = await db
    .select({ id: restaurants.id, slug: restaurants.slug })
    .from(restaurants)
    .where(eq(restaurants.id, restaurantId))
    .limit(1)
  if (!existing) return { ok: false, error: 'Sub-account not found.' }
  if (existing.slug !== confirmSlug.trim()) {
    return { ok: false, error: `Please type "${existing.slug}" to confirm permanent deletion.` }
  }

  const memberRows = await db
    .select({ userId: restaurantMembers.userId })
    .from(restaurantMembers)
    .where(eq(restaurantMembers.restaurantId, restaurantId))

  const deletedFiles = await deleteRestaurantMediaPrefix(existing.id)
  await db.delete(restaurants).where(eq(restaurants.id, restaurantId))

  const deletedUsersCount = await deleteOrphanUsers(memberRows.map((m) => m.userId))
  return { ok: true, deletedFiles, deletedUsersCount }
}

export async function getAgencyBillingOverview() {
  const data = await listAgencySubAccounts()
  const tierKeys: PlanKey[] = ['digital_setup', 'growth_partnership', 'automation_setup']

  const tiers = tierKeys.map((key) => {
    const info = getPlan(key)
    const matching = data.accounts.filter((a) => a.subscription.plan === key)
    const active = matching.filter((a) => a.accountStatus === 'active')
    return {
      key,
      name: info.name,
      listPriceInr: info.priceInr,
      totalCount: matching.length,
      activeCount: active.length,
      trialCount: matching.filter((a) => a.accountStatus === 'trial').length,
      suspendedCount: matching.filter((a) => a.accountStatus === 'suspended').length,
      mrrInr: active.reduce((sum, a) => sum + a.subscription.amountInr, 0),
    }
  })

  return {
    kpis: data.kpis,
    tiers,
    accounts: [...data.accounts].sort((a, b) => b.subscription.amountInr - a.subscription.amountInr),
  }
}
