import { getContext } from '@/lib/auth/context'
import { can } from '@/lib/permissions'
import { getRealtimeUrl, isRealtimeConfigured, sealOrdersSignal } from '@/lib/realtime'

export const dynamic = 'force-dynamic'

const noStore = { 'Cache-Control': 'private, no-store' }

export async function POST() {
  const context = await getContext()
  if (!context) return Response.json({ error: 'Unauthorized' }, { status: 401, headers: noStore })
  if (!can(context.role, 'orders:read') && !can(context.role, 'kitchen:read')) {
    return Response.json({ error: 'Forbidden' }, { status: 403, headers: noStore })
  }

  if (!isRealtimeConfigured()) {
    return Response.json({ configured: false }, { headers: noStore })
  }

  try {
    const sealedQuery = await sealOrdersSignal(context.restaurant.id)
    const url = getRealtimeUrl()
    if (!sealedQuery || !url) {
      return Response.json({ configured: false }, { headers: noStore })
    }
    return Response.json({ configured: true, url, sealedQuery }, { headers: noStore })
  } catch (err) {
    console.warn('[realtime] failed to seal staff signal:', (err as Error).message)
    return Response.json({ configured: false }, { headers: noStore })
  }
}
