import { cookies, headers } from 'next/headers'
import { NextResponse } from 'next/server'
import { eq } from 'drizzle-orm'
import { z } from 'zod'
import {
  createAgencySession,
  destroyAgencySession,
  hasAnyAgencyAdmin,
  hashPassword,
  issueAgencyOtp,
  verifyAgencyOtp,
  verifyPassword,
} from '@/lib/agency/auth'
import { db } from '@/lib/db'
import { agencyAdmins } from '@/lib/db/schema'
import { checkRateLimit } from '@/lib/rate-limit'
import { getClientIp, hashWithPepper, safeEqual } from '@/lib/security'

const PENDING_COOKIE = 'dg_agency_pending'
const PENDING_TTL_SECONDS = 10 * 60

function isHttpsRequest(headerList: Headers): boolean {
  const proto = headerList.get('x-forwarded-proto')
  if (proto) return proto.split(',')[0]!.trim() === 'https'
  const cfVisitor = headerList.get('cf-visitor')
  if (cfVisitor) return cfVisitor.includes('"https"')
  const host = headerList.get('host') ?? ''
  if (host.startsWith('localhost') || host.startsWith('127.0.0.1')) return false
  return process.env.NODE_ENV === 'production'
}

function signPendingToken(adminId: string): string {
  const exp = Math.floor(Date.now() / 1000) + PENDING_TTL_SECONDS
  const payload = `${adminId}.${exp}`
  const sig = hashWithPepper(`agency-pending:${payload}`)
  return `${payload}.${sig}`
}

function verifyPendingToken(token: string | undefined): string | null {
  if (!token) return null
  const parts = token.split('.')
  if (parts.length !== 3) return null
  const [adminId, expStr, sig] = parts as [string, string, string]
  const exp = Number(expStr)
  if (!adminId || !Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) return null
  const expected = hashWithPepper(`agency-pending:${adminId}.${expStr}`)
  return safeEqual(sig, expected) ? adminId : null
}

const setupSchema = z.object({
  action: z.literal('setup'),
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email(),
  password: z.string().min(10, 'Password must be at least 10 characters').max(128),
  setupKey: z.string().optional(),
})

const passwordSchema = z.object({
  action: z.literal('password'),
  email: z.string().trim().email(),
  password: z.string().min(1),
})

const verifyOtpSchema = z.object({
  action: z.literal('verify_otp'),
  code: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit code'),
})

const logoutSchema = z.object({
  action: z.literal('logout'),
})

const bodySchema = z.discriminatedUnion('action', [
  setupSchema,
  passwordSchema,
  verifyOtpSchema,
  logoutSchema,
])

export async function POST(request: Request) {
  const headerList = await headers()
  const ip = getClientIp(headerList)

  const parsed = bodySchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid request.' },
      { status: 400 },
    )
  }

  const data = parsed.data

  if (data.action === 'logout') {
    await destroyAgencySession()
    const jar = await cookies()
    jar.delete(PENDING_COOKIE)
    return NextResponse.json({ ok: true })
  }

  const rate = await checkRateLimit(`agency-auth:${ip}`, 15, 300)
  if (!rate.allowed) {
    return NextResponse.json(
      { ok: false, error: 'Too many attempts. Please wait a few minutes.' },
      { status: 429 },
    )
  }

  if (data.action === 'setup') {
    if (await hasAnyAgencyAdmin()) {
      return NextResponse.json(
        { ok: false, error: 'Agency super admin is already configured. Please sign in.' },
        { status: 403 },
      )
    }
    const requiredKey = process.env.AGENCY_SETUP_KEY?.trim()
    if (requiredKey && !safeEqual(data.setupKey?.trim() ?? '', requiredKey)) {
      return NextResponse.json({ ok: false, error: 'Invalid agency setup key.' }, { status: 403 })
    }

    const email = data.email.toLowerCase()
    const passwordHash = await hashPassword(data.password)
    const [admin] = await db
      .insert(agencyAdmins)
      .values({
        email,
        name: data.name,
        role: 'super_admin',
        passwordHash,
        isActive: true,
      })
      .returning()

    await createAgencySession(admin!.id)
    return NextResponse.json({ ok: true, redirect: '/agency' })
  }

  if (data.action === 'password') {
    const email = data.email.toLowerCase()
    const [admin] = await db
      .select()
      .from(agencyAdmins)
      .where(eq(agencyAdmins.email, email))
      .limit(1)

    if (!admin || !admin.isActive) {
      return NextResponse.json({ ok: false, error: 'Invalid email or password.' }, { status: 401 })
    }

    const valid = await verifyPassword(data.password, admin.passwordHash)
    if (!valid) {
      return NextResponse.json({ ok: false, error: 'Invalid email or password.' }, { status: 401 })
    }

    const otp = await issueAgencyOtp(admin)
    if (!otp.ok) {
      return NextResponse.json({ ok: false, error: otp.error }, { status: 500 })
    }

    const jar = await cookies()
    jar.set(PENDING_COOKIE, signPendingToken(admin.id), {
      httpOnly: true,
      sameSite: 'lax',
      secure: isHttpsRequest(headerList),
      path: '/',
      maxAge: PENDING_TTL_SECONDS,
    })

    return NextResponse.json({
      ok: true,
      step: 'otp',
      emailHint: email,
      ...(otp.devCode ? { devCode: otp.devCode } : {}),
    })
  }

  // verify_otp
  const jar = await cookies()
  const adminId = verifyPendingToken(jar.get(PENDING_COOKIE)?.value)
  if (!adminId) {
    return NextResponse.json(
      { ok: false, error: 'Your sign-in session expired. Please enter your password again.' },
      { status: 401 },
    )
  }

  const check = await verifyAgencyOtp(adminId, data.code)
  if (!check.ok) {
    return NextResponse.json({ ok: false, error: check.error }, { status: 400 })
  }

  jar.delete(PENDING_COOKIE)
  await createAgencySession(adminId)
  return NextResponse.json({ ok: true, redirect: '/agency' })
}
