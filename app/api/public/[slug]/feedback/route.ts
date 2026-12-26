import { headers } from 'next/headers'
import { z } from 'zod'
import { getPublicRestaurant } from '@/lib/services/public'
import { recordFeedback } from '@/lib/services/review'
import { isDemoSlug } from '@/lib/demo-outlet'
import { checkRateLimit, rateLimitResponse } from '@/lib/rate-limit'
import { getClientIp } from '@/lib/security'

const feedbackSchema = z.object({
  rating: z.coerce.number().int().min(1).max(5),
  comment: z.string().trim().max(800).optional(),
  guestName: z.string().trim().max(80).optional(),
  phone: z.string().trim().max(20).optional(),
  bookingCode: z.string().trim().max(24).optional(),
})

export async function POST(
  request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params
  const limit = await checkRateLimit(`feedback:ip:${getClientIp(await headers())}`, 15, 60 * 60)
  if (!limit.allowed) return rateLimitResponse(limit)

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return Response.json({ error: 'Invalid request body.' }, { status: 400 })
  }

  const parsed = feedbackSchema.safeParse(body)
  if (!parsed.success) {
    return Response.json({ error: 'Please pick a rating between 1 and 5.' }, { status: 400 })
  }

  if (isDemoSlug(slug)) {
    return Response.json({
      ok: true,
      demo: true,
      googleUrl: null,
      escalated: parsed.data.rating <= 3,
    })
  }

  const restaurant = await getPublicRestaurant(slug)
  if (!restaurant) return Response.json({ error: 'Restaurant not found.' }, { status: 404 })

  const result = await recordFeedback(restaurant, { ...parsed.data, channel: 'public' })
  if (!result.ok) return Response.json({ error: result.error }, { status: 500 })

  return Response.json({ ok: true, googleUrl: result.googleUrl, escalated: result.escalated })
}
