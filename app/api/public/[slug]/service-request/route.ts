import { and, eq, inArray } from 'drizzle-orm'
import { db } from '@/lib/db'
import { serviceRequests, tableSessions } from '@/lib/db/schema'
import { getPublicRestaurant } from '@/lib/services/public'
import { bumpOrdersVersion } from '@/lib/services/orders'
import { isDemoSlug } from '@/lib/demo-outlet'

export const dynamic = 'force-dynamic'

const VALID_TYPES = new Set(['call_waiter', 'water', 'bill', 'assistance'])

export async function POST(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  if (isDemoSlug(slug)) {
    return Response.json({ ok: true, demo: true })
  }
  const restaurant = await getPublicRestaurant(slug)
  if (!restaurant) return Response.json({ error: 'Not found' }, { status: 404 })

  let body: { tableLabel?: string; type?: string; note?: string }
  try {
    body = (await request.json()) as typeof body
  } catch {
    return Response.json({ error: 'Invalid body.' }, { status: 400 })
  }

  const tableLabel = (body.tableLabel ?? '').trim().slice(0, 24)
  if (!tableLabel) return Response.json({ error: 'Enter your table number.' }, { status: 400 })
  const type = VALID_TYPES.has(body.type ?? '') ? (body.type as 'call_waiter' | 'water' | 'bill' | 'assistance') : 'call_waiter'

  await db.insert(serviceRequests).values({
    restaurantId: restaurant.id,
    tableLabel,
    type,
    note: body.note?.trim().slice(0, 160) || null,
  })

  if (type === 'bill') {
    await db
      .update(tableSessions)
      .set({ status: 'bill_requested' })
      .where(
        and(
          eq(tableSessions.restaurantId, restaurant.id),
          eq(tableSessions.tableLabel, tableLabel),
          inArray(tableSessions.status, ['open', 'bill_requested']),
        ),
      )
  }

  await bumpOrdersVersion(restaurant.id)

  return Response.json({ ok: true })
}
