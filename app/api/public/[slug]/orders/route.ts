import { and, eq } from 'drizzle-orm'
import { cookies } from 'next/headers'
import { db } from '@/lib/db'
import { orderItems, orders } from '@/lib/db/schema'
import { getPublicRestaurant } from '@/lib/services/public'
import { createOrder } from '@/lib/services/orders'
import { DEMO_RESTAURANT_ID, buildDemoOrderFromInput, isDemoSlug } from '@/lib/demo-outlet'
import { tablePinCookieName, verifyTablePinProof } from '@/lib/table-pin'

export const dynamic = 'force-dynamic'

export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  if (isDemoSlug(slug)) {
    const orderNumber = new URL(request.url).searchParams.get('order')?.trim().toUpperCase() || 'ORD-DEMO'
    return Response.json(
      {
        ok: true,
        demo: true,
        order: {
          orderNumber,
          tableLabel: 'T1',
          status: 'sent_to_kitchen',
          totalInr: 798,
          createdAt: new Date().toISOString(),
          items: [{ name: 'Demo order (sandbox preview)', quantity: 1, isJain: true }],
        },
      },
      { headers: { 'Cache-Control': 'no-store' } },
    )
  }
  const restaurant = await getPublicRestaurant(slug)
  if (!restaurant) return Response.json({ error: 'Not found' }, { status: 404 })

  const orderNumber = new URL(request.url).searchParams.get('order')?.trim().toUpperCase()
  if (!orderNumber) return Response.json({ error: 'Order number required.' }, { status: 400 })

  const [order] = await db
    .select()
    .from(orders)
    .where(and(eq(orders.restaurantId, restaurant.id), eq(orders.orderNumber, orderNumber)))
    .limit(1)
  if (!order) return Response.json({ error: 'Order not found.' }, { status: 404 })

  const items = await db.select().from(orderItems).where(eq(orderItems.orderId, order.id))
  return Response.json(
    {
      ok: true,
      order: {
        orderNumber: order.orderNumber,
        tableLabel: order.tableLabel,
        status: order.status,
        totalInr: order.totalInr,
        createdAt: order.createdAt.toISOString(),
        items: items.map((i) => ({ name: i.nameSnapshot, quantity: i.quantity, isJain: i.isJain })),
      },
    },
    { headers: { 'Cache-Control': 'no-store' } },
  )
}

export async function POST(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  if (isDemoSlug(slug)) {
    let body: {
      tableLabel?: string
      guestName?: string
      guestPhone?: string
      notes?: string
      items?: Array<{ menuItemId: string; quantity: number; isJain?: boolean; notes?: string }>
    }
    try {
      body = (await request.json()) as typeof body
    } catch {
      return Response.json({ error: 'Invalid request body.' }, { status: 400 })
    }
    const jar = await cookies()
    const proof = verifyTablePinProof(jar.get(tablePinCookieName(DEMO_RESTAURANT_ID))?.value, DEMO_RESTAURANT_ID)
    if (!proof.valid) {
      return Response.json(
        { error: 'Demo mode: enter PIN 1234 first to unlock table ordering.', requiresPin: true },
        { status: 403 },
      )
    }
    const order = buildDemoOrderFromInput({
      tableLabel: body.tableLabel ?? 'T1',
      guestName: body.guestName,
      guestPhone: body.guestPhone,
      notes: body.notes,
      items: Array.isArray(body.items) ? body.items : [],
    })
    return Response.json({ ok: true, demo: true, order }, { status: 201 })
  }
  const restaurant = await getPublicRestaurant(slug)
  if (!restaurant) return Response.json({ error: 'Restaurant not found.' }, { status: 404 })

  let body: {
    tableLabel?: string
    guestName?: string
    guestPhone?: string
    notes?: string
    items?: Array<{ menuItemId: string; quantity: number; isJain?: boolean; notes?: string }>
  }
  try {
    body = (await request.json()) as typeof body
  } catch {
    return Response.json({ error: 'Invalid request body.' }, { status: 400 })
  }

  // Require server-verified 4-digit table PIN proof before allowing guest QR orders
  const jar = await cookies()
  const pinProof = verifyTablePinProof(jar.get(tablePinCookieName(restaurant.id))?.value, restaurant.id)
  if (!pinProof.valid) {
    return Response.json(
      {
        error:
          'Please verify with today’s 4-digit dining PIN first. Ask your waiter, host, or manager at the table.',
        requiresPin: true,
      },
      { status: 403 },
    )
  }

  const result = await createOrder({
    restaurant,
    tableLabel: body.tableLabel ?? '',
    guestName: body.guestName,
    guestPhone: body.guestPhone,
    notes: body.notes,
    source: 'qr',
    items: Array.isArray(body.items) ? body.items : [],
  })

  if (!result.ok) return Response.json({ error: result.error }, { status: result.status })
  return Response.json({ ok: true, order: result.order }, { status: 201 })
}
