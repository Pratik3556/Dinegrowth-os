import { and, desc, eq, inArray } from 'drizzle-orm'
import { cookies, headers } from 'next/headers'
import { db } from '@/lib/db'
import { orderItems, orders, restaurantTables, tableSessions } from '@/lib/db/schema'
import { getPublicRestaurant } from '@/lib/services/public'
import { createOrder } from '@/lib/services/orders'
import { DEMO_RESTAURANT_ID, buildDemoOrderFromInput, isDemoSlug } from '@/lib/demo-outlet'
import {
  signTableOrderHistory,
  tableOrderHistoryCookieName,
  tablePinCookieName,
  verifyTableOrderHistory,
  verifyTablePinProof,
} from '@/lib/table-pin'
import { readTableQrStateMap, resolveTableQrMode } from '@/lib/table-qr-mode'
import { istDateString } from '@/lib/format'
import { normalizeIndianPhone } from '@/lib/phone'

export const dynamic = 'force-dynamic'

export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const reqUrl = new URL(request.url)

  // Verified device-only guest order history (NEVER allows arbitrary phone number lookup!)
  if (reqUrl.searchParams.get('history') === '1') {
    if (reqUrl.searchParams.has('phone')) {
      return Response.json(
        { error: 'Order history is private to the device used to place the order.' },
        { status: 403 },
      )
    }

    if (isDemoSlug(slug)) {
      return Response.json(
        {
          ok: true,
          demo: true,
          todayOrders: [],
          pastOrders: [
            {
              orderNumber: 'ORD-DEMO1',
              tableLabel: 'T2',
              status: 'completed',
              totalInr: 798,
              createdAt: new Date(Date.now() - 86_400_000 * 4).toISOString(),
              items: [
                { menuItemId: 'demo-item-1', name: 'Paneer Tikka Masala', quantity: 1, isJain: false, priceInr: 399, selectedModifiers: [] },
                { menuItemId: 'demo-item-2', name: 'Dal Makhani', quantity: 1, isJain: false, priceInr: 349, selectedModifiers: [] },
              ],
            },
          ],
        },
        { headers: { 'Cache-Control': 'no-store' } },
      )
    }

    const restaurant = await getPublicRestaurant(slug)
    if (!restaurant) return Response.json({ error: 'Not found' }, { status: 404 })

    const jar = await cookies()
    const ownedOrderNumbers = verifyTableOrderHistory(
      jar.get(tableOrderHistoryCookieName(restaurant.id))?.value,
      restaurant.id,
    )
    if (ownedOrderNumbers.length === 0) {
      return Response.json(
        { ok: true, todayOrders: [], pastOrders: [] },
        { headers: { 'Cache-Control': 'no-store' } },
      )
    }

    const guestOrders = await db
      .select()
      .from(orders)
      .where(
        and(
          eq(orders.restaurantId, restaurant.id),
          inArray(orders.orderNumber, ownedOrderNumbers),
        ),
      )
      .orderBy(desc(orders.createdAt))
      .limit(30)

    const orderIds = guestOrders.map((o) => o.id)
    const itemRows =
      orderIds.length > 0
        ? await db
            .select()
            .from(orderItems)
            .where(and(eq(orderItems.restaurantId, restaurant.id), inArray(orderItems.orderId, orderIds)))
        : []

    const byOrder = new Map<string, typeof itemRows>()
    for (const row of itemRows) {
      const list = byOrder.get(row.orderId) ?? []
      list.push(row)
      byOrder.set(row.orderId, list)
    }

    const todayIst = istDateString()
    const formatted = guestOrders.map((o) => ({
      orderNumber: o.orderNumber,
      tableLabel: o.tableLabel,
      status: o.status,
      cancelledReason: o.cancelledReason ?? null,
      totalInr: o.totalInr,
      createdAt: o.createdAt.toISOString(),
      isToday: istDateString(o.createdAt) === todayIst,
      items: (byOrder.get(o.id) ?? []).map((it) => ({
        menuItemId: it.menuItemId,
        name: it.nameSnapshot,
        quantity: it.quantity,
        isJain: it.isJain,
        priceInr: it.priceInrSnapshot,
        selectedModifiers: it.selectedModifiers ?? [],
      })),
    }))

    return Response.json(
      {
        ok: true,
        todayOrders: formatted.filter((o) => o.isToday),
        pastOrders: formatted.filter((o) => !o.isToday).slice(0, 25),
      },
      { headers: { 'Cache-Control': 'no-store' } },
    )
  }

  if (isDemoSlug(slug)) {
    const orderNumber = reqUrl.searchParams.get('order')?.trim().toUpperCase() || 'ORD-DEMO'
    return Response.json(
      {
        ok: true,
        demo: true,
        order: {
          orderNumber,
          tableLabel: 'T1',
          status: 'sent_to_kitchen',
          sessionStatus: 'open',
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

  const [items, sessionRow, tblRow] = await Promise.all([
    db.select().from(orderItems).where(eq(orderItems.orderId, order.id)),
    order.sessionId
      ? db
          .select({ id: tableSessions.id, status: tableSessions.status, discountInr: tableSessions.discountInr, tipInr: tableSessions.tipInr, closedAt: tableSessions.closedAt })
          .from(tableSessions)
          .where(eq(tableSessions.id, order.sessionId))
          .limit(1)
      : Promise.resolve([]),
    db
      .select({ qrCode: restaurantTables.qrCode })
      .from(restaurantTables)
      .where(and(eq(restaurantTables.restaurantId, restaurant.id), eq(restaurantTables.label, order.tableLabel)))
      .limit(1),
  ])

  const sessionOrders = order.sessionId
    ? await db
        .select({ totalInr: orders.totalInr, status: orders.status })
        .from(orders)
        .where(eq(orders.sessionId, order.sessionId))
    : []
  const rawBillTotal =
    sessionOrders.length > 0
      ? sessionOrders.filter((o) => o.status !== 'cancelled').reduce((s, o) => s + o.totalInr, 0)
      : order.totalInr
  const sess = sessionRow[0]
  const billTotalInr = sess
    ? Math.max(0, rawBillTotal - Math.min(rawBillTotal, sess.discountInr ?? 0) + (sess.tipInr ?? 0))
    : rawBillTotal

  const qrMap = readTableQrStateMap(restaurant.branding)
  const qrRes = resolveTableQrMode({
    hasActiveSession: Boolean(sess && sess.status !== 'closed'),
    activeSessionId: sess?.id ?? null,
    lastClosedAtMs: sess?.closedAt?.getTime() ?? null,
    override: tblRow[0] ? qrMap[tblRow[0].qrCode] ?? null : null,
  })

  return Response.json(
    {
      ok: true,
      order: {
        orderNumber: order.orderNumber,
        tableLabel: order.tableLabel,
        status: order.status,
        cancelledReason: order.cancelledReason ?? null,
        sessionStatus: sess?.status ?? 'open',
        qrMode: qrRes.mode,
        subtotalInr: order.subtotalInr,
        taxInr: order.taxInr,
        serviceChargeInr: order.serviceChargeInr,
        totalInr: order.totalInr,
        billTotalInr,
        createdAt: order.createdAt.toISOString(),
        items: items.map((i) => ({
          name: i.nameSnapshot,
          quantity: i.quantity,
          isJain: i.isJain,
          selectedModifiers: i.selectedModifiers ?? [],
        })),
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
    const cleanName = (body.guestName ?? '').trim()
    const cleanPhone = normalizeIndianPhone(body.guestPhone ?? '')
    if (cleanName.length < 2) {
      return Response.json({ error: 'Please enter your name.' }, { status: 400 })
    }
    if (!cleanPhone) {
      return Response.json({ error: 'Please enter a valid 10-digit mobile number.' }, { status: 400 })
    }
    const order = buildDemoOrderFromInput({
      tableLabel: body.tableLabel ?? 'T1',
      guestName: cleanName,
      guestPhone: cleanPhone,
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

  const cleanName = (body.guestName ?? '').trim()
  const cleanPhone = normalizeIndianPhone(body.guestPhone ?? '')
  if (cleanName.length < 2) {
    return Response.json({ error: 'Please enter your name to place the order.' }, { status: 400 })
  }
  if (!cleanPhone) {
    return Response.json({ error: 'Please enter a valid 10-digit mobile number.' }, { status: 400 })
  }

  const headerKey = request.headers.get('idempotency-key')
  const result = await createOrder({
    restaurant,
    tableLabel: body.tableLabel ?? '',
    guestName: cleanName,
    guestPhone: cleanPhone,
    notes: body.notes,
    source: 'qr',
    idempotencyKey: headerKey || body.idempotencyKey || null,
    items: Array.isArray(body.items) ? body.items : [],
  })

  if (!result.ok) return Response.json({ error: result.error }, { status: result.status })

  // Bind the placed order number to this guest's own device via an HMAC-signed httpOnly cookie
  // so Profile → Older orders only shows orders genuinely placed from this device (never phone lookup!).
  const existingHistory = verifyTableOrderHistory(
    jar.get(tableOrderHistoryCookieName(restaurant.id))?.value,
    restaurant.id,
  )
  const headerList = await headers()
  const proto =
    headerList.get('x-forwarded-proto') ??
    (headerList.get('host')?.startsWith('localhost') ? 'http' : 'https')
  jar.set(
    tableOrderHistoryCookieName(restaurant.id),
    signTableOrderHistory(restaurant.id, [result.order.orderNumber, ...existingHistory]),
    {
      httpOnly: true,
      sameSite: 'lax',
      secure: proto.includes('https'),
      path: '/',
      maxAge: 180 * 24 * 60 * 60,
    },
  )

  return Response.json(
    { ok: true, duplicate: Boolean(result.duplicate), order: result.order },
    { status: result.duplicate ? 200 : 201 },
  )
}
