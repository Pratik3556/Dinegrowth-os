import { and, eq, inArray, isNull, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import {
  menuItems,
  orderEvents,
  orderItems,
  orders,
  restaurantTables,
  restaurants,
  serviceRequests,
  tableSessions,
  type OrderStatus,
} from '@/lib/db/schema'
import { readTableQrStateMap } from '@/lib/table-qr-mode'
import {
  readPaymentConfig,
  sanitizeSplitPayments,
  sumSplitPayments,
  type SplitPayments,
} from '@/lib/upi'
import { getContext } from '@/lib/auth/context'
import { can } from '@/lib/permissions'
import { istDateString } from '@/lib/format'
import {
  editOrderItemQuantity,
  getOrderWithEvents,
  recordPaidSessionAdjustment,
  transitionOrderStatus,
} from '@/lib/services/order-lifecycle'
import type { PaidAdjustmentKind } from '@/lib/order-policy'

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

const VALID_ADJUSTMENT_KINDS = new Set<PaidAdjustmentKind>([
  'refund',
  'reversal',
  'discount_correction',
  'tip_correction',
  'note',
])

/** Fetch a single order + line items + immutable audit timeline (tenant-scoped). */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const context = await getContext()
  if (!context) return Response.json({ error: 'Unauthorized' }, { status: 401 })
  if (!can(context.role, 'orders:read') && !can(context.role, 'kitchen:read')) {
    return Response.json({ error: 'Forbidden' }, { status: 403 })
  }

  const { id } = await params
  const data = await getOrderWithEvents(context.restaurant.id, id)
  if (!data) return Response.json({ error: 'Order not found.' }, { status: 404 })
  return Response.json({ ok: true, ...data }, { headers: { 'Cache-Control': 'no-store' } })
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const context = await getContext()
  if (!context) return Response.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await params
  const actor = {
    userId: context.user.id,
    role: context.role,
    name: context.user.name?.trim() || context.user.email,
  }

  let body: {
    status?: OrderStatus
    reason?: string
    markAsWaste?: boolean
    editItem?: {
      orderItemId: string
      nextQty: number
      reason?: string
      markAsWaste?: boolean
    }
    adjustClosedSession?: {
      sessionId: string
      kind: PaidAdjustmentKind
      amountDeltaInr: number
      reason: string
    }
    toggleItemId?: string
    prepared?: boolean
    resolveRequestId?: string
    closeSessionId?: string
    paymentMethod?: 'upi' | 'cash' | 'card' | 'bank_transfer' | 'other'
    splitPayments?: SplitPayments
    updateSessionBill?: {
      sessionId: string
      discountInr?: number
      discountLabel?: string | null
      tipInr?: number
      splitCount?: number
    }
    toggleMenuItemId?: string
    isAvailable?: boolean
    stockRemaining?: number | null
  }
  try {
    body = (await request.json()) as typeof body
  } catch {
    return Response.json({ error: 'Invalid request body.' }, { status: 400 })
  }

  // Controlled adjustment/reversal record for an already-closed (paid) table session
  if (body.adjustClosedSession) {
    const a = body.adjustClosedSession
    if (!VALID_ADJUSTMENT_KINDS.has(a.kind)) {
      return Response.json({ error: 'Invalid adjustment type.' }, { status: 400 })
    }
    const result = await recordPaidSessionAdjustment({
      restaurantId: context.restaurant.id,
      sessionId: a.sessionId,
      kind: a.kind,
      amountDeltaInr: Number(a.amountDeltaInr),
      reason: a.reason ?? '',
      actor,
    })
    if (!result.ok) return Response.json({ error: result.error }, { status: result.statusCode })
    return Response.json({ ok: true, eventId: result.eventId })
  }

  // Edit / remove a line item on an active order (pre-prep or manager-approved post-prep)
  if (body.editItem) {
    const result = await editOrderItemQuantity({
      restaurant: context.restaurant,
      orderId: id,
      orderItemId: body.editItem.orderItemId,
      nextQty: Math.round(Number(body.editItem.nextQty)),
      actor,
      reason: body.editItem.reason,
      markAsWaste: Boolean(body.editItem.markAsWaste),
    })
    if (!result.ok) return Response.json({ error: result.error }, { status: result.statusCode })
    return Response.json({
      ok: true,
      totalInr: result.totalInr,
      stockRestoredUnits: result.stockRestoredUnits,
      wasteUnits: result.wasteUnits,
    })
  }

  // Save discount / tip / split bill adjustments on an OPEN table session (blocked once closed/paid!)
  if (body.updateSessionBill) {
    if (!can(context.role, 'orders:write') && !can(context.role, 'bookings:write')) {
      return Response.json({ error: 'Forbidden' }, { status: 403 })
    }
    const u = body.updateSessionBill
    const result = await db.transaction(async (tx) => {
      const [sess] = await tx
        .select({ id: tableSessions.id, status: tableSessions.status, tableLabel: tableSessions.tableLabel })
        .from(tableSessions)
        .where(and(eq(tableSessions.id, u.sessionId), eq(tableSessions.restaurantId, context.restaurant.id)))
        .limit(1)
      if (!sess) return { ok: false as const, status: 404, error: 'Table bill not found.' }
      if (sess.status === 'closed') {
        return {
          ok: false as const,
          status: 409,
          error: 'Paid bills are locked and cannot be edited directly. Use a controlled adjustment or reversal instead.',
        }
      }
      await tx
        .update(tableSessions)
        .set({
          ...(u.discountInr !== undefined ? { discountInr: Math.max(0, Math.round(u.discountInr)) } : {}),
          ...(u.discountLabel !== undefined ? { discountLabel: u.discountLabel?.slice(0, 60) || null } : {}),
          ...(u.tipInr !== undefined ? { tipInr: Math.max(0, Math.round(u.tipInr)) } : {}),
          ...(u.splitCount !== undefined
            ? { splitCount: Math.max(1, Math.min(30, Math.round(u.splitCount))) }
            : {}),
        })
        .where(and(eq(tableSessions.id, sess.id), eq(tableSessions.restaurantId, context.restaurant.id)))

      await tx
        .update(restaurants)
        .set({ ordersVersion: sql`${restaurants.ordersVersion} + 1` })
        .where(eq(restaurants.id, context.restaurant.id))
      return { ok: true as const }
    })
    if (!result.ok) return Response.json({ error: result.error }, { status: result.status })
    return Response.json({ ok: true })
  }

  // Mark a reserved table bill as Paid & release the table for the next guests
  if (body.closeSessionId) {
    if (!can(context.role, 'orders:write') && !can(context.role, 'bookings:write')) {
      return Response.json({ error: 'Forbidden' }, { status: 403 })
    }
    const validModes = new Set(['upi', 'cash', 'card', 'bank_transfer', 'other'])
    const splitPayments = sanitizeSplitPayments(body.splitPayments)
    const paymentMethod = splitPayments
      ? splitPayments.upiInr
        ? 'upi'
        : splitPayments.cardInr
          ? 'card'
          : splitPayments.cashInr
            ? 'cash'
            : 'other'
      : body.paymentMethod && validModes.has(body.paymentMethod)
        ? body.paymentMethod
        : 'upi'

    const closeResult = await db.transaction(async (tx) => {
      const [sess] = await tx
        .select()
        .from(tableSessions)
        .where(and(eq(tableSessions.id, body.closeSessionId!), eq(tableSessions.restaurantId, context.restaurant.id)))
        .limit(1)
      if (!sess) return { ok: false as const, status: 404, error: 'Table session not found.' }
      if (sess.status === 'closed') {
        return { ok: false as const, status: 409, error: 'This table bill is already paid and closed.' }
      }

      const incompleteOrders = await tx
        .select({ orderNumber: orders.orderNumber })
        .from(orders)
        .where(
          and(
            eq(orders.sessionId, sess.id),
            eq(orders.restaurantId, context.restaurant.id),
            inArray(orders.status, ['pending_verification', 'approved', 'sent_to_kitchen', 'preparing', 'ready']),
          ),
        )
      if (incompleteOrders.length > 0) {
        return {
          ok: false as const,
          status: 409,
          error: `Cannot mark paid yet — ${incompleteOrders.length} order${incompleteOrders.length > 1 ? 's' : ''} (${incompleteOrders.map((o) => o.orderNumber).join(', ')}) must be served first.`,
        }
      }

      const servedOrders = await tx
        .select({ id: orders.id, totalInr: orders.totalInr })
        .from(orders)
        .where(
          and(
            eq(orders.sessionId, sess.id),
            eq(orders.restaurantId, context.restaurant.id),
            eq(orders.status, 'served'),
          ),
        )

      const rawTotalInr = servedOrders.reduce((s, o) => s + o.totalInr, 0)
      const adjustedTotalInr = Math.max(
        0,
        rawTotalInr - Math.min(rawTotalInr, sess.discountInr ?? 0) + (sess.tipInr ?? 0),
      )

      if (splitPayments) {
        const splitSum = sumSplitPayments(splitPayments)
        if (Math.abs(splitSum - adjustedTotalInr) > 1) {
          return {
            ok: false as const,
            status: 400,
            error: `Split payments (₹${splitSum}) must equal bill total (₹${adjustedTotalInr}).`,
          }
        }
      }

      const now = new Date()
      await tx
        .update(tableSessions)
        .set({ status: 'closed', paymentMethod, closedAt: now })
        .where(eq(tableSessions.id, sess.id))
      await tx
        .update(orders)
        .set({ status: 'completed', revision: sql`${orders.revision} + 1`, updatedAt: now })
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

      const sessionTotalInr = adjustedTotalInr
      await tx.insert(orderEvents).values({
        restaurantId: context.restaurant.id,
        sessionId: sess.id,
        orderId: servedOrders[0]?.id ?? null,
        eventType: 'session_closed',
        fromStatus: sess.status,
        toStatus: 'closed',
        actorUserId: actor.userId,
        actorRole: actor.role,
        actorName: actor.name,
        reason: null,
        requiresApproval: false,
        amountDeltaInr: sessionTotalInr,
        metadata: {
          tableLabel: sess.tableLabel,
          paymentMethod,
          orderCount: servedOrders.length,
          ...(splitPayments ? { splitPayments } : {}),
        },
      })

      // Clear any active 'payment' QR override so the automatic 5-min Review window begins cleanly!
      const [[tblRow], [restRow]] = await Promise.all([
        tx
          .select({ qrCode: restaurantTables.qrCode })
          .from(restaurantTables)
          .where(and(eq(restaurantTables.restaurantId, context.restaurant.id), eq(restaurantTables.label, sess.tableLabel)))
          .limit(1),
        tx
          .select({ branding: restaurants.branding })
          .from(restaurants)
          .where(eq(restaurants.id, context.restaurant.id))
          .limit(1),
      ])

      if (tblRow && restRow?.branding && typeof restRow.branding === 'object') {
        const currentBranding = restRow.branding as Record<string, unknown>
        const qrMap = readTableQrStateMap(currentBranding)
        if (qrMap[tblRow.qrCode]?.mode === 'payment') {
          delete qrMap[tblRow.qrCode]
          await tx
            .update(restaurants)
            .set({
              branding: { ...currentBranding, tableQrState: qrMap } as typeof restaurants.$inferInsert.branding,
              ordersVersion: sql`${restaurants.ordersVersion} + 1`,
            })
            .where(eq(restaurants.id, context.restaurant.id))
        } else {
          await tx
            .update(restaurants)
            .set({ ordersVersion: sql`${restaurants.ordersVersion} + 1` })
            .where(eq(restaurants.id, context.restaurant.id))
        }
      } else {
        await tx
          .update(restaurants)
          .set({ ordersVersion: sql`${restaurants.ordersVersion} + 1` })
          .where(eq(restaurants.id, context.restaurant.id))
      }

      return { ok: true as const }
    })
    if (!closeResult.ok) return Response.json({ error: closeResult.error }, { status: closeResult.status })
    return Response.json({ ok: true })
  }

  // Handle resolving a service request ("Call waiter" / "Bill requested")
  // Automatically switches the table QR to Payment Screen when a 'bill' request is attended!
  if (body.resolveRequestId) {
    if (!can(context.role, 'orders:write')) return Response.json({ error: 'Forbidden' }, { status: 403 })
    await db.transaction(async (tx) => {
      const [reqRow] = await tx
        .select({ id: serviceRequests.id, tableLabel: serviceRequests.tableLabel, type: serviceRequests.type })
        .from(serviceRequests)
        .where(and(eq(serviceRequests.id, body.resolveRequestId!), eq(serviceRequests.restaurantId, context.restaurant.id)))
        .limit(1)

      await tx
        .update(serviceRequests)
        .set({ resolvedAt: new Date(), resolvedByUserId: context.user.id })
        .where(and(eq(serviceRequests.id, body.resolveRequestId!), eq(serviceRequests.restaurantId, context.restaurant.id)))

      let switchedToPayment = false
      if (reqRow?.type === 'bill') {
        const [[restRow], [tblRow], [activeSess]] = await Promise.all([
          tx
            .select({ branding: restaurants.branding })
            .from(restaurants)
            .where(eq(restaurants.id, context.restaurant.id))
            .limit(1),
          tx
            .select({ qrCode: restaurantTables.qrCode })
            .from(restaurantTables)
            .where(and(eq(restaurantTables.restaurantId, context.restaurant.id), eq(restaurantTables.label, reqRow.tableLabel)))
            .limit(1),
          tx
            .select({ id: tableSessions.id })
            .from(tableSessions)
            .where(
              and(
                eq(tableSessions.restaurantId, context.restaurant.id),
                eq(tableSessions.tableLabel, reqRow.tableLabel),
                inArray(tableSessions.status, ['open', 'bill_requested']),
              ),
            )
            .limit(1),
        ])

        const payCfg = readPaymentConfig(restRow?.branding)
        if (payCfg.enabled && payCfg.autoShowOnBillAttend && tblRow && activeSess) {
          const currentBranding = (restRow?.branding ?? {}) as Record<string, unknown>
          const qrMap = readTableQrStateMap(currentBranding)
          qrMap[tblRow.qrCode] = { mode: 'payment', sessionId: activeSess.id, updatedAt: Date.now() }
          await tx
            .update(restaurants)
            .set({
              branding: { ...currentBranding, tableQrState: qrMap } as typeof restaurants.$inferInsert.branding,
              ordersVersion: sql`${restaurants.ordersVersion} + 1`,
            })
            .where(eq(restaurants.id, context.restaurant.id))
          switchedToPayment = true
        }
      }

      if (!switchedToPayment) {
        await tx
          .update(restaurants)
          .set({ ordersVersion: sql`${restaurants.ordersVersion} + 1` })
          .where(eq(restaurants.id, context.restaurant.id))
      }
    })
    return Response.json({ ok: true })
  }

  // Handle KDS "86" out-of-stock toggle & live daily stock adjustment
  if (body.toggleMenuItemId && (typeof body.isAvailable === 'boolean' || body.stockRemaining !== undefined)) {
    if (!can(context.role, 'menu:write') && !can(context.role, 'kitchen:write')) {
      return Response.json({ error: 'Forbidden' }, { status: 403 })
    }
    const todayIst = istDateString()
    const stockResult = await db.transaction(async (tx) => {
      const [existingItem] = await tx
        .select({
          id: menuItems.id,
          isAvailable: menuItems.isAvailable,
          dailyStock: menuItems.dailyStock,
          stockRemaining: menuItems.stockRemaining,
          stockResetDate: menuItems.stockResetDate,
        })
        .from(menuItems)
        .where(and(eq(menuItems.id, body.toggleMenuItemId!), eq(menuItems.restaurantId, context.restaurant.id)))
        .limit(1)
      if (!existingItem) return null

      const updates: Partial<typeof menuItems.$inferInsert> = { updatedAt: new Date() }
      if (typeof body.stockRemaining === 'number' && Number.isFinite(body.stockRemaining)) {
        const nextRem = Math.max(0, Math.min(999, Math.round(body.stockRemaining)))
        updates.stockRemaining = nextRem
        updates.stockResetDate = todayIst
        if (existingItem.dailyStock === null || nextRem > existingItem.dailyStock) {
          updates.dailyStock = nextRem
        }
        updates.isAvailable = nextRem > 0
      } else if (body.stockRemaining === null) {
        updates.stockRemaining = null
        updates.dailyStock = null
        updates.stockResetDate = null
        if (typeof body.isAvailable === 'boolean') updates.isAvailable = body.isAvailable
      } else if (typeof body.isAvailable === 'boolean') {
        updates.isAvailable = body.isAvailable
        if (
          body.isAvailable &&
          existingItem.dailyStock !== null &&
          existingItem.dailyStock > 0 &&
          (existingItem.stockResetDate !== todayIst || (existingItem.stockRemaining ?? 0) <= 0)
        ) {
          updates.stockRemaining = existingItem.dailyStock
          updates.stockResetDate = todayIst
        }
      }

      const [updated] = await tx
        .update(menuItems)
        .set(updates)
        .where(and(eq(menuItems.id, existingItem.id), eq(menuItems.restaurantId, context.restaurant.id)))
        .returning({
          id: menuItems.id,
          isAvailable: menuItems.isAvailable,
          dailyStock: menuItems.dailyStock,
          stockRemaining: menuItems.stockRemaining,
        })
      await tx
        .update(restaurants)
        .set({ ordersVersion: sql`${restaurants.ordersVersion} + 1` })
        .where(eq(restaurants.id, context.restaurant.id))
      return updated
    })
    if (!stockResult) return Response.json({ error: 'Menu item not found.' }, { status: 404 })
    return Response.json({ ok: true, item: stockResult })
  }

  // Handle KDS item checkbox
  if (body.toggleItemId && typeof body.prepared === 'boolean') {
    if (!can(context.role, 'kitchen:write') && !can(context.role, 'orders:write')) {
      return Response.json({ error: 'Forbidden' }, { status: 403 })
    }
    await db.transaction(async (tx) => {
      await tx
        .update(orderItems)
        .set({ prepared: body.prepared })
        .where(
          and(
            eq(orderItems.id, body.toggleItemId!),
            eq(orderItems.orderId, id),
            eq(orderItems.restaurantId, context.restaurant.id),
          ),
        )
      await tx
        .update(restaurants)
        .set({ ordersVersion: sql`${restaurants.ordersVersion} + 1` })
        .where(eq(restaurants.id, context.restaurant.id))
    })
    return Response.json({ ok: true })
  }

  if (!body.status || !ALLOWED_STATUSES.has(body.status)) {
    return Response.json({ error: 'Invalid status.' }, { status: 400 })
  }

  const transition = await transitionOrderStatus({
    restaurant: context.restaurant,
    orderId: id,
    toStatus: body.status,
    actor,
    reason: body.reason,
    markAsWaste: Boolean(body.markAsWaste),
  })
  if (!transition.ok) {
    return Response.json({ error: transition.error }, { status: transition.statusCode })
  }

  return Response.json({
    ok: true,
    status: transition.status,
    eventType: transition.eventType,
    stockRestoredUnits: transition.stockRestoredUnits,
    wasteUnits: transition.wasteUnits,
  })
}
