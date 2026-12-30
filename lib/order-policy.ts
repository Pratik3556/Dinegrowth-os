import type { MemberRole, OrderStatus } from '@/lib/db/schema'
import type { OrderFlowMode } from '@/lib/branding'

export type OrderEventType =
  | 'created'
  | 'status_changed'
  | 'item_edited'
  | 'item_removed'
  | 'cancelled'
  | 'voided'
  | 'stock_adjusted'
  | 'session_adjusted'
  | 'session_reversed'
  | 'session_closed'

export type PaidAdjustmentKind =
  | 'refund'
  | 'reversal'
  | 'discount_correction'
  | 'tip_correction'
  | 'note'

/**
 * Single authoritative order state machine shared across API routes, server actions, and tests.
 * Terminal states (`completed`, `cancelled`) never move backward or resurrect.
 */
export const ALLOWED_ORDER_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  pending_verification: ['approved', 'sent_to_kitchen', 'cancelled'],
  approved: ['sent_to_kitchen', 'preparing', 'cancelled'],
  sent_to_kitchen: ['preparing', 'ready', 'cancelled'],
  preparing: ['ready', 'cancelled'],
  ready: ['served', 'cancelled'],
  served: ['completed', 'cancelled'],
  completed: [],
  cancelled: [],
}

/** States where food may already be started/cooked/plated — edits/cancellations require manager/owner + reason. */
export const POST_PREP_STATUSES: ReadonlySet<OrderStatus> = new Set([
  'preparing',
  'ready',
  'served',
])

export function isTerminalStatus(status: OrderStatus): boolean {
  return status === 'completed' || status === 'cancelled'
}

export function isPostPrepStatus(status: OrderStatus): boolean {
  return POST_PREP_STATUSES.has(status)
}

export function isPrivilegedOrderRole(role: MemberRole): boolean {
  return role === 'owner' || role === 'manager'
}

export function getInitialOrderStatus(input: {
  source: 'qr' | 'waiter'
  orderFlow: OrderFlowMode
  enableWaiterPortal: boolean
}): { ok: true; status: OrderStatus } | { ok: false; error: string; statusCode: number } {
  if (input.source === 'qr' && input.orderFlow === 'waiter_only') {
    return {
      ok: false,
      error: 'Please ask your server to place this order.',
      statusCode: 409,
    }
  }
  if (input.source === 'waiter') {
    return { ok: true, status: 'sent_to_kitchen' }
  }
  if (input.orderFlow === 'direct_to_kitchen' || !input.enableWaiterPortal) {
    return { ok: true, status: 'sent_to_kitchen' }
  }
  return { ok: true, status: 'pending_verification' }
}

export type TransitionCheckResult =
  | {
      ok: true
      isException: boolean
      eventType: OrderEventType
      requiresApproval: boolean
      normalizedReason: string | null
    }
  | {
      ok: false
      error: string
      statusCode: 400 | 403 | 409
    }

const MIN_REASON_LENGTH = 3

/**
 * Validates whether `role` may move an order from `fromStatus` → `toStatus`.
 * Blocks skipped steps, terminal reversals, unauthorized roles, and missing reasons on exceptions.
 */
export function checkOrderTransition(input: {
  fromStatus: OrderStatus
  toStatus: OrderStatus
  role: MemberRole
  reason?: string | null
  orderFlow?: OrderFlowMode
}): TransitionCheckResult {
  const { fromStatus, toStatus, role } = input
  const normalizedReason = input.reason?.trim().slice(0, 240) || null

  if (fromStatus === toStatus) {
    return {
      ok: false,
      error: `Order is already marked as ${fromStatus.replaceAll('_', ' ')}.`,
      statusCode: 409,
    }
  }

  if (isTerminalStatus(fromStatus)) {
    return {
      ok: false,
      error:
        fromStatus === 'completed'
          ? 'Paid orders cannot be changed directly. Record a controlled adjustment or reversal instead.'
          : 'Cancelled or voided orders cannot be reopened.',
      statusCode: 409,
    }
  }

  const allowedTargets = ALLOWED_ORDER_TRANSITIONS[fromStatus] ?? []
  if (!allowedTargets.includes(toStatus)) {
    return {
      ok: false,
      error: `Cannot move an order from "${fromStatus.replaceAll('_', ' ')}" directly to "${toStatus.replaceAll('_', ' ')}".`,
      statusCode: 409,
    }
  }

  // `completed` happens only through bill settlement (closeSessionId), never arbitrary PATCH.
  if (toStatus === 'completed') {
    return {
      ok: false,
      error: 'Mark the table bill as paid to complete served orders.',
      statusCode: 409,
    }
  }

  // Role authorization
  if (toStatus === 'preparing' || toStatus === 'ready') {
    if (role !== 'kitchen' && role !== 'manager' && role !== 'owner') {
      return {
        ok: false,
        error: 'Only Kitchen, Manager, or Owner can update cooking progress.',
        statusCode: 403,
      }
    }
  } else if (toStatus === 'approved' || toStatus === 'sent_to_kitchen' || toStatus === 'served') {
    if (role !== 'waiter' && role !== 'manager' && role !== 'owner') {
      return {
        ok: false,
        error: 'Only Waiter, Manager, or Owner can perform this floor step.',
        statusCode: 403,
      }
    }
  } else if (toStatus === 'cancelled') {
    const postPrep = isPostPrepStatus(fromStatus)
    if (postPrep) {
      if (!isPrivilegedOrderRole(role)) {
        return {
          ok: false,
          error: 'Manager or Owner approval is required to cancel or void an order after kitchen prep starts.',
          statusCode: 403,
        }
      }
    } else if (role !== 'waiter' && role !== 'manager' && role !== 'owner') {
      return {
        ok: false,
        error: 'Only Waiter, Manager, or Owner can cancel this order.',
        statusCode: 403,
      }
    }

    if (!normalizedReason || normalizedReason.length < MIN_REASON_LENGTH) {
      return {
        ok: false,
        error: 'Please enter a short reason (at least 3 characters) to cancel or void this order.',
        statusCode: 400,
      }
    }

    return {
      ok: true,
      isException: true,
      eventType: postPrep ? 'voided' : 'cancelled',
      requiresApproval: postPrep,
      normalizedReason,
    }
  }

  return {
    ok: true,
    isException: false,
    eventType: 'status_changed',
    requiresApproval: false,
    normalizedReason,
  }
}

export type ItemEditCheckResult =
  | {
      ok: true
      isException: boolean
      requiresApproval: boolean
      normalizedReason: string | null
    }
  | {
      ok: false
      error: string
      statusCode: 400 | 403 | 409
    }

/**
 * Validates editing or removing a line item on an active order.
 * Pre-prep edits allowed for Waiter/Manager/Owner (reason required on reduction/removal).
 * Post-prep edits require Manager/Owner + mandatory reason.
 */
export function checkOrderItemEdit(input: {
  orderStatus: OrderStatus
  role: MemberRole
  previousQty: number
  nextQty: number
  reason?: string | null
}): ItemEditCheckResult {
  const normalizedReason = input.reason?.trim().slice(0, 240) || null

  if (isTerminalStatus(input.orderStatus)) {
    return {
      ok: false,
      error:
        input.orderStatus === 'completed'
          ? 'Paid orders cannot be edited. Use a controlled bill adjustment or reversal instead.'
          : 'Cancelled or voided orders cannot be edited.',
      statusCode: 409,
    }
  }

  if (!Number.isInteger(input.nextQty) || input.nextQty < 0 || input.nextQty > 30) {
    return { ok: false, error: 'Quantity must be between 0 and 30.', statusCode: 400 }
  }

  const isReduction = input.nextQty < input.previousQty
  const postPrep = isPostPrepStatus(input.orderStatus)

  if (postPrep && !isPrivilegedOrderRole(input.role)) {
    return {
      ok: false,
      error: 'Manager or Owner approval is required to edit items after kitchen preparation starts.',
      statusCode: 403,
    }
  }

  if (!postPrep && input.role !== 'waiter' && !isPrivilegedOrderRole(input.role)) {
    return {
      ok: false,
      error: 'Only Waiter, Manager, or Owner can edit items on an active order.',
      statusCode: 403,
    }
  }

  if ((isReduction || postPrep) && (!normalizedReason || normalizedReason.length < MIN_REASON_LENGTH)) {
    return {
      ok: false,
      error: 'Please enter a short reason (at least 3 characters) for this item change.',
      statusCode: 400,
    }
  }

  return {
    ok: true,
    isException: isReduction || postPrep,
    requiresApproval: postPrep,
    normalizedReason,
  }
}

/**
 * Computes safe, bounded, anti-double-restore stock adjustment when cancelling or reducing a line item.
 * Prepared or wasted items are recorded as waste and NEVER returned to sellable stock.
 */
export function computeStockReversalPlan(input: {
  stockDeducted: boolean
  orderedQty: number
  alreadyRestoredQty: number
  alreadyWastedQty: number
  removedQty: number
  isPrepared: boolean
  markAsWaste: boolean
}): { restoreQty: number; wasteQty: number } {
  const safeRemoved = Math.max(0, Math.floor(input.removedQty))
  if (safeRemoved === 0) return { restoreQty: 0, wasteQty: 0 }

  // Available un-accounted units remaining on this order line
  const maxRemainingAccountable = Math.max(
    0,
    input.orderedQty - Math.max(0, input.alreadyRestoredQty) - Math.max(0, input.alreadyWastedQty),
  )
  const boundedRemoved = Math.min(safeRemoved, maxRemainingAccountable)
  if (boundedRemoved === 0) return { restoreQty: 0, wasteQty: 0 }

  // If the dish was already prepared or explicitly marked wasted, NEVER restore to sellable stock.
  if (input.isPrepared || input.markAsWaste) {
    return { restoreQty: 0, wasteQty: boundedRemoved }
  }

  // Only restore if stock was actually deducted when the order was placed.
  if (!input.stockDeducted) {
    return { restoreQty: 0, wasteQty: 0 }
  }

  return { restoreQty: boundedRemoved, wasteQty: 0 }
}

/**
 * Validates a controlled reversal or adjustment on an already-closed (paid) table session.
 */
export function checkPaidSessionAdjustment(input: {
  role: MemberRole
  sessionStatus: 'open' | 'bill_requested' | 'closed'
  kind: PaidAdjustmentKind
  amountDeltaInr: number
  reason?: string | null
}): { ok: true; normalizedReason: string; amountDeltaInr: number } | { ok: false; error: string; statusCode: 400 | 403 | 409 } {
  if (!isPrivilegedOrderRole(input.role)) {
    return {
      ok: false,
      error: 'Only an Owner or Manager can record adjustments or reversals on paid bills.',
      statusCode: 403,
    }
  }
  if (input.sessionStatus !== 'closed') {
    return {
      ok: false,
      error: 'Only closed (paid) bills use controlled reversals. Edit open bills directly.',
      statusCode: 409,
    }
  }
  const normalizedReason = input.reason?.trim().slice(0, 240) ?? ''
  if (normalizedReason.length < MIN_REASON_LENGTH) {
    return {
      ok: false,
      error: 'Please enter a reason (at least 3 characters) for this paid-bill adjustment.',
      statusCode: 400,
    }
  }
  const amount = Math.round(input.amountDeltaInr)
  if (!Number.isFinite(amount) || Math.abs(amount) > 500_000) {
    return { ok: false, error: 'Adjustment amount is out of range.', statusCode: 400 }
  }
  if ((input.kind === 'refund' || input.kind === 'reversal') && amount >= 0) {
    return {
      ok: false,
      error: 'Refund and reversal entries must use a negative amount (e.g. -250).',
      statusCode: 400,
    }
  }
  return { ok: true, normalizedReason, amountDeltaInr: amount }
}

const IDEMPOTENCY_RE = /^[a-zA-Z0-9:_-]{8,128}$/

export function normalizeIdempotencyKey(raw: string | null | undefined): string | null {
  if (!raw) return null
  const clean = raw.trim()
  return IDEMPOTENCY_RE.test(clean) ? clean : null
}

/** Recalculates order totals cleanly using integer INR arithmetic. */
export function recalculateOrderTotals(input: {
  lines: Array<{ priceInrSnapshot: number; quantity: number }>
  gstPercent: number
  serviceChargePercent: number
}): { subtotalInr: number; taxInr: number; serviceChargeInr: number; totalInr: number } {
  const subtotalInr = input.lines.reduce(
    (sum, line) => sum + Math.max(0, line.priceInrSnapshot) * Math.max(0, line.quantity),
    0,
  )
  const taxInr = Math.round((subtotalInr * Math.max(0, input.gstPercent)) / 100)
  const serviceChargeInr = Math.round((subtotalInr * Math.max(0, input.serviceChargePercent)) / 100)
  return {
    subtotalInr,
    taxInr,
    serviceChargeInr,
    totalInr: subtotalInr + taxInr + serviceChargeInr,
  }
}
