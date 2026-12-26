import { headers } from 'next/headers'
import { enquirySchema, firstIssue } from '@/lib/validation'
import { getPublicRestaurant, submitEnquiry } from '@/lib/services/public'
import { isDemoSlug } from '@/lib/demo-outlet'
import { checkRateLimit, rateLimitResponse } from '@/lib/rate-limit'
import { getClientIp } from '@/lib/security'

export async function POST(
  request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params
  const ip = getClientIp(await headers())
  const limit = await checkRateLimit(`enquiry:ip:${ip}`, 6, 60 * 60)
  if (!limit.allowed) return rateLimitResponse(limit)

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return Response.json({ error: 'Invalid request body.' }, { status: 400 })
  }

  const parsed = enquirySchema.safeParse(body)
  if (!parsed.success) {
    return Response.json({ error: firstIssue(parsed.error) }, { status: 400 })
  }

  if (isDemoSlug(slug)) {
    return Response.json({ ok: true, demo: true, id: `demo-enq-${Date.now()}` }, { status: 201 })
  }

  const restaurant = await getPublicRestaurant(slug)
  if (!restaurant) return Response.json({ error: 'Restaurant not found.' }, { status: 404 })

  const phoneKey = parsed.data.phone
  const phoneLimit = await checkRateLimit(`enquiry:phone:${phoneKey}`, 4, 60 * 60)
  if (!phoneLimit.allowed) return rateLimitResponse(phoneLimit)

  const linkCode = typeof (body as { linkCode?: unknown }).linkCode === 'string'
    ? ((body as { linkCode?: string }).linkCode ?? '').slice(0, 16)
    : undefined

  const result = await submitEnquiry(restaurant, parsed.data, linkCode)
  if (!result.ok) return Response.json({ error: result.error }, { status: 500 })

  return Response.json({ ok: true, id: result.id }, { status: 201 })
}
