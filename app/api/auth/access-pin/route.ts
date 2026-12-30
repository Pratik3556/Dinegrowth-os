import { headers } from 'next/headers'
import { z } from 'zod'
import { setAppAccessGateCookie, verifyAccessPin } from '@/lib/auth/access-gate'
import { checkRateLimit, rateLimitResponse } from '@/lib/rate-limit'
import { getClientIp } from '@/lib/security'

export const dynamic = 'force-dynamic'

const pinSchema = z.object({
  pin: z.string().trim().min(4).max(12),
})

export async function POST(request: Request) {
  const headerList = await headers()
  const ip = getClientIp(headerList)
  const limit = await checkRateLimit(`app-gate:${ip}`, 10, 600)
  if (!limit.allowed) return rateLimitResponse(limit)

  const parsed = pinSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) {
    return Response.json({ ok: false, error: 'Enter the 6-digit access PIN.' }, { status: 400 })
  }

  if (!verifyAccessPin(parsed.data.pin)) {
    return Response.json({ ok: false, error: 'Incorrect access PIN. Please try again.' }, { status: 403 })
  }

  await setAppAccessGateCookie()
  return Response.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } })
}
