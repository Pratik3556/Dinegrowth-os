import { eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { restaurants } from '@/lib/db/schema'
import { getContext } from '@/lib/auth/context'
import { can } from '@/lib/permissions'

export const dynamic = 'force-dynamic'

/** Ultra-lightweight version poll keeping Neon compute & Workers requests minimal. */
export async function GET() {
  const context = await getContext()
  if (!context) return Response.json({ error: 'Unauthorized' }, { status: 401 })
  if (!can(context.role, 'orders:read') && !can(context.role, 'kitchen:read')) {
    return Response.json({ error: 'Forbidden' }, { status: 403 })
  }

  const [row] = await db
    .select({ ordersVersion: restaurants.ordersVersion })
    .from(restaurants)
    .where(eq(restaurants.id, context.restaurant.id))
    .limit(1)

  return Response.json(
    { version: row?.ordersVersion ?? 1 },
    { headers: { 'Cache-Control': 'no-store' } },
  )
}
