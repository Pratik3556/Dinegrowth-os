import { headers } from 'next/headers'
import { publicBookingSchema, firstIssue } from '@/lib/validation'
import { bookTable, getPublicRestaurant } from '@/lib/services/public'
import { isDemoSlug } from '@/lib/demo-outlet'
import { checkRateLimit, rateLimitResponse } from '@/lib/rate-limit'
import { getClientIp } from '@/lib/security'

export async function POST(
  request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params
  const ip = getClientIp(await headers())

  const ipLimit = await checkRateLimit(`booking:ip:${ip}`, 20, 60 * 60)
  if (!ipLimit.allowed) return rateLimitResponse(ipLimit)

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return Response.json({ error: 'Invalid request body.' }, { status: 400 })
  }

  const parsed = publicBookingSchema.safeParse(body)
  if (!parsed.success) {
    return Response.json({ error: firstIssue(parsed.error) }, { status: 400 })
  }

  const phoneLimit = await checkRateLimit(`booking:phone:${parsed.data.phone}`, 5, 60 * 60)
  if (!phoneLimit.allowed) return rateLimitResponse(phoneLimit)

  if (isDemoSlug(slug)) {
    return Response.json(
      {
        ok: true,
        demo: true,
        booking: {
          code: `DG-DEMO${Math.floor(10 + Math.random() * 89)}`,
          date: parsed.data.date,
          time: parsed.data.time,
          partySize: parsed.data.partySize,
          guestName: parsed.data.guestName,
          status: 'confirmed',
        },
      },
      { status: 201 },
    )
  }

  const restaurant = await getPublicRestaurant(slug)
  if (!restaurant) return Response.json({ error: 'Restaurant not found.' }, { status: 404 })

  const result = await bookTable(restaurant, parsed.data)
  if (!result.ok) return Response.json({ error: result.error }, { status: result.status })

  return Response.json({ ok: true, booking: result.booking }, { status: 201 })
}
