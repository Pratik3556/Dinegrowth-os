import { and, desc, eq, gt, isNull, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { restaurantMembers, teamInvites, users, verificationTokens } from '@/lib/db/schema'
import { generateNumericCode, hashWithPepper, randomToken, safeEqual, sha256 } from '@/lib/security'
import { sendEmail } from '@/lib/email/brevo'
import { otpEmail } from '@/lib/email/templates'
import { checkRateLimit } from '@/lib/rate-limit'

const OTP_TTL_MINUTES = 10
const MAX_ATTEMPTS = 5

export type RequestOtpResult =
  | { ok: true; devCode?: string; devLink?: string; expiresMinutes: number }
  | { ok: false; error: string; status: number }

export async function requestOtp(
  email: string,
  ip: string,
  appUrl: string,
  mode: 'login' | 'signup' = 'login',
): Promise<RequestOtpResult> {
  const ipLimit = await checkRateLimit(`otp:req:ip:${ip}`, 12, 15 * 60)
  if (!ipLimit.allowed) {
    return { ok: false, error: 'Too many sign-in attempts. Please wait a few minutes.', status: 429 }
  }
  const emailLimit = await checkRateLimit(`otp:req:email:${email}`, 5, 15 * 60)
  if (!emailLimit.allowed) {
    return { ok: false, error: 'Too many sign-in attempts. Please wait a few minutes.', status: 429 }
  }

  // On login, never send OTP emails or store tokens for unregistered addresses.
  // Allow existing users and recipients of an active, unexpired team invite.
  if (mode === 'login') {
    const [existingUser] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, email))
      .limit(1)

    if (!existingUser) {
      const [pendingInvite] = await db
        .select({ id: teamInvites.id })
        .from(teamInvites)
        .where(
          and(
            eq(teamInvites.email, email),
            isNull(teamInvites.acceptedAt),
            gt(teamInvites.expiresAt, new Date()),
          ),
        )
        .limit(1)

      if (!pendingInvite) {
        return { ok: true, expiresMinutes: OTP_TTL_MINUTES }
      }
    }
  }

  // Any earlier unconsumed code for this address stops working the moment a new one is issued.
  await db
    .update(verificationTokens)
    .set({ consumedAt: new Date() })
    .where(and(eq(verificationTokens.email, email), isNull(verificationTokens.consumedAt)))

  const code = generateNumericCode(6)
  const linkToken = randomToken(32)
  const expiresAt = new Date(Date.now() + OTP_TTL_MINUTES * 60 * 1000)

  await db.insert(verificationTokens).values({
    email,
    codeHash: hashWithPepper(`${email}:${code}`),
    linkTokenHash: sha256(linkToken),
    expiresAt,
  })

  const link = `${appUrl}/auth/verify?token=${encodeURIComponent(linkToken)}&email=${encodeURIComponent(email)}`
  const mail = otpEmail({ code, link, expiresMinutes: OTP_TTL_MINUTES })
  const result = await sendEmail({
    to: email,
    subject: mail.subject,
    html: mail.html,
    kind: 'otp',
  })

  if (result.status === 'failed') {
    console.log('[v0] OTP email failed:', result.error)
    return { ok: false, error: 'We could not send your sign-in email. Please try again.', status: 502 }
  }

  if (result.status === 'dry_run') {
    if (process.env.NODE_ENV === 'production') {
      return {
        ok: false,
        error: 'Email delivery is not configured for this deployment yet.',
        status: 503,
      }
    }
    // Local development preview only (when NODE_ENV !== 'production').
    return { ok: true, devCode: code, devLink: link, expiresMinutes: OTP_TTL_MINUTES }
  }

  return { ok: true, expiresMinutes: OTP_TTL_MINUTES }
}

async function upsertUserByEmail(email: string, profile?: { name?: string; phone?: string }) {
  const cleanName = profile?.name?.trim().slice(0, 120) || undefined
  const cleanPhone = profile?.phone?.trim().slice(0, 24) || undefined
  const now = new Date()
  const [user] = await db
    .insert(users)
    .values({
      email,
      emailVerifiedAt: now,
      ...(cleanName ? { name: cleanName } : {}),
      ...(cleanPhone ? { phone: cleanPhone } : {}),
    })
    .onConflictDoUpdate({
      target: users.email,
      set: {
        updatedAt: now,
        emailVerifiedAt: now,
        ...(cleanName ? { name: cleanName } : {}),
        ...(cleanPhone ? { phone: cleanPhone } : {}),
      },
    })
    .returning()
  return user!
}

/** Pending team invitations are matched to the verified email address, then converted to membership. */
async function acceptPendingInvites(userId: string, email: string): Promise<void> {
  const pending = await db
    .select()
    .from(teamInvites)
    .where(
      and(
        eq(teamInvites.email, email),
        isNull(teamInvites.acceptedAt),
        gt(teamInvites.expiresAt, new Date()),
      ),
    )

  for (const invite of pending) {
    await db
      .insert(restaurantMembers)
      .values({ restaurantId: invite.restaurantId, userId, role: invite.role })
      .onConflictDoNothing()
    await db
      .update(teamInvites)
      .set({ acceptedAt: new Date() })
      .where(eq(teamInvites.id, invite.id))
  }
}

export type VerifyOtpResult =
  | { ok: true; userId: string }
  | { ok: false; error: string; status: number }

export async function verifyOtp(
  email: string,
  code: string,
  ip: string,
  profile?: { name?: string; phone?: string },
): Promise<VerifyOtpResult> {
  const ipLimit = await checkRateLimit(`otp:verify:ip:${ip}`, 30, 10 * 60)
  if (!ipLimit.allowed) return { ok: false, error: 'Too many attempts. Please wait a few minutes.', status: 429 }

  const [token] = await db
    .select()
    .from(verificationTokens)
    .where(
      and(
        eq(verificationTokens.email, email),
        isNull(verificationTokens.consumedAt),
        gt(verificationTokens.expiresAt, new Date()),
      ),
    )
    .orderBy(desc(verificationTokens.createdAt))
    .limit(1)

  if (!token) {
    return { ok: false, error: 'That code expired. Please request a new one.', status: 400 }
  }
  if (token.attempts >= MAX_ATTEMPTS) {
    return { ok: false, error: 'Too many wrong attempts. Please request a new code.', status: 429 }
  }

  const candidate = hashWithPepper(`${email}:${code}`)
  if (!safeEqual(candidate, token.codeHash)) {
    await db
      .update(verificationTokens)
      .set({ attempts: sql`${verificationTokens.attempts} + 1` })
      .where(eq(verificationTokens.id, token.id))
    return { ok: false, error: 'That code does not match. Please check and try again.', status: 400 }
  }

  await db
    .update(verificationTokens)
    .set({ consumedAt: new Date() })
    .where(eq(verificationTokens.id, token.id))

  const user = await upsertUserByEmail(email, profile)
  await acceptPendingInvites(user.id, email)
  return { ok: true, userId: user.id }
}

/** One-tap magic link: token is single-use and expires with the OTP window. */
export async function verifyMagicLink(rawToken: string, email: string): Promise<VerifyOtpResult> {
  if (!rawToken || !email) return { ok: false, error: 'This link is incomplete.', status: 400 }

  const [token] = await db
    .select()
    .from(verificationTokens)
    .where(
      and(
        eq(verificationTokens.email, email),
        eq(verificationTokens.linkTokenHash, sha256(rawToken)),
        isNull(verificationTokens.consumedAt),
        gt(verificationTokens.expiresAt, new Date()),
      ),
    )
    .limit(1)

  if (!token) return { ok: false, error: 'This link has expired or was already used.', status: 400 }

  await db
    .update(verificationTokens)
    .set({ consumedAt: new Date() })
    .where(eq(verificationTokens.id, token.id))

  const user = await upsertUserByEmail(email)
  await acceptPendingInvites(user.id, email)
  return { ok: true, userId: user.id }
}
