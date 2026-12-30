import { describe, expect, it } from 'vitest'
import { TABLE_QR_REVIEW_WINDOW_MS, resolveTableQrMode } from '@/lib/table-qr-mode'

describe('table QR mode & 5-minute post-payment review window', () => {
  const now = 1_800_000_000_000

  it('always locks QR to ordering while an unpaid session is active (even if manual review override exists)', () => {
    expect(
      resolveTableQrMode({
        hasActiveSession: true,
        lastClosedAtMs: now - 10_000,
        override: { mode: 'review', updatedAt: now },
        nowMs: now,
      }),
    ).toEqual({ mode: 'ordering', source: 'active_session', reviewSecondsLeft: 0 })
  })

  it('switches table QR to review portal automatically for 5 minutes after bill is paid', () => {
    const res = resolveTableQrMode({
      hasActiveSession: false,
      lastClosedAtMs: now - 2 * 60 * 1000,
      nowMs: now,
    })
    expect(res.mode).toBe('review')
    expect(res.source).toBe('post_payment_window')
    expect(res.reviewSecondsLeft).toBe(180)
  })

  it('auto-restarts ordering mode cleanly once 5 minutes have elapsed', () => {
    expect(
      resolveTableQrMode({
        hasActiveSession: false,
        lastClosedAtMs: now - TABLE_QR_REVIEW_WINDOW_MS - 1,
        nowMs: now,
      }),
    ).toEqual({ mode: 'ordering', source: 'default', reviewSecondsLeft: 0 })
  })

  it('lets staff end the 5-minute review window early or force review mode when paid', () => {
    expect(
      resolveTableQrMode({
        hasActiveSession: false,
        lastClosedAtMs: now - 60_000,
        override: { mode: 'ordering', updatedAt: now - 30_000 },
        nowMs: now,
      }),
    ).toEqual({ mode: 'ordering', source: 'manual_override', reviewSecondsLeft: 0 })

    expect(
      resolveTableQrMode({
        hasActiveSession: false,
        lastClosedAtMs: now - 60 * 60 * 1000,
        override: { mode: 'review', updatedAt: now - 10_000 },
        nowMs: now,
      }),
    ).toEqual({ mode: 'review', source: 'manual_override', reviewSecondsLeft: 0 })
  })
})
