import { createHmac } from 'node:crypto'
import { safeEqual } from '@/lib/security'

const PIN_BUCKET_MS = 4 * 60 * 60 * 1000 // Rotates automatically every 4 hours (no DB storage!)

function pinSecret(): string {
  return process.env.SESSION_SECRET || process.env.CRON_SECRET || 'dinegrowth-table-pin-secret'
}

function pinForBucket(restaurantId: string, bucket: number): string {
  const digest = createHmac('sha256', pinSecret())
    .update(`table-pin:${restaurantId}:${bucket}`)
    .digest()
  // Read unsigned 32-bit int and map cleanly into 1000–9999
  const num = digest.readUInt32BE(0) % 9000 + 1000
  return String(num)
}

/**
 * Returns the live stateless 4-digit table verification PIN for a restaurant.
 * Never stored in Postgres — identical across Waiter, Host, and Manager/Owner portals.
 */
export function getCurrentTablePin(restaurantId: string, now = Date.now()): {
  pin: string
  expiresAtMs: number
  minutesRemaining: number
} {
  const bucket = Math.floor(now / PIN_BUCKET_MS)
  const expiresAtMs = (bucket + 1) * PIN_BUCKET_MS
  return {
    pin: pinForBucket(restaurantId, bucket),
    expiresAtMs,
    minutesRemaining: Math.max(1, Math.ceil((expiresAtMs - now) / 60_000)),
  }
}

/** Accepts current 4-hour bucket and previous bucket as grace window. */
export function verifyTablePin(restaurantId: string, submitted: string, now = Date.now()): boolean {
  const clean = submitted.replace(/\D/g, '')
  if (clean.length !== 4) return false
  const bucket = Math.floor(now / PIN_BUCKET_MS)
  const current = pinForBucket(restaurantId, bucket)
  const previous = pinForBucket(restaurantId, bucket - 1)
  return safeEqual(clean, current) || safeEqual(clean, previous)
}

export function tablePinCookieName(restaurantId: string): string {
  return `dg_tpin_${restaurantId.replace(/[^a-zA-Z0-9]/g, '').slice(0, 12)}`
}

export function signTablePinProof(restaurantId: string, tableCode: string, now = Date.now()): string {
  const exp = now + PIN_BUCKET_MS
  const body = `${restaurantId}.${tableCode}.${exp}`
  const sig = createHmac('sha256', pinSecret()).update(`pin-proof:${body}`).digest('base64url')
  return `${Buffer.from(body, 'utf8').toString('base64url')}.${sig}`
}

export function verifyTablePinProof(
  cookieValue: string | undefined,
  restaurantId: string,
  now = Date.now(),
): { valid: boolean; tableCode?: string } {
  if (!cookieValue) return { valid: false }
  const parts = cookieValue.split('.')
  if (parts.length !== 2) return { valid: false }
  const [encoded, sig] = parts as [string, string]
  let body: string
  try {
    body = Buffer.from(encoded, 'base64url').toString('utf8')
  } catch {
    return { valid: false }
  }
  const expected = createHmac('sha256', pinSecret()).update(`pin-proof:${body}`).digest('base64url')
  if (!safeEqual(sig, expected)) return { valid: false }
  const [restId, tableCode, expStr] = body.split('.')
  if (restId !== restaurantId || !expStr || now > Number(expStr)) return { valid: false }
  return { valid: true, tableCode }
}

const ORDER_HISTORY_TTL_MS = 180 * 24 * 60 * 60 * 1000 // 180 days on the guest's own device
const ORDER_HISTORY_MAX_ITEMS = 30

export function tableOrderHistoryCookieName(restaurantId: string): string {
  return `dg_tord_${restaurantId.replace(/[^a-zA-Z0-9]/g, '').slice(0, 12)}`
}

export function signTableOrderHistory(
  restaurantId: string,
  orderNumbers: string[],
  now = Date.now(),
): string {
  const clean = Array.from(
    new Set(
      orderNumbers
        .map((n) => n.trim().toUpperCase())
        .filter((n) => /^[A-Z0-9-]{4,24}$/.test(n)),
    ),
  ).slice(0, ORDER_HISTORY_MAX_ITEMS)
  const exp = now + ORDER_HISTORY_TTL_MS
  const body = JSON.stringify({ r: restaurantId, e: exp, o: clean })
  const sig = createHmac('sha256', pinSecret()).update(`ord-hist:${body}`).digest('base64url')
  return `${Buffer.from(body, 'utf8').toString('base64url')}.${sig}`
}

export function verifyTableOrderHistory(
  cookieValue: string | undefined,
  restaurantId: string,
  now = Date.now(),
): string[] {
  if (!cookieValue) return []
  const parts = cookieValue.split('.')
  if (parts.length !== 2) return []
  const [encoded, sig] = parts as [string, string]
  let body: string
  try {
    body = Buffer.from(encoded, 'base64url').toString('utf8')
  } catch {
    return []
  }
  const expected = createHmac('sha256', pinSecret()).update(`ord-hist:${body}`).digest('base64url')
  if (!safeEqual(sig, expected)) return []
  try {
    const parsed = JSON.parse(body) as { r?: unknown; e?: unknown; o?: unknown }
    if (parsed.r !== restaurantId || typeof parsed.e !== 'number' || now > parsed.e) return []
    if (!Array.isArray(parsed.o)) return []
    return parsed.o
      .filter((x): x is string => typeof x === 'string' && /^[A-Z0-9-]{4,24}$/.test(x))
      .slice(0, ORDER_HISTORY_MAX_ITEMS)
  } catch {
    return []
  }
}
