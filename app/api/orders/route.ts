import { getContext } from '@/lib/auth/context'
import { can } from '@/lib/permissions'
import { createOrder, listLivePortalData } from '@/lib/services/orders'

export const dynamic = 'force-dynamic'

export async function GET() {
  const context = await getContext()
  if (!context) return Response.json({ error: 'Unauthorized' }, { status: 401 })
  if (!can(context.role, 'orders:read') && !can(context.role, 'kitchen:read')) {
    return Response.json({ error: 'Forbidden' }, { status: 403 })
  }
  const data = await listLivePortalData(context.restaurant.id)
  return Response.json(data, { headers: { 'Cache-Control': 'no-store' } })
}

export async function POST(request: Request) {
  const context = await getContext()
  if (!context) return Response.json({ error: 'Unauthorized' }, { status: 401 })
  if (!can(context.role, 'orders:write')) {
    return Response.json({ error: 'Forbidden' }, { status: 403 })
  }

  let body: {
    tableLabel?: string
    guestName?: string
    notes?: string
    idempotencyKey?: string
    items?: Array<{
      menuItemId: string
      quantity: number
      isJain?: boolean
      notes?: string
      selectedModifiers?: Array<{ group: string; option: string; priceInr: number }>
    }>
  }
  try {
    body = (await request.json()) as typeof body
  } catch {
    return Response.json({ error: 'Invalid request body.' }, { status: 400 })
  }

  const headerKey = request.headers.get('idempotency-key')
  const result = await createOrder({
    restaurant: context.restaurant,
    tableLabel: body.tableLabel ?? '',
    guestName: body.guestName,
    notes: body.notes,
    source: 'waiter',
    idempotencyKey: headerKey || body.idempotencyKey || null,
    actorUserId: context.user.id,
    actorRole: context.role,
    actorName: context.user.name?.trim() || context.user.email,
    items: Array.isArray(body.items) ? body.items : [],
  })

  if (!result.ok) return Response.json({ error: result.error }, { status: result.status })
  return Response.json(
    { ok: true, duplicate: Boolean(result.duplicate), order: result.order },
    { status: result.duplicate ? 200 : 201 },
  )
}
