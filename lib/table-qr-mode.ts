export const TABLE_QR_REVIEW_WINDOW_MS = 5 * 60 * 1000 // 5 minutes post-payment

export type TableQrOverrideMode = 'auto' | 'review' | 'ordering'
export type TableQrOverride = { mode: TableQrOverrideMode; updatedAt: number }
export type TableQrStateMap = Record<string, TableQrOverride>

export function readTableQrStateMap(branding: unknown): TableQrStateMap {
  if (!branding || typeof branding !== 'object') return {}
  const raw = (branding as { tableQrState?: unknown }).tableQrState
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const out: TableQrStateMap = {}
  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    if (!val || typeof val !== 'object') continue
    const v = val as { mode?: unknown; updatedAt?: unknown }
    if (v.mode !== 'auto' && v.mode !== 'review' && v.mode !== 'ordering') continue
    out[key] = { mode: v.mode, updatedAt: Number(v.updatedAt) || 0 }
  }
  return out
}

/**
 * Resolves whether scanning a table's QR code opens:
 * - `'ordering'` — while an unpaid bill is active (ALWAYS locked), after 5 min post-payment, or after manual staff reset
 * - `'review'`   — automatically for 5 minutes after bill is marked paid, OR when staff manually switches a free table to review mode
 */
export function resolveTableQrMode(input: {
  hasActiveSession: boolean
  lastClosedAtMs: number | null
  override?: TableQrOverride | null
  nowMs?: number
}): {
  mode: 'ordering' | 'review'
  source: 'active_session' | 'post_payment_window' | 'manual_override' | 'default'
  reviewSecondsLeft: number
} {
  const now = input.nowMs ?? Date.now()

  // Hard lock: NEVER switch QR away while the table has an unpaid session!
  if (input.hasActiveSession) {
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
