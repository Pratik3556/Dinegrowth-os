import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'

const HTML_ENTITIES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
}

/** Escapes untrusted text before it is interpolated into an HTML email template. */
export function escapeHtml(value: unknown): string {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => HTML_ENTITIES[ch])
}

export function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex')
}

export function hashWithPepper(value: string): string {
  const pepper = process.env.SESSION_SECRET
  return pepper ? createHmac('sha256', pepper).update(value).digest('hex') : sha256(value)
}

export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString('base64url')
}

export function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a)
  const bufB = Buffer.from(b)
  if (bufA.length !== bufB.length) return false
  return timingSafeEqual(bufA, bufB)
}

export function generateNumericCode(digits = 6): string {
  let out = ''
  while (out.length < digits) {
    for (const byte of randomBytes(digits)) {
      if (byte < 200) out += String(byte % 10)
      if (out.length === digits) break
    }
  }
  return out
}

export function getClientIp(headerList: Headers): string {
  const cfIp = headerList.get('cf-connecting-ip')
  if (cfIp) return cfIp.trim()
  const forwarded = headerList.get('x-forwarded-for')
  if (forwarded) return forwarded.split(',')[0]!.trim()
  return headerList.get('x-real-ip') ?? 'unknown'
}

/** Strips HTML from an email body for safe log previews. */
export function htmlToPreview(html: string, max = 240): string {
  const text = html
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return text.length > max ? `${text.slice(0, max - 1)}…` : text
}
