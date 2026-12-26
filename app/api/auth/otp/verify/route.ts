import { headers } from 'next/headers'
import { otpVerifySchema, firstIssue } from '@/lib/validation'
import { verifyOtp } from '@/lib/auth/otp-service'
import { createSession } from '@/lib/auth/session'
import { getClientIp } from '@/lib/security'

export async function POST(request: Request) {
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return Response.json({ error: 'Invalid request body.' }, { status: 400 })
  }

  const parsed = otpVerifySchema.safeParse(body)
  if (!parsed.success) {
    return Response.json({ error: firstIssue(parsed.error) }, { status: 400 })
  }

  const rawProfile = (body as { profile?: { name?: unknown; phone?: unknown } })?.profile
  const profile = rawProfile
    ? {
        name: typeof rawProfile.name === 'string' ? rawProfile.name.trim().slice(0, 120) : undefined,
        phone: typeof rawProfile.phone === 'string' ? rawProfile.phone.trim().slice(0, 24) : undefined,
      }
    : undefined

  const ip = getClientIp(await headers())
  const result = await verifyOtp(parsed.data.email, parsed.data.code, ip, profile)
  if (!result.ok) return Response.json({ error: result.error }, { status: result.status })

  await createSession(result.userId)
  return Response.json({ ok: true, next: '/auth/continue' }, { headers: { 'Cache-Control': 'no-store' } })
}
