import { and, desc, eq, inArray, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import {
  menuItems,
  orderEvents,
  orderItems,
  orders,
  restaurants,
  tableSessions,
  type MemberRole,
  type OrderStatus,
  type Restaurant,
} from '@/lib/db/schema'
import { resolveOrderConfig } from '@/lib/branding'
import { istDateString } from '@/lib/format'
import {
  checkOrderItemEdit,
  checkOrderTransition,
  checkPaidSessionAdjustment,
  computeStockReversalPlan,
  recalculateOrderTotals,
  type PaidAdjustmentKind,
} from '@/lib/order-policy'
import { pickSmartAssignee } from '@/lib/services/shifts'

export type OrderActor = {
  userId: string | null
  role: MemberRole
  name: string | null
}

/**
 * Transitions an order strictly inside a DB transaction using the shared state machine (`checkOrderTransition`).
 * - Enforces flow/role/reason/approval rules server-side.
 * - Handles safe, anti-double-restore stock reversal or waste recording when cancelling/voiding.
 * - Writes an immutable `order_events` audit entry.
 * - Bumps `restaurants.ordersVersion` ONLY inside the committed transaction.
 */
export async function transitionOrderStatus(input: {
  restaurant: Restaurant
  orderId: string
  toStatus: OrderStatus
  actor: OrderActor
  reason?: string | null
  markAsWaste?: boolean
}): Promise<
  | { ok: true; status: OrderStatus; eventType: string; stockRestoredUnits: number; wasteUnits: number }
  | { ok: false; error: string; statusCode: 400 | 403 | 404 | 409 }
> {
  const config = resolveOrderConfig(input.restaurant.orderConfig)
  const todayIst = istDateString()

  try {
    return await db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(orders)
        .where(and(eq(orders.id, input.orderId), eq(orders.restaurantId, input.restaurant.id)))
        .limit(1)

      if (!existing) {
        return { ok: false as const, error: 'Order not found.', statusCode: 404 as const }
      }

      const check = checkOrderTransition({
        fromStatus: existing.status,
        toStatus: input.toStatus,
        role: input.actor.role,
        reason: input.reason,
        orderFlow: config.orderFlow,
      })
      if (!check.ok) {
        return { ok: false as const, error: check.error, statusCode: check.statusCode }
      }

      const now = new Date()
      const patch: Partial<typeof orders.$inferInsert> = {
        status: input.toStatus,
        revision: sql`${orders.revision} + 1` as unknown as number,
        updatedAt: now,
      }

      if (input.toStatus === 'approved' || input.toStatus === 'sent_to_kitchen') {
        patch.verifiedByUserId = input.actor.userId
        patch.verifiedAt = now
      }
      if (input.toStatus === 'preparing') patch.kitchenStartedAt = now
      if (input.toStatus === 'ready') {
        patch.readyAt = now
        const runnerId = await pickSmartAssignee(input.restaurant.id, {
          currentUserId: existing.assignedToUserId ?? null,
        })
        if (runnerId) patch.assignedToUserId = runnerId
      }
      if (input.toStatus === 'served') patch.servedAt = now

      let stockRestoredUnits = 0
      let wasteUnits = 0

      if (input.toStatus === 'cancelled') {
        patch.cancelledReason = check.normalizedReason
        patch.exceptionFlag = true

        const lineItems = await tx
          .select()
          .from(orderItems)
          .where(and(eq(orderItems.orderId, existing.id), eq(orderItems.restaurantId, input.restaurant.id)))

        for (const item of lineItems) {
          const plan = computeStockReversalPlan({
            stockDeducted: item.stockDeducted,
            orderedQty: item.quantity,
            alreadyRestoredQty: item.stockRestoredQty,
            alreadyWastedQty: item.wasteQty,
            removedQty: item.quantity,
            isPrepared: item.prepared || check.requiresApproval,
            markAsWaste: Boolean(input.markAsWaste),
          })

          if (plan.restoreQty > 0 || plan.wasteQty > 0) {
            await tx
              .update(orderItems)
              .set({
                stockRestoredQty: item.stockRestoredQty + plan.restoreQty,
                wasteQty: item.wasteQty + plan.wasteQty,
              })
              .where(eq(orderItems.id, item.id))
          }

          if (plan.restoreQty > 0 && item.menuItemId) {
            await tx
              .update(menuItems)
              .set({
                stockRemaining: sql`case when ${menuItems.dailyStock} is not null and ${menuItems.stockResetDate} = ${todayIst} then least(${menuItems.dailyStock}, coalesce(${menuItems.stockRemaining}, 0) + ${plan.restoreQty}) else ${menuItems.stockRemaining} end`,
                isAvailable: sql`case when ${menuItems.dailyStock} is not null and ${menuItems.stockResetDate} = ${todayIst} and coalesce(${menuItems.stockRemaining}, 0) + ${plan.restoreQty} > 0 then true else ${menuItems.isAvailable} end`,
                updatedAt: now,
              })
              .where(and(eq(menuItems.id, item.menuItemId), eq(menuItems.restaurantId, input.restaurant.id)))
          }

          stockRestoredUnits += plan.restoreQty
          wasteUnits += plan.wasteQty
        }
      }

      await tx
        .update(orders)
        .set(patch)
        .where(and(eq(orders.id, existing.id), eq(orders.restaurantId, input.restaurant.id)))

      await tx.insert(orderEvents).values({
        restaurantId: input.restaurant.id,
        orderId: existing.id,
        sessionId: existing.sessionId,
        eventType: check.eventType,
        fromStatus: existing.status,
        toStatus: input.toStatus,
        actorUserId: input.actor.userId,
        actorRole: input.actor.role,
        actorName: input.actor.name,
        reason: check.normalizedReason,
        requiresApproval: check.requiresApproval,
        approvedByUserId: check.requiresApproval ? input.actor.userId : null,
        approvedAt: check.requiresApproval ? now : null,
        amountDeltaInr: input.toStatus === 'cancelled' ? -existing.totalInr : 0,
        metadata: {
          orderNumber: existing.orderNumber,
          tableLabel: existing.tableLabel,
          stockRestoredUnits,
          wasteUnits,
        },
      })

      await tx
        .update(restaurants)
        .set({ ordersVersion: sql`${restaurants.ordersVersion} + 1` })
        .where(eq(restaurants.id, input.restaurant.id))

      return {
        ok: true as const,
        status: input.toStatus,
        eventType: check.eventType,
        stockRestoredUnits,
        wasteUnits,
      }
    })
  } catch (err) {
    console.error('[order-lifecycle] transition failed:', (err as Error).message)
    throw err
  }
}

/**
 * Edits quantity (or removes) a line item on an active order with full recalculation,
 * stock safety (restore vs waste), immutable audit log, and committed realtime bump.
 */
export async function editOrderItemQuantity(input: {
  restaurant: Restaurant
  orderId: string
  orderItemId: string
  nextQty: number
  actor: OrderActor
  reason?: string | null
  markAsWaste?: boolean
}): Promise<
  | { ok: true; totalInr: number; stockRestoredUnits: number; wasteUnits: number }
  | { ok: false; error: string; statusCode: 400 | 403 | 404 | 409 }
> {
  const config = resolveOrderConfig(input.restaurant.orderConfig)
  const todayIst = istDateString()

  return db.transaction(async (tx) => {
    const [existingOrder] = await tx
      .select()
      .from(orders)
      .where(and(eq(orders.id, input.orderId), eq(orders.restaurantId, input.restaurant.id)))
      .limit(1)
    if (!existingOrder) return { ok: false as const, error: 'Order not found.', statusCode: 404 as const }

    const allLines = await tx
      .select()
      .from(orderItems)
      .where(and(eq(orderItems.orderId, existingOrder.id), eq(orderItems.restaurantId, input.restaurant.id)))

    const target = allLines.find((l) => l.id === input.orderItemId)
    if (!target) return { ok: false as const, error: 'Order item not found.', statusCode: 404 as const }

    const check = checkOrderItemEdit({
      orderStatus: existingOrder.status,
      role: input.actor.role,
      previousQty: target.quantity,
      nextQty: input.nextQty,
      reason: input.reason,
    })
    if (!check.ok) {
      return { ok: false as const, error: check.error, statusCode: check.statusCode }
    }

    if (input.nextQty === target.quantity) {
      return { ok: true as const, totalInr: existingOrder.totalInr, stockRestoredUnits: 0, wasteUnits: 0 }
    }

    // Never leave an active order completely empty — guide staff to Cancel/Void instead.
    const remainingOtherLines = allLines.filter((l) => l.id !== target.id)
    if (input.nextQty === 0 && remainingOtherLines.length === 0) {
      return {
        ok: false as const,
        error: 'Cannot remove the last item. Cancel or void the order instead.',
        statusCode: 409 as const,
      }
    }

    const now = new Date()
    const deltaQty = input.nextQty - target.quantity
    let stockRestoredUnits = 0
    let wasteUnits = 0

    if (deltaQty < 0) {
      const removedQty = Math.abs(deltaQty)
      const plan = computeStockReversalPlan({
        stockDeducted: target.stockDeducted,
        orderedQty: target.quantity,
        alreadyRestoredQty: target.stockRestoredQty,
        alreadyWastedQty: target.wasteQty,
        removedQty,
        isPrepared: target.prepared || check.requiresApproval,
        markAsWaste: Boolean(input.markAsWaste),
      })
      stockRestoredUnits = plan.restoreQty
      wasteUnits = plan.wasteQty

      if (plan.restoreQty > 0 && target.menuItemId) {
        await tx
          .update(menuItems)
          .set({
            stockRemaining: sql`case when ${menuItems.dailyStock} is not null and ${menuItems.stockResetDate} = ${todayIst} then least(${menuItems.dailyStock}, coalesce(${menuItems.stockRemaining}, 0) + ${plan.restoreQty}) else ${menuItems.stockRemaining} end`,
            isAvailable: sql`case when ${menuItems.dailyStock} is not null and ${menuItems.stockResetDate} = ${todayIst} and coalesce(${menuItems.stockRemaining}, 0) + ${plan.restoreQty} > 0 then true else ${menuItems.isAvailable} end`,
            updatedAt: now,
          })
          .where(and(eq(menuItems.id, target.menuItemId), eq(menuItems.restaurantId, input.restaurant.id)))
      }

      if (input.nextQty === 0) {
        await tx.delete(orderItems).where(eq(orderItems.id, target.id))
      } else {
        await tx
          .update(orderItems)
          .set({
            quantity: input.nextQty,
            stockRestoredQty: target.stockRestoredQty + plan.restoreQty,
            wasteQty: target.wasteQty + plan.wasteQty,
          })
          .where(eq(orderItems.id, target.id))
      }
    } else {
      // Increasing quantity — decrement daily stock atomically if stock-tracked!
      if (target.stockDeducted && target.menuItemId) {
        const [decremented] = await tx
          .update(menuItems)
          .set({
            stockRemaining: sql`case when ${menuItems.stockResetDate} = ${todayIst} then greatest(0, coalesce(${menuItems.stockRemaining}, ${menuItems.dailyStock}) - ${deltaQty}) else greatest(0, ${menuItems.dailyStock} - ${deltaQty}) end`,
            stockResetDate: todayIst,
            isAvailable: sql`case when (case when ${menuItems.stockResetDate} = ${todayIst} then coalesce(${menuItems.stockRemaining}, ${menuItems.dailyStock}) - ${deltaQty} else ${menuItems.dailyStock} - ${deltaQty} end) <= 0 then false else ${menuItems.isAvailable} end`,
            updatedAt: now,
          })
          .where(
            and(
              eq(menuItems.id, target.menuItemId),
              eq(menuItems.restaurantId, input.restaurant.id),
              sql`(case when ${menuItems.stockResetDate} = ${todayIst} then coalesce(${menuItems.stockRemaining}, ${menuItems.dailyStock}) else ${menuItems.dailyStock} end) >= ${deltaQty}`,
            ),
          )
          .returning({ id: menuItems.id })

        if (!decremented) {
          return {
            ok: false as const,
            error: `Not enough daily stock remaining to add ${deltaQty} more ${target.nameSnapshot}.`,
            statusCode: 409 as const,
          }
        }
      }
      await tx.update(orderItems).set({ quantity: input.nextQty }).where(eq(orderItems.id, target.id))
    }

    const updatedLines = [
      ...remainingOtherLines,
      ...(input.nextQty > 0 ? [{ priceInrSnapshot: target.priceInrSnapshot, quantity: input.nextQty }] : []),
    ]
    const totals = recalculateOrderTotals({
      lines: updatedLines,
      gstPercent: config.gstPercent,
      serviceChargePercent: config.serviceChargePercent,
    })

    await tx
      .update(orders)
      .set({
        subtotalInr: totals.subtotalInr,
        taxInr: totals.taxInr,
        serviceChargeInr: totals.serviceChargeInr,
        totalInr: totals.totalInr,
        revision: sql`${orders.revision} + 1` as unknown as number,
        exceptionFlag: existingOrder.exceptionFlag || check.isException,
        updatedAt: now,
      })
      .where(and(eq(orders.id, existingOrder.id), eq(orders.restaurantId, input.restaurant.id)))

    await tx.insert(orderEvents).values({
      restaurantId: input.restaurant.id,
      orderId: existingOrder.id,
      sessionId: existingOrder.sessionId,
      eventType: input.nextQty === 0 ? 'item_removed' : 'item_edited',
      fromStatus: existingOrder.status,
      toStatus: existingOrder.status,
      actorUserId: input.actor.userId,
      actorRole: input.actor.role,
      actorName: input.actor.name,
      reason: check.normalizedReason,
      requiresApproval: check.requiresApproval,
      approvedByUserId: check.requiresApproval ? input.actor.userId : null,
      approvedAt: check.requiresApproval ? now : null,
      amountDeltaInr: totals.totalInr - existingOrder.totalInr,
      metadata: {
        orderNumber: existingOrder.orderNumber,
        tableLabel: existingOrder.tableLabel,
        itemName: target.nameSnapshot,
        previousQty: target.quantity,
        nextQty: input.nextQty,
        stockRestoredUnits,
        wasteUnits,
      },
    })

    await tx
      .update(restaurants)
      .set({ ordersVersion: sql`${restaurants.ordersVersion} + 1` })
      .where(eq(restaurants.id, input.restaurant.id))

    return { ok: true as const, totalInr: totals.totalInr, stockRestoredUnits, wasteUnits }
  })
}

/**
 * Records a controlled, immutable adjustment/reversal against an already-closed (paid) table session.
 * Never silently alters closed historical orders or session totals.
 */
export async function recordPaidSessionAdjustment(input: {
  restaurantId: string
  sessionId: string
  kind: PaidAdjustmentKind
  amountDeltaInr: number
  reason: string
  actor: OrderActor
}): Promise<{ ok: true; eventId: string } | { ok: false; error: string; statusCode: 400 | 403 | 404 | 409 }> {
  return db.transaction(async (tx) => {
    const [session] = await tx
      .select()
      .from(tableSessions)
      .where(and(eq(tableSessions.id, input.sessionId), eq(tableSessions.restaurantId, input.restaurantId)))
      .limit(1)
    if (!session) return { ok: false as const, error: 'Table bill not found.', statusCode: 404 as const }

    const check = checkPaidSessionAdjustment({
      role: input.actor.role,
      sessionStatus: session.status,
      kind: input.kind,
      amountDeltaInr: input.amountDeltaInr,
      reason: input.reason,
    })
    if (!check.ok) {
      return { ok: false as const, error: check.error, statusCode: check.statusCode }
    }

    const eventType = input.kind === 'refund' || input.kind === 'reversal' ? 'session_reversed' : 'session_adjusted'
    const now = new Date()

    const [created] = await tx
      .insert(orderEvents)
      .values({
        restaurantId: input.restaurantId,
        sessionId: session.id,
        orderId: null,
        eventType,
        fromStatus: 'closed',
        toStatus: 'closed',
        actorUserId: input.actor.userId,
        actorRole: input.actor.role,
        actorName: input.actor.name,
        reason: check.normalizedReason,
        requiresApproval: true,
        approvedByUserId: input.actor.userId,
        approvedAt: now,
        amountDeltaInr: check.amountDeltaInr,
        metadata: {
          tableLabel: session.tableLabel,
          adjustmentKind: input.kind,
          paymentMethod: session.paymentMethod,
        },
      })
      .returning({ id: orderEvents.id })

    // Mark related orders with exceptionFlag so managers see them immediately in Order History
    await tx
      .update(orders)
      .set({ exceptionFlag: true, updatedAt: now })
      .where(and(eq(orders.sessionId, session.id), eq(orders.restaurantId, input.restaurantId)))

    await tx
      .update(restaurants)
      .set({ ordersVersion: sql`${restaurants.ordersVersion} + 1` })
      .where(eq(restaurants.id, input.restaurantId))

    return { ok: true as const, eventId: created!.id }
  })
}

export async function getOrderWithEvents(restaurantId: string, orderId: string) {
  const [order] = await db
    .select()
    .from(orders)
    .where(and(eq(orders.id, orderId), eq(orders.restaurantId, restaurantId)))
    .limit(1)
  if (!order) return null

  const [items, events] = await Promise.all([
    db
      .select()
      .from(orderItems)
      .where(and(eq(orderItems.orderId, order.id), eq(orderItems.restaurantId, restaurantId))),
    db
      .select()
      .from(orderEvents)
      .where(and(eq(orderEvents.orderId, order.id), eq(orderEvents.restaurantId, restaurantId)))
      .orderBy(desc(orderEvents.createdAt))
      .limit(60),
  ])

  return {
    order: {
      ...order,
      createdAt: order.createdAt.toISOString(),
      updatedAt: order.updatedAt.toISOString(),
      verifiedAt: order.verifiedAt?.toISOString() ?? null,
      kitchenStartedAt: order.kitchenStartedAt?.toISOString() ?? null,
      readyAt: order.readyAt?.toISOString() ?? null,
      servedAt: order.servedAt?.toISOString() ?? null,
    },
    items,
    events: events.map((e) => ({ ...e, createdAt: e.createdAt.toISOString() })),
  }
}

export type ExceptionFilter = 'all' | 'exceptions' | 'cancellations' | 'edits' | 'paid'

export async function listOrderExceptionsAndHistory(restaurantId: string, filter: ExceptionFilter = 'all') {
  const eventFilter =
    filter === 'exceptions'
      ? inArray(orderEvents.eventType, ['cancelled', 'voided', 'item_edited', 'item_removed', 'session_adjusted', 'session_reversed'])
      : filter === 'cancellations'
        ? inArray(orderEvents.eventType, ['cancelled', 'voided'])
        : filter === 'edits'
          ? inArray(orderEvents.eventType, ['item_edited', 'item_removed'])
          : filter === 'paid'
            ? inArray(orderEvents.eventType, ['session_adjusted', 'session_reversed', 'session_closed'])
            : undefined

  const [events, closedSessions, exceptionCounts] = await Promise.all([
    db
      .select()
      .from(orderEvents)
      .where(eventFilter ? and(eq(orderEvents.restaurantId, restaurantId), eventFilter) : eq(orderEvents.restaurantId, restaurantId))
      .orderBy(desc(orderEvents.createdAt))
      .limit(120),
    db
      .select({
        id: tableSessions.id,
        tableLabel: tableSessions.tableLabel,
        guestName: tableSessions.guestName,
        paymentMethod: tableSessions.paymentMethod,
        closedAt: tableSessions.closedAt,
      })
      .from(tableSessions)
      .where(and(eq(tableSessions.restaurantId, restaurantId), eq(tableSessions.status, 'closed')))
      .orderBy(desc(tableSessions.closedAt))
      .limit(25),
    db
      .select({
        eventType: orderEvents.eventType,
        cnt: sql<number>`count(*)::int`,
        delta: sql<number>`coalesce(sum(${orderEvents.amountDeltaInr}), 0)::int`,
      })
      .from(orderEvents)
      .where(eq(orderEvents.restaurantId, restaurantId))
      .groupBy(orderEvents.eventType),
  ])

  const countMap = new Map(exceptionCounts.map((r) => [r.eventType, r]))
  return {
    events: events.map((e) => ({
      id: e.id,
      orderId: e.orderId,
      sessionId: e.sessionId,
      eventType: e.eventType,
      fromStatus: e.fromStatus,
      toStatus: e.toStatus,
      actorRole: e.actorRole,
      actorName: e.actorName,
      reason: e.reason,
      requiresApproval: e.requiresApproval,
      amountDeltaInr: e.amountDeltaInr,
      metadata: (e.metadata ?? {}) as Record<string, unknown>,
      createdAt: e.createdAt.toISOString(),
    })),
    closedSessions: closedSessions.map((s) => ({
      ...s,
      closedAt: s.closedAt?.toISOString() ?? null,
    })),
    summary: {
      cancellations: (countMap.get('cancelled')?.cnt ?? 0) + (countMap.get('voided')?.cnt ?? 0),
      edits: (countMap.get('item_edited')?.cnt ?? 0) + (countMap.get('item_removed')?.cnt ?? 0),
      paidAdjustments:
        (countMap.get('session_adjusted')?.cnt ?? 0) + (countMap.get('session_reversed')?.cnt ?? 0),
      paidAdjustmentDeltaInr:
        (countMap.get('session_adjusted')?.delta ?? 0) + (countMap.get('session_reversed')?.delta ?? 0),
    },
  }
}
