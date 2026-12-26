import { and, asc, desc, eq, inArray, isNull, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import {
  menuCategories,
  menuItems,
  orderItems,
  orders,
  restaurantTables,
  restaurants,
  serviceRequests,
  users,
  type KitchenStation,
  type OrderStatus,
  type Restaurant,
} from '@/lib/db/schema'
import { resolveOrderConfig } from '@/lib/branding'
import { randomToken } from '@/lib/security'
import { pickAvailableWaiterId } from '@/lib/services/shifts'

export type OrderWithItems = {
  id: string
  orderNumber: string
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
  items: Array<{ menuItemId: string; quantity: number; isJain?: boolean; notes?: string }>
  actorUserId?: string | null
}): Promise<{ ok: true; order: OrderWithItems } | { ok: false; error: string; status: number }> {
  const config = resolveOrderConfig(input.restaurant.orderConfig)
  if (!config.enableDineInOrdering && input.source === 'qr') {
    return { ok: false, error: 'Dine-in ordering is currently paused for this restaurant.', status: 409 }
  }
  if (input.source === 'qr' && config.orderFlow === 'waiter_only') {
    return { ok: false, error: 'Please ask your server to place this order.', status: 409 }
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
      station: menuCategories.station,
    })
    .from(menuItems)
    .innerJoin(menuCategories, eq(menuCategories.id, menuItems.categoryId))
    .where(and(eq(menuItems.restaurantId, input.restaurant.id), inArray(menuItems.id, ids)))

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
    notes: string | null
  }> = []

  let subtotalInr = 0
  for (const line of input.items) {
    const item = itemMap.get(line.menuItemId)
    if (!item) continue
    if (!item.isAvailable) {
      return { ok: false, error: `${item.name} is currently sold out.`, status: 409 }
    }
    const qty = Math.max(1, Math.min(30, Math.floor(line.quantity)))
    subtotalInr += item.priceInr * qty
    resolvedLines.push({
      menuItemId: item.id,
      nameSnapshot: item.name,
      priceInrSnapshot: item.priceInr,
      dietSnapshot: item.diet,
      isJainSnapshot: item.isJain,
      station: item.station,
      quantity: qty,
      isJain: Boolean(line.isJain),
      notes: line.notes?.trim().slice(0, 200) || null,
    })
  }

  if (resolvedLines.length === 0) {
    return { ok: false, error: 'Selected menu items were not found.', status: 400 }
  }

  const taxInr = Math.round((subtotalInr * config.gstPercent) / 100)
  const serviceChargeInr = Math.round((subtotalInr * config.serviceChargePercent) / 100)
  const totalInr = subtotalInr + taxInr + serviceChargeInr

  // Determine initial status from owner's customizable order path!
  let initialStatus: OrderStatus = 'pending_verification'
  if (input.source === 'waiter' || config.orderFlow === 'direct_to_kitchen') {
    initialStatus = 'sent_to_kitchen'
  }
  if (!config.enableWaiterPortal && initialStatus === 'pending_verification') {
    initialStatus = 'sent_to_kitchen'
  }

  const [tableRow] = cleanTable
    ? await db
        .select({ id: restaurantTables.id })
        .from(restaurantTables)
        .where(
          and(eq(restaurantTables.restaurantId, input.restaurant.id), eq(restaurantTables.label, cleanTable)),
        )
        .limit(1)
    : []

  // Auto-assign to least-busy active waiter (never anyone on break or off shift!)
  const assignedToUserId =
    input.source === 'waiter' && input.actorUserId
      ? input.actorUserId
      : await pickAvailableWaiterId(input.restaurant.id)

  const created = await db.transaction(async (tx) => {
    const [orderRow] = await tx
      .insert(orders)
      .values({
        restaurantId: input.restaurant.id,
        tableId: tableRow?.id ?? null,
        tableLabel: cleanTable || 'Walk-in',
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

    await tx
      .update(restaurants)
      .set({ ordersVersion: sql`${restaurants.ordersVersion} + 1` })
      .where(eq(restaurants.id, input.restaurant.id))

    return { orderRow: orderRow!, insertedItems }
  })

  return {
    ok: true,
    order: {
      id: created.orderRow.id,
      orderNumber: created.orderRow.orderNumber,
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
      })),
    },
  }
}

export async function listLivePortalData(restaurantId: string) {
  const [restRow, orderRows, itemRows, requests, tables] = await Promise.all([
    db
      .select({ ordersVersion: restaurants.ordersVersion })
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
    })),
  }))

  return {
    version: restRow[0]?.ordersVersion ?? 1,
    orders: hydrated,
    serviceRequests: requests.map((r) => ({
      id: r.id,
      tableLabel: r.tableLabel,
      type: r.type,
      note: r.note,
      createdAt: r.createdAt.toISOString(),
    })),
    tables: tables.map((t) => ({ id: t.id, label: t.label, zone: t.zone, seats: t.seats })),
  }
}
