import { createHmac } from 'node:crypto'
import { cookies, headers } from 'next/headers'
import { safeEqual } from '@/lib/security'

export const APP_GATE_COOKIE = 'dg_app_gate'
const GATE_TTL_MS = 24 * 60 * 60 * 1000 // 24 hours

function gateSigningSecret(): string {
  return process.env.SESSION_SECRET || process.env.CRON_SECRET || 'dinegrowth-app-gate-secret'
}

export function isAccessPinGateEnabled(): boolean {
  return Boolean(process.env.APP_ACCESS_PIN?.trim())
}

export function verifyAccessPin(submitted: string): boolean {
  const expected = process.env.APP_ACCESS_PIN?.trim()
  if (!expected) {
    // Fail closed in production so missing config never silently re-opens public signup
    return process.env.NODE_ENV !== 'production'
  }
  const clean = submitted.replace(/\D/g, '').trim()
  if (!clean || clean.length !== expected.length) return false
  return safeEqual(clean, expected)
}

function signGateToken(expMs: number): string {
  const body = `gate.${expMs}`
  const sig = createHmac('sha256', gateSigningSecret()).update(body).digest('base64url')
  return `${expMs}.${sig}`
}

export function verifyGateToken(token: string | undefined, now = Date.now()): boolean {
  if (!token) return false
  const parts = token.split('.')
  if (parts.length !== 2) return false
  const [expStr, sig] = parts as [string, string]
  const expMs = Number(expStr)
  if (!Number.isFinite(expMs) || now > expMs) return false
  const expectedSig = createHmac('sha256', gateSigningSecret()).update(`gate.${expMs}`).digest('base64url')
  return safeEqual(sig, expectedSig)
}

export async function isAppAccessGateUnlocked(): Promise<boolean> {
  // If no APP_ACCESS_PIN is configured in local dev, stay open for development convenience.
  if (!isAccessPinGateEnabled()) {
    return process.env.NODE_ENV !== 'production'
  }
  const jar = await cookies()
  return verifyGateToken(jar.get(APP_GATE_COOKIE)?.value)
}

export async function setAppAccessGateCookie(): Promise<void> {
  const headerList = await headers()
  const host = (headerList.get('x-forwarded-host') ?? headerList.get('host') ?? '').toLowerCase()
  const isLocal = host.startsWith('localhost') || host.startsWith('127.0.0.1')
  const proto = headerList.get('x-forwarded-proto')?.split(',')[0]?.trim()
  const isHttps = proto === 'https' || (!isLocal && process.env.NODE_ENV === 'production')

  const expMs = Date.now() + GATE_TTL_MS
  const jar = await cookies()
  jar.set(APP_GATE_COOKIE, signGateToken(expMs), {
    httpOnly: true,
    sameSite: 'lax',
    secure: isHttps,
    path: '/',
    maxAge: Math.floor(GATE_TTL_MS / 1000),
  })
}
