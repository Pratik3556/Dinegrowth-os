import { cookies, headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { and, desc, eq, gt, isNull, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import {
  agencyAdmins,
  agencyOtpChallenges,
  agencySessions,
  agencySettings,
  type AgencyAdmin,
  type AgencySettings,
} from '@/lib/db/schema'
import { generateNumericCode, hashWithPepper, randomToken, safeEqual, sha256 } from '@/lib/security'
import { sendEmail } from '@/lib/email/brevo'
import { escapeHtml } from '@/lib/security'

export const AGENCY_SESSION_COOKIE = 'dg_agency_session'
export const AGENCY_SUB_COOKIE = 'dg_agency_sub'
const AGENCY_SESSION_DAYS = 14
const OTP_TTL_MINUTES = 10

function isHttpsRequest(headerList: Headers): boolean {
  const proto = headerList.get('x-forwarded-proto')
  if (proto) return proto.split(',')[0]!.trim() === 'https'
  const cfVisitor = headerList.get('cf-visitor')
  if (cfVisitor) return cfVisitor.includes('"https"')
  const host = headerList.get('host') ?? ''
  if (host.startsWith('localhost') || host.startsWith('127.0.0.1')) return false
  return process.env.NODE_ENV === 'production'
}

export async function hashPassword(password: string): Promise<string> {
  const saltBytes = crypto.getRandomValues(new Uint8Array(16))
  const enc = new TextEncoder()
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: saltBytes, iterations: 100_000, hash: 'SHA-256' },
    key,
    256,
  )
  const saltHex = Array.from(saltBytes).map((b) => b.toString(16).padStart(2, '0')).join('')
  const hashHex = Array.from(new Uint8Array(bits)).map((b) => b.toString(16).padStart(2, '0')).join('')
  return `pbkdf2:${saltHex}:${hashHex}`
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split(':')
  if (parts.length !== 3 || parts[0] !== 'pbkdf2') return false
  const [, saltHex, expectedHex] = parts as [string, string, string]
  const saltMatches = saltHex.match(/.{2}/g)
  if (!saltMatches) return false
  const saltBytes = new Uint8Array(saltMatches.map((h) => parseInt(h, 16)))
  const enc = new TextEncoder()
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: saltBytes, iterations: 100_000, hash: 'SHA-256' },
    key,
    256,
  )
  const candidateHex = Array.from(new Uint8Array(bits)).map((b) => b.toString(16).padStart(2, '0')).join('')
  return safeEqual(candidateHex, expectedHex)
}

export async function hasAnyAgencyAdmin(): Promise<boolean> {
  const [row] = await db.select({ cnt: sql<number>`count(*)::int` }).from(agencyAdmins)
  return (row?.cnt ?? 0) > 0
}

export async function getAgencySettings(): Promise<AgencySettings> {
  const [row] = await db
    .select()
    .from(agencySettings)
    .where(eq(agencySettings.id, 'default'))
    .limit(1)
  if (row) return row
  const [inserted] = await db
    .insert(agencySettings)
    .values({ id: 'default' })
    .onConflictDoNothing()
    .returning()
  return (
    inserted ?? {
      id: 'default',
      agencyName: 'DineGrowth Agency',
      supportEmail: 'hello@dinegrowth.in',
      primaryColor: '#800e16',
      logoUrl: null,
      appDomain: 'app.dinegrowth.in',
      agencyDomain: 'agency.dinegrowth.in',
      defaultPlan: 'digital_setup',
      defaultTrialDays: 14,
      updatedAt: new Date(),
    }
  )
}

export async function createAgencySession(adminId: string): Promise<void> {
  const token = randomToken(32)
  const headerList = await headers()
  const expiresAt = new Date(Date.now() + AGENCY_SESSION_DAYS * 86_400_000)

  await db.insert(agencySessions).values({
    adminId,
    tokenHash: sha256(token),
    expiresAt,
    userAgent: headerList.get('user-agent')?.slice(0, 250) ?? null,
  })

  await db
    .update(agencyAdmins)
    .set({ lastLoginAt: new Date() })
    .where(eq(agencyAdmins.id, adminId))

  const jar = await cookies()
  jar.set(AGENCY_SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isHttpsRequest(headerList),
    path: '/',
    maxAge: AGENCY_SESSION_DAYS * 86_400,
  })
}

export async function getAgencyAdmin(): Promise<AgencyAdmin | null> {
  const jar = await cookies()
  const token = jar.get(AGENCY_SESSION_COOKIE)?.value
  if (!token) return null
  try {
    const [row] = await db
      .select({ admin: agencyAdmins })
      .from(agencySessions)
      .innerJoin(agencyAdmins, eq(agencyAdmins.id, agencySessions.adminId))
      .where(
        and(
          eq(agencySessions.tokenHash, sha256(token)),
          gt(agencySessions.expiresAt, new Date()),
          eq(agencyAdmins.isActive, true),
        ),
      )
      .limit(1)
    return row?.admin ?? null
  } catch {
    return null
  }
}

export async function requireAgencyAdmin(): Promise<AgencyAdmin> {
  const admin = await getAgencyAdmin()
  if (!admin) redirect('/agency/login')
  return admin
}

export async function destroyAgencySession(): Promise<void> {
  const jar = await cookies()
  const token = jar.get(AGENCY_SESSION_COOKIE)?.value
  if (token) {
    await db.delete(agencySessions).where(eq(agencySessions.tokenHash, sha256(token)))
  }
  jar.delete(AGENCY_SESSION_COOKIE)
  jar.delete(AGENCY_SUB_COOKIE)
}

export async function setAgencyActiveSubAccount(restaurantId: string): Promise<void> {
  const headerList = await headers()
  const jar = await cookies()
  jar.set(AGENCY_SUB_COOKIE, restaurantId, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isHttpsRequest(headerList),
    path: '/',
    maxAge: AGENCY_SESSION_DAYS * 86_400,
  })
}

export async function clearAgencyActiveSubAccount(): Promise<void> {
  const jar = await cookies()
  jar.delete(AGENCY_SUB_COOKIE)
}

export async function readAgencyActiveSubAccountCookie(): Promise<string | null> {
  const jar = await cookies()
  return jar.get(AGENCY_SUB_COOKIE)?.value ?? null
}

export async function issueAgencyOtp(admin: AgencyAdmin): Promise<{ ok: true; devCode?: string } | { ok: false; error: string }> {
  await db
    .update(agencyOtpChallenges)
    .set({ consumedAt: new Date() })
    .where(and(eq(agencyOtpChallenges.adminId, admin.id), isNull(agencyOtpChallenges.consumedAt)))

  const code = generateNumericCode(6)
  const expiresAt = new Date(Date.now() + OTP_TTL_MINUTES * 60_000)

  await db.insert(agencyOtpChallenges).values({
    adminId: admin.id,
    codeHash: hashWithPepper(`agency:${admin.id}:${code}`),
    expiresAt,
  })

  const settings = await getAgencySettings()
  const mail = await sendEmail({
    to: admin.email,
    subject: `${code} — ${settings.agencyName} verification code`,
    html: `<div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;padding:24px;background:#f8f6f2;border-radius:16px;color:#241514">
      <p style="font-size:11px;text-transform:uppercase;letter-spacing:0.1em;color:#6f605b;margin:0 0 8px">${escapeHtml(settings.agencyName)} · Security Check</p>
      <h2 style="margin:0 0 12px">Your verification code</h2>
      <p style="font-size:32px;font-weight:700;letter-spacing:0.25em;font-family:monospace;margin:16px 0;color:${escapeHtml(settings.primaryColor)}">${code}</p>
      <p style="font-size:13px;color:#6f605b">Expires in ${OTP_TTL_MINUTES} minutes. If you did not try to sign in to the Agency portal, change your password immediately.</p>
    </div>`,
    kind: 'agency_otp',
  })

  if (mail.status === 'failed') {
    return { ok: false, error: 'Could not send verification code email. Please try again.' }
  }
  if (mail.status === 'dry_run') {
    if (process.env.NODE_ENV !== 'production') {
      return { ok: true, devCode: code }
    }
    return { ok: false, error: 'Email delivery is not configured yet (BREVO_API_KEY missing).' }
  }
  return { ok: true }
}

export async function verifyAgencyOtp(adminId: string, code: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const [challenge] = await db
    .select()
    .from(agencyOtpChallenges)
    .where(
      and(
        eq(agencyOtpChallenges.adminId, adminId),
        isNull(agencyOtpChallenges.consumedAt),
        gt(agencyOtpChallenges.expiresAt, new Date()),
      ),
    )
    .orderBy(desc(agencyOtpChallenges.createdAt))
    .limit(1)

  if (!challenge) return { ok: false, error: 'Code expired. Sign in again to get a new code.' }
  if (challenge.attempts >= 5) return { ok: false, error: 'Too many wrong attempts. Sign in again.' }

  const candidate = hashWithPepper(`agency:${adminId}:${code}`)
  if (!safeEqual(candidate, challenge.codeHash)) {
    await db
      .update(agencyOtpChallenges)
      .set({ attempts: sql`${agencyOtpChallenges.attempts} + 1` })
      .where(eq(agencyOtpChallenges.id, challenge.id))
    return { ok: false, error: 'Invalid 6-digit code.' }
  }

  await db
    .update(agencyOtpChallenges)
    .set({ consumedAt: new Date() })
    .where(eq(agencyOtpChallenges.id, challenge.id))

  return { ok: true }
}
