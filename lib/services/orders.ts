import { and, asc, desc, eq, inArray, isNull, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import {
  guests,
  menuCategories,
  menuItems,
  orderEvents,
  orderItems,
  orders,
  restaurantTables,
  restaurants,
  serviceRequests,
  tableSessions,
  users,
  type KitchenStation,
  type MemberRole,
  type OrderStatus,
  type Restaurant,
  type SelectedModifier,
} from '@/lib/db/schema'
import { istDateString } from '@/lib/format'
import { resolveOrderConfig } from '@/lib/branding'
import { randomToken } from '@/lib/security'
import { getInitialOrderStatus, normalizeIdempotencyKey } from '@/lib/order-policy'
import { readTableQrStateMap, resolveTableQrMode } from '@/lib/table-qr-mode'
import { countActiveFloorStaff, pickSmartAssignee } from '@/lib/services/shifts'

export type ActiveTableSessionView = {
  id: string
  tableLabel: string
  guestName: string | null
  guestPhone: string | null
  status: 'open' | 'bill_requested'
  openedAt: string
  orderCount: number
  incompleteCount: number
  canMarkPaid: boolean
  subtotalInr: number
  taxInr: number
  serviceChargeInr: number
  totalInr: number
  latestOrderStatus: OrderStatus | null
}

export type OrderWithItems = {
  id: string
  orderNumber: string
  sessionId: string | null
  tableLabel: string
  guestName: string | null
  guestPhone: string | null
  source: string
  status: OrderStatus
  notes: string | null
  subtotalInr: number
  taxInr: number
  serviceChargeInr: number
  totalInr: number
  assignedToUserId: string | null
  assignedToName: string | null
  createdAt: string
  verifiedAt: string | null
  kitchenStartedAt: string | null
  readyAt: string | null
  servedAt: string | null
  items: Array<{
    id: string
    menuItemId: string | null
    nameSnapshot: string
    priceInrSnapshot: number
    dietSnapshot: string
    isJainSnapshot: boolean
    station: KitchenStation
    quantity: number
    isJain: boolean
    notes: string | null
    prepared: boolean
    selectedModifiers: SelectedModifier[]
  }>
}

export async function bumpOrdersVersion(restaurantId: string): Promise<void> {
  await db
    .update(restaurants)
    .set({ ordersVersion: sql`${restaurants.ordersVersion} + 1` })
    .where(eq(restaurants.id, restaurantId))
}

function generateOrderNumber(): string {
  const num = 100 + Math.floor(Math.random() * 899)
  const suffix = randomToken(2).toUpperCase().replace(/[^A-Z0-9]/g, 'X').slice(0, 2)
  return `ORD-${num}${suffix}`
}

export async function createOrder(input: {
  restaurant: Restaurant
  tableLabel: string
  guestName?: string | null
  guestPhone?: string | null
  notes?: string | null
  source: 'qr' | 'waiter'
  idempotencyKey?: string | null
  items: Array<{
    menuItemId: string
    quantity: number
    isJain?: boolean
    notes?: string
    selectedModifiers?: SelectedModifier[]
  }>
  actorUserId?: string | null
  actorRole?: MemberRole | null
  actorName?: string | null
}): Promise<{ ok: true; order: OrderWithItems; duplicate?: boolean } | { ok: false; error: string; status: number }> {
  const config = resolveOrderConfig(input.restaurant.orderConfig)
  if (!config.enableDineInOrdering && input.source === 'qr') {
    return { ok: false, error: 'Dine-in ordering is currently paused for this restaurant.', status: 409 }
  }

  const initialDecision = getInitialOrderStatus({
    source: input.source,
    orderFlow: config.orderFlow,
    enableWaiterPortal: config.enableWaiterPortal,
  })
  if (!initialDecision.ok) {
    return { ok: false, error: initialDecision.error, status: initialDecision.statusCode }
  }
  const initialStatus = initialDecision.status

  const idempotencyKey = normalizeIdempotencyKey(input.idempotencyKey)

  // Fast idempotency check: prevent duplicate KDS tickets & double stock decrements on repeated submits.
  if (idempotencyKey) {
    const [existingDup] = await db
      .select()
      .from(orders)
      .where(and(eq(orders.restaurantId, input.restaurant.id), eq(orders.idempotencyKey, idempotencyKey)))
      .limit(1)
    if (existingDup) {
      const existingItems = await db
        .select()
        .from(orderItems)
        .where(and(eq(orderItems.orderId, existingDup.id), eq(orderItems.restaurantId, input.restaurant.id)))
      return {
        ok: true,
        duplicate: true,
        order: {
          id: existingDup.id,
          orderNumber: existingDup.orderNumber,
          sessionId: existingDup.sessionId,
          tableLabel: existingDup.tableLabel,
          guestName: existingDup.guestName,
          guestPhone: existingDup.guestPhone,
          source: existingDup.source,
          status: existingDup.status,
          notes: existingDup.notes,
          subtotalInr: existingDup.subtotalInr,
          taxInr: existingDup.taxInr,
          serviceChargeInr: existingDup.serviceChargeInr,
          totalInr: existingDup.totalInr,
          assignedToUserId: existingDup.assignedToUserId,
          assignedToName: null,
          createdAt: existingDup.createdAt.toISOString(),
          verifiedAt: existingDup.verifiedAt?.toISOString() ?? null,
          kitchenStartedAt: existingDup.kitchenStartedAt?.toISOString() ?? null,
          readyAt: existingDup.readyAt?.toISOString() ?? null,
          servedAt: existingDup.servedAt?.toISOString() ?? null,
          items: existingItems.map((i) => ({
            id: i.id,
            menuItemId: i.menuItemId,
            nameSnapshot: i.nameSnapshot,
            priceInrSnapshot: i.priceInrSnapshot,
            dietSnapshot: i.dietSnapshot,
            isJainSnapshot: i.isJainSnapshot,
            station: i.station,
            quantity: i.quantity,
            isJain: i.isJain,
            notes: i.notes,
            prepared: i.prepared,
            selectedModifiers: i.selectedModifiers ?? [],
          })),
        },
      }
    }
  }

  const cleanTable = input.tableLabel.trim().slice(0, 24)
  if (config.requireTableNumber && !cleanTable) {
    return { ok: false, error: 'Please enter your table number.', status: 400 }
  }
  if (input.items.length === 0) {
    return { ok: false, error: 'Add at least one item to your order.', status: 400 }
  }

  const ids = Array.from(new Set(input.items.map((i) => i.menuItemId)))
  const menuRows = await db
    .select({
      id: menuItems.id,
      name: menuItems.name,
      priceInr: menuItems.priceInr,
      diet: menuItems.diet,
      isJain: menuItems.isJain,
      isAvailable: menuItems.isAvailable,
      modifierGroups: menuItems.modifierGroups,
      dailyStock: menuItems.dailyStock,
      stockRemaining: menuItems.stockRemaining,
      stockResetDate: menuItems.stockResetDate,
      station: menuCategories.station,
    })
    .from(menuItems)
    .innerJoin(menuCategories, eq(menuCategories.id, menuItems.categoryId))
    .where(and(eq(menuItems.restaurantId, input.restaurant.id), inArray(menuItems.id, ids)))

  const todayIst = istDateString()
  const itemMap = new Map(menuRows.map((m) => [m.id, m]))
  const resolvedLines: Array<{
    menuItemId: string
    nameSnapshot: string
    priceInrSnapshot: number
    dietSnapshot: 'veg' | 'non_veg' | 'egg' | 'jain'
    isJainSnapshot: boolean
    station: KitchenStation
    quantity: number
    isJain: boolean
    selectedModifiers: SelectedModifier[]
    notes: string | null
    stockDeducted: boolean
  }> = []
  const stockDecrements: Array<{ id: string; qty: number; dailyStock: number; currentRemaining: number }> = []

  let subtotalInr = 0
  for (const line of input.items) {
    const item = itemMap.get(line.menuItemId)
    if (!item) continue
    if (!item.isAvailable) {
      return { ok: false, error: `${item.name} is currently sold out.`, status: 409 }
    }
    const qty = Math.max(1, Math.min(30, Math.floor(line.quantity)))

    // Low-stock / Auto-86 daily counter check
    if (item.dailyStock !== null && item.dailyStock > 0) {
      const resetNeeded = item.stockResetDate !== todayIst
      const effectiveRemaining = resetNeeded ? item.dailyStock : (item.stockRemaining ?? item.dailyStock)
      if (effectiveRemaining <= 0) {
        return { ok: false, error: `${item.name} is sold out for today.`, status: 409 }
      }
      if (qty > effectiveRemaining) {
        return { ok: false, error: `Only ${effectiveRemaining} left of ${item.name} today.`, status: 409 }
      }
      stockDecrements.push({ id: item.id, qty, dailyStock: item.dailyStock, currentRemaining: effectiveRemaining })
    }

    // Validate & price modifiers strictly server-side
    const verifiedModifiers: SelectedModifier[] = []
    let modifierExtra = 0
    const groups = Array.isArray(item.modifierGroups) ? item.modifierGroups : []
    const picks = Array.isArray(line.selectedModifiers) ? line.selectedModifiers : []

    for (const grp of groups) {
      const grpPicks = picks.filter((p) => p.group === grp.name)
      const validPicks: SelectedModifier[] = []
      const seenOpts = new Set<string>()
      for (const pick of grpPicks) {
        if (seenOpts.has(pick.option)) continue
        const opt = grp.options.find((o) => o.name === pick.option)
        if (!opt) continue
        seenOpts.add(opt.name)
        validPicks.push({ group: grp.name, option: opt.name, priceInr: Math.max(0, Number(opt.priceInr) || 0) })
        if (!grp.multi) break
      }
      if (grp.required && validPicks.length === 0) {
        return {
          ok: false,
          error: `Please select an option for "${grp.name}" on ${item.name}.`,
          status: 400,
        }
      }
      for (const vp of validPicks) {
        verifiedModifiers.push(vp)
        modifierExtra += vp.priceInr
      }
    }

    const unitPrice = item.priceInr + modifierExtra
    subtotalInr += unitPrice * qty
    resolvedLines.push({
      menuItemId: item.id,
      nameSnapshot: item.name,
      priceInrSnapshot: unitPrice,
      dietSnapshot: item.diet,
      isJainSnapshot: item.isJain,
      station: item.station,
      quantity: qty,
      isJain: Boolean(line.isJain),
      selectedModifiers: verifiedModifiers,
      notes: line.notes?.trim().slice(0, 200) || null,
      stockDeducted: item.dailyStock !== null && item.dailyStock > 0,
    })
  }

  if (resolvedLines.length === 0) {
    return { ok: false, error: 'Selected menu items were not found.', status: 400 }
  }

  const taxInr = Math.round((subtotalInr * config.gstPercent) / 100)
  const serviceChargeInr = Math.round((subtotalInr * config.serviceChargePercent) / 100)
  const totalInr = subtotalInr + taxInr + serviceChargeInr

  const [tableRow] = cleanTable
    ? await db
        .select({ id: restaurantTables.id })
        .from(restaurantTables)
        .where(
          and(eq(restaurantTables.restaurantId, input.restaurant.id), eq(restaurantTables.label, cleanTable)),
        )
        .limit(1)
    : []

  // Strict shift gate: do NOT accept QR app orders unless at least 1 floor staff member is clocked in & NOT on break!
  if (input.source === 'qr') {
    const activeCount = await countActiveFloorStaff(input.restaurant.id)
    if (activeCount === 0) {
      return {
        ok: false,
        error:
          'Online table ordering is paused because no staff member is on active shift right now. Please call your waiter or host to place your order.',
        status: 409,
      }
    }
  }

  // Smart waiter -> host backup load balancing (orders cooking in kitchen do not block a waiter!)
  const assignedToUserId =
    input.source === 'waiter' && input.actorUserId
      ? input.actorUserId
      : await pickSmartAssignee(input.restaurant.id)

  let created: {
    orderRow: typeof orders.$inferSelect
    insertedItems: Array<typeof orderItems.$inferSelect>
  }
  try {
    created = await db.transaction(async (tx) => {
    // Reuse or open a reserved table session for this table
    const tableKey = cleanTable || 'Walk-in'
    const [existingSession] = await tx
      .select()
      .from(tableSessions)
      .where(
        and(
          eq(tableSessions.restaurantId, input.restaurant.id),
          eq(tableSessions.tableLabel, tableKey),
          inArray(tableSessions.status, ['open', 'bill_requested']),
        ),
      )
      .orderBy(desc(tableSessions.openedAt))
      .limit(1)

    let sessionId: string
    let isNewSession = false
    if (existingSession) {
      sessionId = existingSession.id
      if (input.guestName || input.guestPhone || existingSession.status === 'bill_requested') {
        await tx
          .update(tableSessions)
          .set({
            guestName: input.guestName?.trim().slice(0, 80) || existingSession.guestName,
            guestPhone: input.guestPhone?.trim().slice(0, 24) || existingSession.guestPhone,
            status: 'open',
          })
          .where(eq(tableSessions.id, existingSession.id))
      }
    } else {
      isNewSession = true
      const [newSession] = await tx
        .insert(tableSessions)
        .values({
          restaurantId: input.restaurant.id,
          tableId: tableRow?.id ?? null,
          tableLabel: tableKey,
          guestName: input.guestName?.trim().slice(0, 80) || null,
          guestPhone: input.guestPhone?.trim().slice(0, 24) || null,
          status: 'open',
        })
        .returning()
      sessionId = newSession!.id
    }

    // Automatically capture / update dine-in guest profile in Guests CRM!
    const cleanPhone = input.guestPhone?.trim().slice(0, 24) || null
    const cleanName = input.guestName?.trim().slice(0, 80) || null
    if (cleanPhone) {
      await tx
        .insert(guests)
        .values({
          restaurantId: input.restaurant.id,
          phone: cleanPhone,
          name: cleanName,
          source: input.source === 'qr' ? 'dine_in_qr' : 'dine_in',
          visitCount: 1,
          lastVisitAt: new Date(),
        })
        .onConflictDoUpdate({
          target: [guests.restaurantId, guests.phone],
          set: {
            ...(cleanName ? { name: cleanName } : {}),
            lastVisitAt: new Date(),
            ...(isNewSession ? { visitCount: sql`${guests.visitCount} + 1` } : {}),
            updatedAt: new Date(),
          },
        })
    }

    const [orderRow] = await tx
      .insert(orders)
      .values({
        restaurantId: input.restaurant.id,
        sessionId,
        tableId: tableRow?.id ?? null,
        tableLabel: tableKey,
        orderNumber: generateOrderNumber(),
        guestName: input.guestName?.trim().slice(0, 80) || null,
        guestPhone: input.guestPhone?.trim().slice(0, 24) || null,
        source: input.source,
        status: initialStatus,
        notes: input.notes?.trim().slice(0, 300) || null,
        subtotalInr,
        taxInr,
        serviceChargeInr,
        totalInr,
        assignedToUserId,
        idempotencyKey,
        verifiedByUserId: input.source === 'waiter' ? input.actorUserId ?? null : null,
        verifiedAt: input.source === 'waiter' ? new Date() : null,
      })
      .returning()

    const insertedItems = await tx
      .insert(orderItems)
      .values(
        resolvedLines.map((line) => ({
          orderId: orderRow!.id,
          restaurantId: input.restaurant.id,
          ...line,
        })),
      )
      .returning()

    // Immutable creation audit event
    await tx.insert(orderEvents).values({
      restaurantId: input.restaurant.id,
      orderId: orderRow!.id,
      sessionId,
      eventType: 'created',
      fromStatus: null,
      toStatus: initialStatus,
      actorUserId: input.actorUserId ?? null,
      actorRole: input.actorRole ?? (input.source === 'qr' ? 'guest' : 'waiter'),
      actorName: input.actorName ?? (input.guestName?.trim().slice(0, 80) || null),
      reason: null,
      requiresApproval: false,
      amountDeltaInr: totalInr,
      metadata: {
        orderNumber: orderRow!.orderNumber,
        tableLabel: tableKey,
        source: input.source,
        itemCount: insertedItems.length,
        orderFlow: config.orderFlow,
      },
    })

    // Decrement daily stock atomically & auto-86 items reaching 0!
    for (const dec of stockDecrements) {
      const [updated] = await tx
        .update(menuItems)
        .set({
          stockRemaining: sql`case when ${menuItems.stockResetDate} = ${todayIst} then greatest(0, coalesce(${menuItems.stockRemaining}, ${menuItems.dailyStock}) - ${dec.qty}) else greatest(0, ${menuItems.dailyStock} - ${dec.qty}) end`,
          stockResetDate: todayIst,
          isAvailable: sql`case when (case when ${menuItems.stockResetDate} = ${todayIst} then coalesce(${menuItems.stockRemaining}, ${menuItems.dailyStock}) - ${dec.qty} else ${menuItems.dailyStock} - ${dec.qty} end) <= 0 then false else ${menuItems.isAvailable} end`,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(menuItems.id, dec.id),
            sql`(case when ${menuItems.stockResetDate} = ${todayIst} then coalesce(${menuItems.stockRemaining}, ${menuItems.dailyStock}) else ${menuItems.dailyStock} end) >= ${dec.qty}`,
          ),
        )
        .returning({ id: menuItems.id })
      if (!updated) {
        throw new Error(`INSUFFICIENT_STOCK:${dec.id}`)
      }
    }

    await tx
      .update(restaurants)
      .set({ ordersVersion: sql`${restaurants.ordersVersion} + 1` })
      .where(eq(restaurants.id, input.restaurant.id))

      return { orderRow: orderRow!, insertedItems }
    })
  } catch (err) {
    // Handle concurrent duplicate submissions colliding on unique (restaurant_id, idempotency_key)
    const pgCode = (err as { code?: string; cause?: { code?: string } })?.code ?? (err as { cause?: { code?: string } })?.cause?.code
    if (pgCode === '23505' && idempotencyKey) {
      const [existingDup] = await db
        .select()
        .from(orders)
        .where(and(eq(orders.restaurantId, input.restaurant.id), eq(orders.idempotencyKey, idempotencyKey)))
        .limit(1)
      if (existingDup) {
        const existingItems = await db
          .select()
          .from(orderItems)
          .where(and(eq(orderItems.orderId, existingDup.id), eq(orderItems.restaurantId, input.restaurant.id)))
        return {
          ok: true,
          duplicate: true,
          order: {
            id: existingDup.id,
            orderNumber: existingDup.orderNumber,
            sessionId: existingDup.sessionId,
            tableLabel: existingDup.tableLabel,
            guestName: existingDup.guestName,
            guestPhone: existingDup.guestPhone,
            source: existingDup.source,
            status: existingDup.status,
            notes: existingDup.notes,
            subtotalInr: existingDup.subtotalInr,
            taxInr: existingDup.taxInr,
            serviceChargeInr: existingDup.serviceChargeInr,
            totalInr: existingDup.totalInr,
            assignedToUserId: existingDup.assignedToUserId,
            assignedToName: null,
            createdAt: existingDup.createdAt.toISOString(),
            verifiedAt: existingDup.verifiedAt?.toISOString() ?? null,
            kitchenStartedAt: existingDup.kitchenStartedAt?.toISOString() ?? null,
            readyAt: existingDup.readyAt?.toISOString() ?? null,
            servedAt: existingDup.servedAt?.toISOString() ?? null,
            items: existingItems.map((i) => ({
              id: i.id,
              menuItemId: i.menuItemId,
              nameSnapshot: i.nameSnapshot,
              priceInrSnapshot: i.priceInrSnapshot,
              dietSnapshot: i.dietSnapshot,
              isJainSnapshot: i.isJainSnapshot,
              station: i.station,
              quantity: i.quantity,
              isJain: i.isJain,
              notes: i.notes,
              prepared: i.prepared,
              selectedModifiers: i.selectedModifiers ?? [],
            })),
          },
        }
      }
    }
    if (err instanceof Error && err.message.startsWith('INSUFFICIENT_STOCK:')) {
      return {
        ok: false,
        error: 'One or more dishes just sold out. Please refresh your menu and try again.',
        status: 409,
      }
    }
    throw err
  }

  return {
    ok: true,
    order: {
      id: created.orderRow.id,
      orderNumber: created.orderRow.orderNumber,
      sessionId: created.orderRow.sessionId,
      tableLabel: created.orderRow.tableLabel,
      guestName: created.orderRow.guestName,
      guestPhone: created.orderRow.guestPhone,
      source: created.orderRow.source,
      status: created.orderRow.status,
      notes: created.orderRow.notes,
      subtotalInr: created.orderRow.subtotalInr,
      taxInr: created.orderRow.taxInr,
      serviceChargeInr: created.orderRow.serviceChargeInr,
      totalInr: created.orderRow.totalInr,
      assignedToUserId: created.orderRow.assignedToUserId,
      assignedToName: null,
      createdAt: created.orderRow.createdAt.toISOString(),
      verifiedAt: created.orderRow.verifiedAt?.toISOString() ?? null,
      kitchenStartedAt: created.orderRow.kitchenStartedAt?.toISOString() ?? null,
      readyAt: created.orderRow.readyAt?.toISOString() ?? null,
      servedAt: created.orderRow.servedAt?.toISOString() ?? null,
      items: created.insertedItems.map((i) => ({
        id: i.id,
        menuItemId: i.menuItemId,
        nameSnapshot: i.nameSnapshot,
        priceInrSnapshot: i.priceInrSnapshot,
        dietSnapshot: i.dietSnapshot,
        isJainSnapshot: i.isJainSnapshot,
        station: i.station,
        quantity: i.quantity,
        isJain: i.isJain,
        notes: i.notes,
        prepared: i.prepared,
        selectedModifiers: i.selectedModifiers ?? [],
      })),
    },
  }
}

export async function listLivePortalData(restaurantId: string) {
  const [restRow, orderRows, itemRows, requests, tables, openSessions, closedSessions] = await Promise.all([
    db
      .select({ ordersVersion: restaurants.ordersVersion, branding: restaurants.branding })
      .from(restaurants)
      .where(eq(restaurants.id, restaurantId))
      .limit(1),
    db
      .select()
      .from(orders)
      .where(
        and(
          eq(orders.restaurantId, restaurantId),
          inArray(orders.status, ['pending_verification', 'approved', 'sent_to_kitchen', 'preparing', 'ready', 'served']),
        ),
      )
      .orderBy(desc(orders.createdAt))
      .limit(100),
    db
      .select()
      .from(orderItems)
      .where(eq(orderItems.restaurantId, restaurantId)),
    db
      .select()
      .from(serviceRequests)
      .where(and(eq(serviceRequests.restaurantId, restaurantId), isNull(serviceRequests.resolvedAt)))
      .orderBy(asc(serviceRequests.createdAt))
      .limit(40),
    db
      .select()
      .from(restaurantTables)
      .where(and(eq(restaurantTables.restaurantId, restaurantId), eq(restaurantTables.isActive, true)))
      .orderBy(asc(restaurantTables.zone), asc(restaurantTables.label)),
    db
      .select()
      .from(tableSessions)
      .where(
        and(
          eq(tableSessions.restaurantId, restaurantId),
          inArray(tableSessions.status, ['open', 'bill_requested']),
        ),
      )
      .orderBy(desc(tableSessions.openedAt)),
    db
      .select({ tableLabel: tableSessions.tableLabel, closedAt: tableSessions.closedAt })
      .from(tableSessions)
      .where(and(eq(tableSessions.restaurantId, restaurantId), eq(tableSessions.status, 'closed')))
      .orderBy(desc(tableSessions.closedAt))
      .limit(100),
  ])

  const assignedIds = Array.from(
    new Set(orderRows.map((o) => o.assignedToUserId).filter((v): v is string => Boolean(v))),
  )
  const assigneeRows =
    assignedIds.length > 0
      ? await db
          .select({ id: users.id, name: users.name, email: users.email })
          .from(users)
          .where(inArray(users.id, assignedIds))
      : []
  const assigneeNameMap = new Map(
    assigneeRows.map((u) => [u.id, u.name?.trim() || u.email.split('@')[0] || 'Staff']),
  )

  const itemsByOrder = new Map<string, typeof itemRows>()
  for (const item of itemRows) {
    const list = itemsByOrder.get(item.orderId) ?? []
    list.push(item)
    itemsByOrder.set(item.orderId, list)
  }

  const hydrated: OrderWithItems[] = orderRows.map((o) => ({
    id: o.id,
    orderNumber: o.orderNumber,
    sessionId: o.sessionId,
    tableLabel: o.tableLabel,
    guestName: o.guestName,
    guestPhone: o.guestPhone,
    source: o.source,
    status: o.status,
    notes: o.notes,
    subtotalInr: o.subtotalInr,
    taxInr: o.taxInr,
    serviceChargeInr: o.serviceChargeInr,
    totalInr: o.totalInr,
    assignedToUserId: o.assignedToUserId,
    assignedToName: o.assignedToUserId ? assigneeNameMap.get(o.assignedToUserId) ?? null : null,
    createdAt: o.createdAt.toISOString(),
    verifiedAt: o.verifiedAt?.toISOString() ?? null,
    kitchenStartedAt: o.kitchenStartedAt?.toISOString() ?? null,
    readyAt: o.readyAt?.toISOString() ?? null,
    servedAt: o.servedAt?.toISOString() ?? null,
    items: (itemsByOrder.get(o.id) ?? []).map((i) => ({
      id: i.id,
      menuItemId: i.menuItemId,
      nameSnapshot: i.nameSnapshot,
      priceInrSnapshot: i.priceInrSnapshot,
      dietSnapshot: i.dietSnapshot,
      isJainSnapshot: i.isJainSnapshot,
      station: i.station,
      quantity: i.quantity,
      isJain: i.isJain,
      notes: i.notes,
      prepared: i.prepared,
      selectedModifiers: i.selectedModifiers ?? [],
    })),
  }))

  const activeSessions: ActiveTableSessionView[] = openSessions.map((sess) => {
    const sessOrders = orderRows.filter((o) => o.sessionId === sess.id && o.status !== 'cancelled')
    const incompleteCount = sessOrders.filter((o) => o.status !== 'served' && o.status !== 'completed').length
    return {
      id: sess.id,
      tableLabel: sess.tableLabel,
      guestName: sess.guestName,
      guestPhone: sess.guestPhone,
      status: sess.status === 'bill_requested' ? 'bill_requested' : 'open',
      openedAt: sess.openedAt.toISOString(),
      orderCount: sessOrders.length,
      incompleteCount,
      canMarkPaid: sessOrders.length > 0 && incompleteCount === 0,
      subtotalInr: sessOrders.reduce((s, o) => s + o.subtotalInr, 0),
      taxInr: sessOrders.reduce((s, o) => s + o.taxInr, 0),
      serviceChargeInr: sessOrders.reduce((s, o) => s + o.serviceChargeInr, 0),
      totalInr: sessOrders.reduce((s, o) => s + o.totalInr, 0),
      latestOrderStatus: sessOrders[0]?.status ?? null,
    }
  })

  const openTableSet = new Set(openSessions.map((s) => s.tableLabel.toLowerCase()))
  const lastClosedByLabel = new Map<string, number>()
  for (const row of closedSessions) {
    const key = row.tableLabel.toLowerCase()
    if (!lastClosedByLabel.has(key) && row.closedAt) {
      lastClosedByLabel.set(key, row.closedAt.getTime())
    }
  }
  const qrOverrides = readTableQrStateMap(restRow[0]?.branding)

  return {
    version: restRow[0]?.ordersVersion ?? 1,
    orders: hydrated,
    activeSessions,
    serviceRequests: requests.map((r) => ({
      id: r.id,
      tableLabel: r.tableLabel,
      type: r.type,
      note: r.note,
      createdAt: r.createdAt.toISOString(),
    })),
    tables: tables.map((t) => {
      const qr = resolveTableQrMode({
        hasActiveSession: openTableSet.has(t.label.toLowerCase()),
        lastClosedAtMs: lastClosedByLabel.get(t.label.toLowerCase()) ?? null,
        override: qrOverrides[t.qrCode] ?? null,
      })
      return {
        id: t.id,
        label: t.label,
        zone: t.zone,
        seats: t.seats,
        qrCode: t.qrCode,
        layoutX: t.layoutX,
        layoutY: t.layoutY,
        shape: (t.shape || 'square') as 'square' | 'round' | 'booth' | 'rect',
        qrMode: qr.mode,
        qrSource: qr.source,
        qrReviewSecondsLeft: qr.reviewSecondsLeft,
      }
    }),
  }
}

export async function listActiveTableSessions(restaurantId: string): Promise<ActiveTableSessionView[]> {
  const [openSessions, orderRows] = await Promise.all([
    db
      .select()
      .from(tableSessions)
      .where(
        and(
          eq(tableSessions.restaurantId, restaurantId),
          inArray(tableSessions.status, ['open', 'bill_requested']),
        ),
      )
      .orderBy(desc(tableSessions.openedAt)),
    db
      .select()
      .from(orders)
      .where(
        and(
          eq(orders.restaurantId, restaurantId),
          inArray(orders.status, ['pending_verification', 'approved', 'sent_to_kitchen', 'preparing', 'ready', 'served']),
        ),
      )
      .orderBy(desc(orders.createdAt)),
  ])

  return openSessions.map((sess) => {
    const sessOrders = orderRows.filter((o) => o.sessionId === sess.id)
    const incompleteCount = sessOrders.filter((o) => o.status !== 'served' && o.status !== 'completed').length
    return {
      id: sess.id,
      tableLabel: sess.tableLabel,
      guestName: sess.guestName,
      guestPhone: sess.guestPhone,
      status: sess.status === 'bill_requested' ? 'bill_requested' : 'open',
      openedAt: sess.openedAt.toISOString(),
      orderCount: sessOrders.length,
      incompleteCount,
      canMarkPaid: sessOrders.length > 0 && incompleteCount === 0,
      subtotalInr: sessOrders.reduce((s, o) => s + o.subtotalInr, 0),
      taxInr: sessOrders.reduce((s, o) => s + o.taxInr, 0),
      serviceChargeInr: sessOrders.reduce((s, o) => s + o.serviceChargeInr, 0),
      totalInr: sessOrders.reduce((s, o) => s + o.totalInr, 0),
      latestOrderStatus: sessOrders[0]?.status ?? null,
    }
  })
}

export async function getTableSessionBill(restaurantId: string, sessionId: string) {
  const [session] = await db
    .select()
    .from(tableSessions)
    .where(and(eq(tableSessions.id, sessionId), eq(tableSessions.restaurantId, restaurantId)))
    .limit(1)
  if (!session) return null

  const sessOrders = await db
    .select()
    .from(orders)
    .where(and(eq(orders.sessionId, session.id), eq(orders.restaurantId, restaurantId)))
    .orderBy(asc(orders.createdAt))

  const validOrders = sessOrders.filter((o) => o.status !== 'cancelled')
  const orderIds = validOrders.map((o) => o.id)
  const items =
    orderIds.length > 0
      ? await db
          .select()
          .from(orderItems)
          .where(and(eq(orderItems.restaurantId, restaurantId), inArray(orderItems.orderId, orderIds)))
      : []

  const subtotalInr = validOrders.reduce((s, o) => s + o.subtotalInr, 0)
  const taxInr = validOrders.reduce((s, o) => s + o.taxInr, 0)
  const serviceChargeInr = validOrders.reduce((s, o) => s + o.serviceChargeInr, 0)
  const rawTotalInr = validOrders.reduce((s, o) => s + o.totalInr, 0)
  const discountInr = Math.min(rawTotalInr, Math.max(0, session.discountInr ?? 0))
  const tipInr = Math.max(0, session.tipInr ?? 0)
  const splitCount = Math.max(1, Math.min(30, session.splitCount ?? 1))
  const totalInr = Math.max(0, rawTotalInr - discountInr + tipInr)
  const perPersonInr = Math.ceil(totalInr / splitCount)

  const incompleteCount = validOrders.filter((o) => o.status !== 'served' && o.status !== 'completed').length
  const canMarkPaid = validOrders.length > 0 && incompleteCount === 0

  return {
    session: {
      id: session.id,
      tableLabel: session.tableLabel,
      guestName: session.guestName,
      guestPhone: session.guestPhone,
      status: session.status,
      discountInr,
      discountLabel: session.discountLabel,
      tipInr,
      splitCount,
      openedAt: session.openedAt.toISOString(),
      closedAt: session.closedAt?.toISOString() ?? null,
    },
    incompleteCount,
    canMarkPaid,
    orders: validOrders.map((o) => ({
      id: o.id,
      orderNumber: o.orderNumber,
      status: o.status,
      createdAt: o.createdAt.toISOString(),
    })),
    items: items.map((i) => ({
      id: i.id,
      nameSnapshot: i.nameSnapshot,
      quantity: i.quantity,
      priceInrSnapshot: i.priceInrSnapshot,
      isJain: i.isJain,
      notes: i.notes,
      selectedModifiers: i.selectedModifiers ?? [],
    })),
    subtotalInr,
    taxInr,
    serviceChargeInr,
    rawTotalInr,
    discountInr,
    discountLabel: session.discountLabel,
    tipInr,
    splitCount,
    totalInr,
    perPersonInr,
  }
}
