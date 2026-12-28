import { headers } from 'next/headers'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import {
  clearPinLockout,
  createAgencySession,
  destroyAgencySession,
  ensureAgencyAdminByEmail,
  getAgencyAdmin,
  issueAgencyPinResetOtp,
  setAgencyAdminPin,
  verifyAgencyAdminPin,
  verifyAgencyPinResetOtp,
} from '@/lib/agency/auth'
import { getCfAccessLogoutUrl, verifyCfAccessIdentity } from '@/lib/agency/cf-access'
import { checkRateLimit } from '@/lib/rate-limit'

const pinRegex = /^\d{6}$/

const setupPinSchema = z.object({
  action: z.literal('setup_pin'),
  pin: z.string().regex(pinRegex, 'PIN must be exactly 6 digits'),
})

const unlockPinSchema = z.object({
  action: z.literal('unlock_pin'),
  pin: z.string().regex(pinRegex, 'PIN must be exactly 6 digits'),
})

const forgotRequestSchema = z.object({
  action: z.literal('forgot_request'),
})

const forgotResetSchema = z.object({
  action: z.literal('forgot_reset'),
  code: z.string().regex(pinRegex, 'Enter the 6-digit email code'),
  newPin: z.string().regex(pinRegex, 'New PIN must be exactly 6 digits'),
})

const changePinSchema = z.object({
  action: z.literal('change_pin'),
  currentPin: z.string().regex(pinRegex, 'Current PIN must be 6 digits'),
  newPin: z.string().regex(pinRegex, 'New PIN must be exactly 6 digits'),
})

const lockSchema = z.object({ action: z.literal('lock') })
const logoutSchema = z.object({ action: z.literal('logout') })

const bodySchema = z.discriminatedUnion('action', [
  setupPinSchema,
  unlockPinSchema,
  forgotRequestSchema,
  forgotResetSchema,
  changePinSchema,
  lockSchema,
  logoutSchema,
])

export async function POST(request: Request) {
  const parsed = bodySchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid request.' },
      { status: 400 },
    )
  }

  const data = parsed.data

  if (data.action === 'lock') {
    // Keeps Zero Trust active; locks back to the 6-digit PIN screen immediately.
    await destroyAgencySession(false)
    return NextResponse.json({ ok: true, redirect: '/agency/login' })
  }

  if (data.action === 'logout') {
    await destroyAgencySession(true)
    const headerList = await headers()
    const host = (headerList.get('x-forwarded-host') ?? headerList.get('host') ?? '')
      .split(':')[0]!
      .toLowerCase()
    const isLocal = host === 'localhost' || host === '127.0.0.1'
    return NextResponse.json({
      ok: true,
      redirect: isLocal ? '/agency/login' : getCfAccessLogoutUrl(),
    })
  }

  // Every PIN operation strictly requires a cryptographically valid Cloudflare Zero Trust JWT.
  const identity = await verifyCfAccessIdentity()
  if (!identity.ok) {
    return NextResponse.json({ ok: false, error: identity.reason }, { status: 403 })
  }

  const admin = await ensureAgencyAdminByEmail(identity.email)
  if (!admin.isActive) {
    return NextResponse.json({ ok: false, error: 'This agency account is disabled.' }, { status: 403 })
  }

  if (data.action === 'setup_pin') {
    if (admin.pinHash) {
      return NextResponse.json(
        { ok: false, error: 'PIN is already set for this email. Enter your PIN to unlock.' },
        { status: 409 },
      )
    }
    await setAgencyAdminPin(admin.id, data.pin)
    await createAgencySession(admin.id)
    return NextResponse.json({ ok: true, redirect: '/agency' })
  }

  if (data.action === 'unlock_pin') {
    if (!admin.pinHash) {
      return NextResponse.json({ ok: false, error: 'Set your 6-digit PIN first.' }, { status: 400 })
    }
    const rate = await checkRateLimit(`agency-pin:${admin.email}`, 5, 900)
    if (!rate.allowed) {
      const mins = Math.max(1, Math.ceil(rate.retryAfterSeconds / 60))
      return NextResponse.json(
        { ok: false, error: `Locked after 5 failed tries. Try again in ${mins} min or click Forgot PIN.` },
        { status: 429 },
      )
    }
    const valid = await verifyAgencyAdminPin(admin, data.pin)
    if (!valid) {
      return NextResponse.json({ ok: false, error: 'Incorrect PIN. Please try again.' }, { status: 401 })
    }
    await clearPinLockout(admin.email)
    await createAgencySession(admin.id)
    return NextResponse.json({ ok: true, redirect: '/agency' })
  }

  if (data.action === 'forgot_request') {
    const rate = await checkRateLimit(`agency-reset:${admin.email}`, 3, 600)
    if (!rate.allowed) {
      return NextResponse.json(
        { ok: false, error: 'Reset code already sent recently. Check your inbox or wait a moment.' },
        { status: 429 },
      )
    }
    const mail = await issueAgencyPinResetOtp(admin)
    if (!mail.ok) {
      return NextResponse.json({ ok: false, error: mail.error }, { status: 500 })
    }
    return NextResponse.json({
      ok: true,
      email: admin.email,
      ...(mail.devCode ? { devCode: mail.devCode } : {}),
    })
  }

  if (data.action === 'forgot_reset') {
    const check = await verifyAgencyPinResetOtp(admin.id, data.code)
    if (!check.ok) {
      return NextResponse.json({ ok: false, error: check.error }, { status: 400 })
    }
    await setAgencyAdminPin(admin.id, data.newPin)
    await clearPinLockout(admin.email)
    await createAgencySession(admin.id)
    return NextResponse.json({ ok: true, redirect: '/agency' })
  }

  // change_pin — requires already-unlocked session!
  const unlocked = await getAgencyAdmin()
  if (!unlocked || unlocked.id !== admin.id) {
    return NextResponse.json({ ok: false, error: 'Unlock your session first.' }, { status: 401 })
  }
  const okCurrent = await verifyAgencyAdminPin(unlocked, data.currentPin)
  if (!okCurrent) {
    return NextResponse.json({ ok: false, error: 'Current PIN is incorrect.' }, { status: 400 })
  }
  await setAgencyAdminPin(unlocked.id, data.newPin)
  return NextResponse.json({ ok: true })
}
