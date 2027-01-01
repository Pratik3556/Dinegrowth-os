import { headers } from 'next/headers'
import { otpRequestSchema, firstIssue } from '@/lib/validation'
import { isAppAccessGateUnlocked } from '@/lib/auth/access-gate'
import { requestOtp } from '@/lib/auth/otp-service'
import { getClientIp } from '@/lib/security'
import { resolveAppUrl } from '@/lib/urls'

export async function POST(request: Request) {
  const unlocked = await isAppAccessGateUnlocked()
  if (!unlocked) {
    return Response.json(
      { error: 'Please enter the DineGrowth access PIN first to continue.' },
      { status: 403 },
    )
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return Response.json({ error: 'Invalid request body.' }, { status: 400 })
  }

  const parsed = otpRequestSchema.safeParse(body)
  if (!parsed.success) {
    return Response.json({ error: firstIssue(parsed.error) }, { status: 400 })
  }

  const headerList = await headers()
  const ip = getClientIp(headerList)
  const appUrl = resolveAppUrl(headerList)
  const result = await requestOtp(parsed.data.email, ip, appUrl, parsed.data.mode)

  if (!result.ok) return Response.json({ error: result.error }, { status: result.status })

  return Response.json(
    {
      ok: true,
      expiresMinutes: result.expiresMinutes,
      ...(result.devCode ? { devCode: result.devCode, devLink: result.devLink } : {}),
    },
    { headers: { 'Cache-Control': 'no-store' } },
  )
}
