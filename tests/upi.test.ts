import { describe, expect, it } from 'vitest'
import {
  buildUpiAppLinks,
  buildUpiPayUri,
  parseUpiUri,
  paymentConfigSchema,
  sanitizeSplitPayments,
  sumSplitPayments,
} from '@/lib/upi'
import { signTableOrderHistory, verifyTableOrderHistory } from '@/lib/table-pin'
import { TABLE_QR_REVIEW_WINDOW_MS, resolveTableQrMode } from '@/lib/table-qr-mode'

describe('UPI parser & URI builder', () => {
  it('parses a standard NPCI merchant UPI QR URI', () => {
    const res = parseUpiUri('upi://pay?pa=spicegarden@okhdfcbank&pn=Spice%20Garden&mc=5812&cu=INR&tn=Table')
    expect(res.compatible).toBe(true)
    if (res.compatible) {
      expect(res.upiId).toBe('spicegarden@okhdfcbank')
      expect(res.merchantName).toBe('Spice Garden')
      expect(res.merchantCode).toBe('5812')
      expect(res.currency).toBe('INR')
    }
  })

  it('rejects non-UPI, javascript, invalid VPA, and non-INR payloads', () => {
    expect(parseUpiUri('https://example.com/pay').compatible).toBe(false)
    expect(parseUpiUri('javascript:alert(1)').compatible).toBe(false)
    expect(parseUpiUri('upi://pay?pa=not-a-vpa&cu=INR').compatible).toBe(false)
    expect(parseUpiUri('upi://pay?pa=shop@upi&cu=USD').compatible).toBe(false)
  })

  it('builds a clean amount-specific UPI payment URI', () => {
    const uri = buildUpiPayUri({
      upiId: 'cafe@okaxis',
      merchantName: 'Corner Cafe',
      merchantCode: '5812',
      amountInr: 450,
      note: 'Table T4',
      transactionRef: 'ORD-123',
    })
    expect(uri.startsWith('upi://pay?')).toBe(true)
    expect(uri).toContain('pa=cafe%40okaxis')
    expect(uri).toContain('am=450.00')
    expect(uri).toContain('cu=INR')
    expect(uri).toContain('tr=ORD-123')
  })

  it('validates dynamic and fallback payment configs strictly', () => {
    expect(
      paymentConfigSchema.safeParse({
        enabled: true,
        mode: 'dynamic_upi',
        upiId: 'bad-id',
        merchantName: 'Test',
      }).success,
    ).toBe(false)

    expect(
      paymentConfigSchema.safeParse({
        enabled: true,
        mode: 'fallback_qr',
        merchantName: 'Test',
      }).success,
    ).toBe(false)

    expect(
      paymentConfigSchema.safeParse({
        enabled: true,
        mode: 'dynamic_upi',
        upiId: 'test@okicici',
        merchantName: 'Test Bistro',
      }).success,
    ).toBe(true)
  })
})

describe('Dynamic Table QR Menu → Payment → Review → Reset cycle', () => {
  it('switches to payment only while active session matches', () => {
    const active = resolveTableQrMode({
      hasActiveSession: true,
      activeSessionId: 'sess-1',
      lastClosedAtMs: null,
      override: { mode: 'payment', sessionId: 'sess-1', updatedAt: Date.now() },
    })
    expect(active.mode).toBe('payment')
    expect(active.source).toBe('bill_attended')

    const mismatched = resolveTableQrMode({
      hasActiveSession: true,
      activeSessionId: 'sess-2',
      lastClosedAtMs: null,
      override: { mode: 'payment', sessionId: 'sess-1', updatedAt: Date.now() },
    })
    expect(mismatched.mode).toBe('ordering')
  })

  it('enters 5-min review after payment and resets afterward', () => {
    const now = Date.now()
    expect(
      resolveTableQrMode({ hasActiveSession: false, lastClosedAtMs: now - 60_000, nowMs: now }).mode,
    ).toBe('review')
    expect(
      resolveTableQrMode({
        hasActiveSession: false,
        lastClosedAtMs: now - TABLE_QR_REVIEW_WINDOW_MS - 1000,
        nowMs: now,
      }).mode,
    ).toBe('ordering')
  })

  it('sanitizes and sums split tender payments', () => {
    const split = sanitizeSplitPayments({ upiInr: 400, cashInr: 250, cardInr: 0 })
    expect(split).toEqual({ upiInr: 400, cashInr: 250 })
    expect(sumSplitPayments(split)).toBe(650)
  })

  it('builds app-specific UPI deep links for reputed Indian payment apps', () => {
    const links = buildUpiAppLinks({
      upiId: 'bistro@okhdfcbank',
      merchantName: 'Bistro Nine',
      amountInr: 966,
      note: 'Table T8 Bill',
      transactionRef: 'ORD-T8',
    })
    const ids = links.map((l) => l.id)
    expect(ids).toEqual(['gpay', 'phonepe', 'paytm', 'bhim', 'amazonpay', 'cred', 'other'])
    expect(links.find((l) => l.id === 'gpay')?.href.startsWith('tez://upi/pay?')).toBe(true)
    expect(links.find((l) => l.id === 'phonepe')?.href.startsWith('phonepe://pay?')).toBe(true)
    expect(links.find((l) => l.id === 'paytm')?.href.startsWith('paytmmp://pay?')).toBe(true)
    expect(links.find((l) => l.id === 'bhim')?.href.startsWith('bhim://upi/pay?')).toBe(true)
    expect(links.find((l) => l.id === 'amazonpay')?.href.startsWith('amazonpay://upi/pay?')).toBe(true)
    expect(links.find((l) => l.id === 'cred')?.href.startsWith('credpay://upi/pay?')).toBe(true)
    expect(links.find((l) => l.id === 'other')?.href.startsWith('upi://pay?')).toBe(true)
    for (const link of links) {
      expect(link.href).toContain('am=966.00')
      expect(link.href).toContain('pa=bistro%40okhdfcbank')
    }
  })

  it('signs and verifies device-scoped guest order history cookies safely', () => {
    const cookie = signTableOrderHistory('rest-1', ['ORD-ABC12', 'ord-def34', 'ORD-ABC12'])
    expect(verifyTableOrderHistory(cookie, 'rest-1')).toEqual(['ORD-ABC12', 'ORD-DEF34'])
    // Tenant mismatch must fail closed
    expect(verifyTableOrderHistory(cookie, 'rest-2')).toEqual([])
    // Tampered payload must fail closed
    expect(verifyTableOrderHistory(`${cookie}x`, 'rest-1')).toEqual([])
    // Expired cookie must fail closed
    expect(verifyTableOrderHistory(cookie, 'rest-1', Date.now() + 200 * 86_400_000)).toEqual([])
  })
})
