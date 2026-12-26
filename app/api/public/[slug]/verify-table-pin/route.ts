import { cookies, headers } from 'next/headers'
import { getPublicRestaurant } from '@/lib/services/public'
import { DEMO_RESTAURANT_ID, DEMO_TABLE_PIN, isDemoSlug } from '@/lib/demo-outlet'
import { signTablePinProof, tablePinCookieName, verifyTablePin } from '@/lib/table-pin'
import { checkRateLimit } from '@/lib/rate-limit'
import { getClientIp } from '@/lib/security'

export const dynamic = 'force-dynamic'

export async function POST(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const headerList = await headers()

  if (isDemoSlug(slug)) {
    let body: { pin?: string; tableCode?: string }
    try {
      body = (await request.json()) as { pin?: string; tableCode?: string }
    } catch {
      return Response.json({ error: 'Invalid request body.' }, { status: 400 })
    }
    const submitted = String(body.pin ?? '').replace(/\D/g, '')
    if (submitted !== DEMO_TABLE_PIN) {
      return Response.json(
        { error: `Demo mode: enter ${DEMO_TABLE_PIN} to unlock the sandbox ordering flow.` },
        { status: 401 },
      )
    }
    const proto = headerList.get('x-forwarded-proto') ?? (headerList.get('host')?.startsWith('localhost') ? 'http' : 'https')
    const proof = signTablePinProof(DEMO_RESTAURANT_ID, 'DEMO1')
    const jar = await cookies()
    jar.set(tablePinCookieName(DEMO_RESTAURANT_ID), proof, {
      httpOnly: true,
      sameSite: 'lax',
      secure: proto.includes('https'),
      path: '/',
      maxAge: 4 * 60 * 60,
    })
    return Response.json({ ok: true, demo: true })
  }

  const restaurant = await getPublicRestaurant(slug)
  if (!restaurant) return Response.json({ error: 'Restaurant not found.' }, { status: 404 })

  const ip = getClientIp(headerList)
  const limit = await checkRateLimit(`tpin:${restaurant.id}:${ip}`, 15, 10 * 60)
  if (!limit.allowed) {
    return Response.json(
      { error: 'Too many incorrect attempts. Please ask your waiter or manager.' },
      { status: 429 },
    )
  }

  let body: { pin?: string; tableCode?: string }
  try {
    body = (await request.json()) as { pin?: string; tableCode?: string }
  } catch {
    return Response.json({ error: 'Invalid request body.' }, { status: 400 })
  }

  const submitted = String(body.pin ?? '').replace(/\D/g, '')
  if (!verifyTablePin(restaurant.id, submitted)) {
    return Response.json(
      { error: 'Invalid dining PIN. Please ask your waiter, host, or manager for the current 4-digit PIN.' },
      { status: 401 },
    )
  }

  const proto = headerList.get('x-forwarded-proto') ?? (headerList.get('host')?.startsWith('localhost') ? 'http' : 'https')
  const isHttps = proto.includes('https')
  const tableCode = (body.tableCode ?? 'table').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24)
  const proof = signTablePinProof(restaurant.id, tableCode)

  const jar = await cookies()
  jar.set(tablePinCookieName(restaurant.id), proof, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isHttps,
    path: '/',
    maxAge: 4 * 60 * 60,
  })

  return Response.json({ ok: true })
}
