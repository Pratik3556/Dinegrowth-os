import { getPublicRestaurant } from '@/lib/services/public'
import { isDemoSlug } from '@/lib/demo-outlet'
import { getRealtimeUrl, isRealtimeConfigured, sealOrdersSignal } from '@/lib/realtime'

export const dynamic = 'force-dynamic'

const noStore = { 'Cache-Control': 'private, no-store' }

/** Public signal carries zero PII — only `{ id, orders_version }` integer for live order tracking. */
export async function POST(
  _request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params
  if (isDemoSlug(slug) || !isRealtimeConfigured()) {
    return Response.json({ configured: false }, { headers: noStore })
  }

  const restaurant = await getPublicRestaurant(slug)
  if (!restaurant) {
    return Response.json({ configured: false }, { status: 404, headers: noStore })
  }

  try {
    const sealedQuery = await sealOrdersSignal(restaurant.id)
    const url = getRealtimeUrl()
    if (!sealedQuery || !url) {
      return Response.json({ configured: false }, { headers: noStore })
    }
    return Response.json({ configured: true, url, sealedQuery }, { headers: noStore })
  } catch (err) {
    console.warn('[realtime] failed to seal public signal:', (err as Error).message)
    return Response.json({ configured: false }, { headers: noStore })
  }
}
