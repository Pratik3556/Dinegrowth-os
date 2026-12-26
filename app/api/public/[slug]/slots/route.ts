import { headers } from 'next/headers'
import {
  DEFAULT_SLOT_RULES,
  getBookingSettingsRow,
  getPublicRestaurant,
  listSlotAvailability,
  toSlotRules,
} from '@/lib/services/public'
import { isValidDateString } from '@/lib/format'
import { buildDemoSlots, isDemoSlug } from '@/lib/demo-outlet'
import { checkRateLimit, rateLimitResponse } from '@/lib/rate-limit'
import { getClientIp } from '@/lib/security'

export async function GET(
  request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params
  const url = new URL(request.url)
  const date = url.searchParams.get('date') ?? ''
  const partySize = Math.min(60, Math.max(1, Number(url.searchParams.get('partySize') ?? '2') || 2))

  const limit = await checkRateLimit(`slots:${getClientIp(await headers())}`, 240, 5 * 60)
  if (!limit.allowed) return rateLimitResponse(limit)

  if (!isValidDateString(date)) {
    return Response.json({ error: 'Please pick a valid date.' }, { status: 400 })
  }

  if (isDemoSlug(slug)) {
    return Response.json(
      {
        date,
        partySize,
        accepting: true,
        demo: true,
        slots: buildDemoSlots(date),
        rules: { minPartySize: 1, maxPartySize: 12, advanceDays: 14, blackoutDates: [] },
      },
      { headers: { 'Cache-Control': 'no-store' } },
    )
  }

  const restaurant = await getPublicRestaurant(slug)
  if (!restaurant) return Response.json({ error: 'Restaurant not found.' }, { status: 404 })

  const settings = await getBookingSettingsRow(restaurant.id)
  const rules = settings ? toSlotRules(settings) : DEFAULT_SLOT_RULES
  const slots = await listSlotAvailability(restaurant.id, rules, date, partySize)

  return Response.json(
    {
      date,
      partySize,
      accepting: restaurant.isAcceptingBookings,
      slots,
      rules: {
        minPartySize: rules.minPartySize,
        maxPartySize: rules.maxPartySize,
        advanceDays: rules.advanceDays,
        blackoutDates: rules.blackoutDates,
      },
    },
    { headers: { 'Cache-Control': 'no-store' } },
  )
}
