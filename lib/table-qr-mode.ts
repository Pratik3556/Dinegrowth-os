export const TABLE_QR_REVIEW_WINDOW_MS = 5 * 60 * 1000 // 5 minutes post-payment

export type TableQrOverrideMode = 'auto' | 'payment' | 'review' | 'ordering'
export type TableQrOverride = { mode: TableQrOverrideMode; updatedAt: number; sessionId?: string }
export type TableQrStateMap = Record<string, TableQrOverride>

export function readTableQrStateMap(branding: unknown): TableQrStateMap {
  if (!branding || typeof branding !== 'object') return {}
  const raw = (branding as { tableQrState?: unknown }).tableQrState
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const out: TableQrStateMap = {}
  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    if (!val || typeof val !== 'object') continue
    const v = val as { mode?: unknown; updatedAt?: unknown; sessionId?: unknown }
    if (v.mode !== 'auto' && v.mode !== 'payment' && v.mode !== 'review' && v.mode !== 'ordering') continue
    out[key] = {
      mode: v.mode,
      updatedAt: Number(v.updatedAt) || 0,
      ...(typeof v.sessionId === 'string' ? { sessionId: v.sessionId } : {}),
    }
  }
  return out
}

/**
 * Resolves whether scanning a table's QR code opens:
 * - `'ordering'` — while dining on an open session, after 5 min post-payment, or after manual staff reset
 * - `'payment'`  — while an open session's bill request has been attended / sent to payment
 * - `'review'`   — automatically for 5 minutes after bill is marked paid, OR when staff manually switches a free table to review mode
 */
export function resolveTableQrMode(input: {
  hasActiveSession: boolean
  activeSessionId?: string | null
  lastClosedAtMs: number | null
  override?: TableQrOverride | null
  nowMs?: number
}): {
  mode: 'ordering' | 'payment' | 'review'
  source: 'active_session' | 'bill_attended' | 'post_payment_window' | 'manual_override' | 'default'
  reviewSecondsLeft: number
} {
  const now = input.nowMs ?? Date.now()

  // Active unpaid session: either normal ordering OR payment screen once bill is attended!
  if (input.hasActiveSession) {
    if (
      input.override?.mode === 'payment' &&
      (!input.override.sessionId || !input.activeSessionId || input.override.sessionId === input.activeSessionId)
    ) {
      return { mode: 'payment', source: 'bill_attended', reviewSecondsLeft: 0 }
    }
    return { mode: 'ordering', source: 'active_session', reviewSecondsLeft: 0 }
  }

  // Staff manually forced review mode on a free/paid table
  if (input.override?.mode === 'review') {
    return { mode: 'review', source: 'manual_override', reviewSecondsLeft: 0 }
  }

  // Staff manually reset table QR back to ordering AFTER the last payment
  if (
    input.override?.mode === 'ordering' &&
    input.override.updatedAt >= (input.lastClosedAtMs ?? 0)
  ) {
    return { mode: 'ordering', source: 'manual_override', reviewSecondsLeft: 0 }
  }

  // Automatic 5-minute review window right after the bill is marked paid
  if (input.lastClosedAtMs && now >= input.lastClosedAtMs) {
    const elapsed = now - input.lastClosedAtMs
    if (elapsed < TABLE_QR_REVIEW_WINDOW_MS) {
      return {
        mode: 'review',
        source: 'post_payment_window',
        reviewSecondsLeft: Math.ceil((TABLE_QR_REVIEW_WINDOW_MS - elapsed) / 1000),
      }
    }
  }

  return { mode: 'ordering', source: 'default', reviewSecondsLeft: 0 }
}
