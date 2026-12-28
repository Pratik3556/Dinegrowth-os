import { cookies, headers } from 'next/headers'

const DEFAULT_TEAM_DOMAIN = 'dinegrowth.cloudflareaccess.com'
const DEFAULT_AUD = '2f1c768fa45386ef9d8ce408f3d21c41a4d93f4823b43e3acd2cfdfd6ba1899a'
const DEFAULT_ALLOWED_EMAILS = ['prasun.sharm@gmail.com', 'dinegrowth.in@gmail.com']

type JwkKey = JsonWebKey & { kid?: string; alg?: string; use?: string }

let jwksCache: { keys: JwkKey[]; fetchedAt: number; teamDomain: string } | null = null
const JWKS_TTL_MS = 10 * 60 * 1000

export function getCfAccessConfig() {
  const teamDomain = (process.env.CF_ACCESS_TEAM_DOMAIN?.trim() || DEFAULT_TEAM_DOMAIN)
    .replace(/^https?:\/\//, '')
    .replace(/\/+$/, '')
  const aud = process.env.CF_ACCESS_AUD?.trim() || DEFAULT_AUD
  const envEmails = process.env.CF_ACCESS_ALLOWED_EMAILS?.trim()
  const allowedEmails = envEmails
    ? envEmails
        .split(',')
        .map((e) => e.trim().toLowerCase())
        .filter(Boolean)
    : DEFAULT_ALLOWED_EMAILS

  return { teamDomain, aud, allowedEmails }
}

function base64UrlToUint8Array(input: string): Uint8Array {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(input.length / 4) * 4, '=')
  const binary = atob(padded)
  const out = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i)
  }
  return out
}

function decodeJwtPart<T>(segment: string): T | null {
  try {
    const bytes = base64UrlToUint8Array(segment)
    const text = new TextDecoder().decode(bytes)
    return JSON.parse(text) as T
  } catch {
    return null
  }
}

async function fetchJwks(teamDomain: string, forceRefresh = false): Promise<JwkKey[]> {
  if (
    !forceRefresh &&
    jwksCache &&
    jwksCache.teamDomain === teamDomain &&
    Date.now() - jwksCache.fetchedAt < JWKS_TTL_MS
  ) {
    return jwksCache.keys
  }
  const res = await fetch(`https://${teamDomain}/cdn-cgi/access/certs`, {
    headers: { accept: 'application/json' },
    signal: AbortSignal.timeout(5_000),
  })
  if (!res.ok) throw new Error(`Failed to fetch Access certs (${res.status})`)
  const data = (await res.json()) as { keys?: JwkKey[] }
  const keys = Array.isArray(data.keys) ? data.keys : []
  jwksCache = { keys, fetchedAt: Date.now(), teamDomain }
  return keys
}

export type CfAccessIdentity =
  | { ok: true; email: string; devBypass?: boolean }
  | { ok: false; reason: string }

type JwtHeader = { alg?: string; kid?: string }
type JwtPayload = {
  aud?: string | string[]
  iss?: string
  exp?: number
  nbf?: number
  email?: string
  sub?: string
}

/**
 * Cryptographically verifies Cloudflare Zero Trust Access JWT (`Cf-Access-Jwt-Assertion` header
 * or `CF_Authorization` cookie) using Web Crypto RS256 against the team's JWKS certs.
 */
export async function verifyCfAccessIdentity(): Promise<CfAccessIdentity> {
  const headerList = await headers()
  const host = (headerList.get('x-forwarded-host') ?? headerList.get('host') ?? '')
    .split(':')[0]!
    .toLowerCase()
  const isLocal = host === 'localhost' || host === '127.0.0.1'

  const { teamDomain, aud, allowedEmails } = getCfAccessConfig()

  const jar = await cookies()
  const token =
    headerList.get('cf-access-jwt-assertion')?.trim() ||
    jar.get('CF_Authorization')?.value?.trim() ||
    ''

  if (!token) {
    if (isLocal && process.env.NODE_ENV !== 'production') {
      return { ok: true, email: allowedEmails[0] ?? 'prasun.sharm@gmail.com', devBypass: true }
    }
    return { ok: false, reason: 'Missing Cloudflare Access token.' }
  }

  const parts = token.split('.')
  if (parts.length !== 3) return { ok: false, reason: 'Malformed Cloudflare Access token.' }

  const [headerB64, payloadB64, sigB64] = parts as [string, string, string]
  const jwtHeader = decodeJwtPart<JwtHeader>(headerB64)
  const payload = decodeJwtPart<JwtPayload>(payloadB64)
  if (!jwtHeader || !payload || jwtHeader.alg !== 'RS256' || !jwtHeader.kid) {
    return { ok: false, reason: 'Invalid Cloudflare Access token header.' }
  }

  // Check issuer, audience, and timestamps before crypto work
  const nowSec = Math.floor(Date.now() / 1000)
  if (payload.iss !== `https://${teamDomain}`) {
    return { ok: false, reason: 'Token issuer mismatch.' }
  }
  const audList = Array.isArray(payload.aud) ? payload.aud : payload.aud ? [payload.aud] : []
  if (!audList.includes(aud)) {
    return { ok: false, reason: 'Token audience mismatch.' }
  }
  if (!payload.exp || payload.exp <= nowSec) {
    return { ok: false, reason: 'Cloudflare Access session expired.' }
  }
  if (payload.nbf && payload.nbf > nowSec + 60) {
    return { ok: false, reason: 'Token not yet valid.' }
  }

  const email = payload.email?.trim().toLowerCase() ?? ''
  if (!email || !allowedEmails.includes(email)) {
    return { ok: false, reason: 'This email is not authorized for the Agency portal.' }
  }

  try {
    let keys = await fetchJwks(teamDomain)
    let jwk = keys.find((k) => k.kid === jwtHeader.kid)
    if (!jwk) {
      keys = await fetchJwks(teamDomain, true)
      jwk = keys.find((k) => k.kid === jwtHeader.kid)
    }
    if (!jwk) return { ok: false, reason: 'Matching signing key not found.' }

    const cryptoKey = await crypto.subtle.importKey(
      'jwk',
      jwk,
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['verify'],
    )
    const signingInput = new TextEncoder().encode(`${headerB64}.${payloadB64}`)
    const signature = base64UrlToUint8Array(sigB64)
    const valid = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', cryptoKey, signature, signingInput)
    if (!valid) return { ok: false, reason: 'Invalid Cloudflare Access signature.' }
  } catch (error) {
    return { ok: false, reason: `Zero Trust verification error: ${(error as Error).message}` }
  }

  return { ok: true, email }
}

export function getCfAccessLogoutUrl(): string {
  return '/cdn-cgi/access/logout'
}
