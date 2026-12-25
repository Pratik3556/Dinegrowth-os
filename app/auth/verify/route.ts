import { redirect } from 'next/navigation'
import { verifyMagicLink } from '@/lib/auth/otp-service'
import { createSession } from '@/lib/auth/session'
import { checkRateLimit } from '@/lib/rate-limit'
import { getClientIp } from '@/lib/security'
import { headers } from 'next/headers'

export async function GET(request: Request) {
  const url = new URL(request.url)
  const token = url.searchParams.get('token') ?? ''
  const email = (url.searchParams.get('email') ?? '').trim().toLowerCase()

  const limit = await checkRateLimit(`otp:link:${getClientIp(await headers())}`, 30, 10 * 60)
  if (!limit.allowed) redirect('/login?error=rate')

  const result = await verifyMagicLink(token, email)
  if (!result.ok) redirect('/login?error=link')

  await createSession(result.userId)
  redirect('/auth/continue')
}
