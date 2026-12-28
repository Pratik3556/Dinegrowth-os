import { and, eq, inArray, isNull } from 'drizzle-orm'
import { db } from '@/lib/db'
import { menuItems, orderItems, orders, serviceRequests, tableSessions, type OrderStatus } from '@/lib/db/schema'
import { getContext } from '@/lib/auth/context'
import { can } from '@/lib/permissions'
import { bumpOrdersVersion } from '@/lib/services/orders'
import { pickSmartAssignee } from '@/lib/services/shifts'

export const dynamic = 'force-dynamic'

const ALLOWED_STATUSES = new Set<OrderStatus>([
  'pending_verification',
  'approved',
  'sent_to_kitchen',
  'preparing',
  'ready',
  'served',
  'completed',
  'cancelled',
])

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const context = await getContext()
  if (!context) return Response.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await params
  let body: {
    status?: OrderStatus
    reason?: string
    toggleItemId?: string
    prepared?: boolean
    resolveRequestId?: string
    closeSessionId?: string
    paymentMethod?: 'upi' | 'cash' | 'card' | 'bank_transfer' | 'other'
    updateSessionBill?: {
      sessionId: string
      discountInr?: number
      discountLabel?: string | null
      tipInr?: number
      splitCount?: number
    }
    toggleMenuItemId?: string
    isAvailable?: boolean
  }
  try {
    body = (await request.json()) as typeof body
  } catch {
    return Response.json({ error: 'Invalid request body.' }, { status: 400 })
  }

  // Save discount / tip / split bill adjustments on a table session
  if (body.updateSessionBill) {
    if (!can(context.role, 'orders:write') && !can(context.role, 'bookings:write')) {
      return Response.json({ error: 'Forbidden' }, { status: 403 })
    }
    const u = body.updateSessionBill
    await db
      .update(tableSessions)
      .set({
        ...(u.discountInr !== undefined ? { discountInr: Math.max(0, Math.round(u.discountInr)) } : {}),
        ...(u.discountLabel !== undefined ? { discountLabel: u.discountLabel?.slice(0, 60) || null } : {}),
        ...(u.tipInr !== undefined ? { tipInr: Math.max(0, Math.round(u.tipInr)) } : {}),
        ...(u.splitCount !== undefined
          ? { splitCount: Math.max(1, Math.min(30, Math.round(u.splitCount))) }
          : {}),
      })
      .where(and(eq(tableSessions.id, u.sessionId), eq(tableSessions.restaurantId, context.restaurant.id)))
    await bumpOrdersVersion(context.restaurant.id)
    return Response.json({ ok: true })
  }

  // Mark a reserved table bill as Paid & release the table for the next guests
  if (body.closeSessionId) {
    if (!can(context.role, 'orders:write') && !can(context.role, 'bookings:write')) {
      return Response.json({ error: 'Forbidden' }, { status: 403 })
    }
    const [sess] = await db
      .select()
      .from(tableSessions)
      .where(and(eq(tableSessions.id, body.closeSessionId), eq(tableSessions.restaurantId, context.restaurant.id)))
      .limit(1)
    if (!sess) return Response.json({ error: 'Table session not found.' }, { status: 404 })

    // Strict guard: block Mark as Paid until ALL non-cancelled orders in this table session are served!
    const incompleteOrders = await db
      .select({ orderNumber: orders.orderNumber, status: orders.status })
      .from(orders)
      .where(
        and(
          eq(orders.sessionId, sess.id),
          eq(orders.restaurantId, context.restaurant.id),
          inArray(orders.status, ['pending_verification', 'approved', 'sent_to_kitchen', 'preparing', 'ready']),
        ),
      )

    if (incompleteOrders.length > 0) {
      return Response.json(
        {
          error: `Cannot mark paid yet — ${incompleteOrders.length} order${incompleteOrders.length > 1 ? 's' : ''} (${incompleteOrders.map((o) => o.orderNumber).join(', ')}) must be served first.`,
        },
        { status: 409 },
      )
    }

    const now = new Date()
    const validModes = new Set(['upi', 'cash', 'card', 'bank_transfer', 'other'])
    const paymentMethod =
      body.paymentMethod && validModes.has(body.paymentMethod) ? body.paymentMethod : 'upi'
    await db.transaction(async (tx) => {
      await tx
        .update(tableSessions)
        .set({ status: 'closed', paymentMethod, closedAt: now })
        .where(eq(tableSessions.id, sess.id))
      await tx
        .update(orders)
        .set({ status: 'completed', updatedAt: now })
        .where(
          and(
            eq(orders.sessionId, sess.id),
            eq(orders.restaurantId, context.restaurant.id),
            eq(orders.status, 'served'),
          ),
        )
      await tx
        .update(serviceRequests)
        .set({ resolvedAt: now, resolvedByUserId: context.user.id })
        .where(
          and(
            eq(serviceRequests.restaurantId, context.restaurant.id),
            eq(serviceRequests.tableLabel, sess.tableLabel),
            isNull(serviceRequests.resolvedAt),
          ),
        )
    })
    await bumpOrdersVersion(context.restaurant.id)
    return Response.json({ ok: true })
  }

  // Handle resolving a service request ("Call waiter" / "Bill requested")
  if (body.resolveRequestId) {
    if (!can(context.role, 'orders:write')) return Response.json({ error: 'Forbidden' }, { status: 403 })
    await db
      .update(serviceRequests)
      .set({ resolvedAt: new Date(), resolvedByUserId: context.user.id })
      .where(and(eq(serviceRequests.id, body.resolveRequestId), eq(serviceRequests.restaurantId, context.restaurant.id)))
    await bumpOrdersVersion(context.restaurant.id)
    return Response.json({ ok: true })
  }

  // Handle KDS "86" out-of-stock toggle
  if (body.toggleMenuItemId && typeof body.isAvailable === 'boolean') {
    if (!can(context.role, 'menu:write') && !can(context.role, 'kitchen:write')) {
      return Response.json({ error: 'Forbidden' }, { status: 403 })
    }
    await db
      .update(menuItems)
      .set({ isAvailable: body.isAvailable, updatedAt: new Date() })
      .where(and(eq(menuItems.id, body.toggleMenuItemId), eq(menuItems.restaurantId, context.restaurant.id)))
    return Response.json({ ok: true })
  }

  // Handle KDS item checkbox
  if (body.toggleItemId && typeof body.prepared === 'boolean') {
    if (!can(context.role, 'kitchen:write') && !can(context.role, 'orders:write')) {
      return Response.json({ error: 'Forbidden' }, { status: 403 })
    }
    await db
      .update(orderItems)
      .set({ prepared: body.prepared })
      .where(
        and(
          eq(orderItems.id, body.toggleItemId),
          eq(orderItems.orderId, id),
          eq(orderItems.restaurantId, context.restaurant.id),
        ),
      )
    await bumpOrdersVersion(context.restaurant.id)
    return Response.json({ ok: true })
  }

  if (!body.status || !ALLOWED_STATUSES.has(body.status)) {
    return Response.json({ error: 'Invalid status.' }, { status: 400 })
  }

  const isKitchenTransition = body.status === 'preparing' || body.status === 'ready'
  const isWaiterTransition =
    body.status === 'sent_to_kitchen' ||
    body.status === 'served' ||
    body.status === 'completed' ||
    body.status === 'cancelled'

  if (isKitchenTransition && !can(context.role, 'kitchen:write')) {
    return Response.json({ error: 'Kitchen access required.' }, { status: 403 })
  }
  if (isWaiterTransition && !can(context.role, 'orders:write') && !can(context.role, 'orders:verify')) {
    return Response.json({ error: 'Waiter access required.' }, { status: 403 })
  }

  const patch: Record<string, unknown> = {
    status: body.status,
    updatedAt: new Date(),
  }
  if (body.status === 'sent_to_kitchen') {
    patch.verifiedByUserId = context.user.id
    patch.verifiedAt = new Date()
  }
  if (body.status === 'preparing') patch.kitchenStartedAt = new Date()
  if (body.status === 'ready') {
    patch.readyAt = new Date()
    // Smart pickup routing: if assigned waiter is busy or on break/off-shift, auto-assign another free waiter or host!
    const [existingOrder] = await db
      .select({ assignedToUserId: orders.assignedToUserId })
      .from(orders)
      .where(and(eq(orders.id, id), eq(orders.restaurantId, context.restaurant.id)))
      .limit(1)
    const runnerId = await pickSmartAssignee(context.restaurant.id, {
      currentUserId: existingOrder?.assignedToUserId ?? null,
    })
    if (runnerId) patch.assignedToUserId = runnerId
  }
  if (body.status === 'served') patch.servedAt = new Date()
  if (body.status === 'cancelled') patch.cancelledReason = body.reason?.slice(0, 160) ?? null

  await db
    .update(orders)
    .set(patch)
    .where(and(eq(orders.id, id), eq(orders.restaurantId, context.restaurant.id)))
  await bumpOrdersVersion(context.restaurant.id)

  return Response.json({ ok: true })
}
