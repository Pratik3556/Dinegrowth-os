import { and, eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { menuItems, orderItems, orders, serviceRequests, type OrderStatus } from '@/lib/db/schema'
import { getContext } from '@/lib/auth/context'
import { can } from '@/lib/permissions'
import { bumpOrdersVersion } from '@/lib/services/orders'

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
    toggleMenuItemId?: string
    isAvailable?: boolean
  }
  try {
    body = (await request.json()) as typeof body
  } catch {
    return Response.json({ error: 'Invalid request body.' }, { status: 400 })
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
  if (body.status === 'ready') patch.readyAt = new Date()
  if (body.status === 'served') patch.servedAt = new Date()
  if (body.status === 'cancelled') patch.cancelledReason = body.reason?.slice(0, 160) ?? null

  await db
    .update(orders)
    .set(patch)
    .where(and(eq(orders.id, id), eq(orders.restaurantId, context.restaurant.id)))
  await bumpOrdersVersion(context.restaurant.id)

  return Response.json({ ok: true })
}
