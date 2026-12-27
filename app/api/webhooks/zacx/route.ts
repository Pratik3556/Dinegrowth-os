import { and, asc, eq, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { restaurants, whatsappRules } from '@/lib/db/schema'
import { normalizeIndianPhone } from '@/lib/phone'
import { safeEqual } from '@/lib/security'
import { sendWhatsApp } from '@/lib/whatsapp'
import { checkRateLimit } from '@/lib/rate-limit'

export const dynamic = 'force-dynamic'

function matchKeyword(message: string, rawKeyword: string): boolean {
  const msg = message.trim().toLowerCase()
  const kw = rawKeyword.trim().toLowerCase()
  if (!msg || !kw) return false
  if (msg.includes(kw)) return true

  // Support multi-word keyword lists like "hi hello hey" or "timing, timings, hours"
  const tokens = kw
    .split(/[\s,|/]+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2)
  if (tokens.length > 1) {
    return tokens.some((tok) => {
      const escaped = tok.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      return new RegExp(`\\b${escaped}\\b`, 'i').test(msg)
    })
  }
  return false
}

/**
 * Inbound HTTP endpoint for Zacx Automation Chatbot ("HTTP Request" action).
 *
 * Auth: pass `Authorization: Bearer <ZACX_WEBHOOK_SECRET or CRON_SECRET>`
 *       OR `?token=<secret>` query param.
 *
 * Body JSON:
 *   { "from": "917384073556", "message": "location", "slug": "optional-outlet-slug" }
 */
export async function POST(request: Request) {
  const url = new URL(request.url)
  const expected = process.env.ZACX_WEBHOOK_SECRET?.trim() || process.env.CRON_SECRET?.trim() || ''
  if (!expected) {
    return Response.json({ ok: false, error: 'Webhook secret not configured.' }, { status: 503 })
  }

  const authHeader = request.headers.get('authorization') ?? ''
  const bearer = authHeader.toLowerCase().startsWith('bearer ') ? authHeader.slice(7).trim() : ''
  const queryToken = url.searchParams.get('token')?.trim() ?? ''
  const provided = bearer || queryToken

  if (!provided || !safeEqual(provided, expected)) {
    return Response.json({ ok: false, error: 'Unauthorized' }, { status: 401 })
  }

  let body: Record<string, unknown>
  try {
    body = (await request.json()) as Record<string, unknown>
  } catch {
    return Response.json({ ok: false, error: 'Invalid JSON body.' }, { status: 400 })
  }

  const rawFrom = String(body.from ?? body.phone ?? body.phoneNumber ?? body.sender ?? '')
  const rawMessage = String(body.message ?? body.text ?? body.body ?? '').trim()
  const rawSlug = String(body.slug ?? url.searchParams.get('slug') ?? '').trim().toLowerCase()

  const from = normalizeIndianPhone(rawFrom)
  if (!from) {
    return Response.json({ ok: false, error: 'Missing or invalid sender phone number.' }, { status: 400 })
  }
  if (!rawMessage) {
    return Response.json({ ok: false, error: 'Missing incoming message text.' }, { status: 400 })
  }

  // Prevent spam/looping replies from identical rapid triggers
  const rl = await checkRateLimit(`zacx-in:${from}`, 20, 60)
  if (!rl.allowed) {
    return Response.json({ ok: false, error: 'Rate limited' }, { status: 429 })
  }

  // Pick restaurant by slug (preferred), or fall back if only 1 outlet exists
  let restaurant: { id: string; name: string; slug: string } | undefined
  if (rawSlug) {
    const [found] = await db
      .select({ id: restaurants.id, name: restaurants.name, slug: restaurants.slug })
      .from(restaurants)
      .where(eq(restaurants.slug, rawSlug))
      .limit(1)
    restaurant = found
  } else {
    const all = await db
      .select({ id: restaurants.id, name: restaurants.name, slug: restaurants.slug })
      .from(restaurants)
      .limit(2)
    if (all.length === 1) restaurant = all[0]
  }

  if (!restaurant) {
    return Response.json({ ok: false, error: 'Outlet not found. Pass "slug" in the request body.' }, { status: 404 })
  }

  const rules = await db
    .select()
    .from(whatsappRules)
    .where(and(eq(whatsappRules.restaurantId, restaurant.id), eq(whatsappRules.isActive, true)))
    .orderBy(asc(whatsappRules.sortOrder))

  const matched = rules.find((rule) => matchKeyword(rawMessage, rule.keyword))
  if (!matched) {
    return Response.json({ ok: true, matched: false, message: 'No matching FAQ rule.' })
  }

  await db
    .update(whatsappRules)
    .set({ hitCount: sql`${whatsappRules.hitCount} + 1` })
    .where(eq(whatsappRules.id, matched.id))

  const result = await sendWhatsApp({
    to: from,
    restaurantId: restaurant.id,
    kind: 'faq_auto_reply',
    body: matched.response,
  })

  return Response.json({
    ok: result.status !== 'failed',
    matched: true,
    keyword: matched.keyword,
    reply: matched.response,
    sendStatus: result.status,
    messageId: result.messageId,
    error: result.error,
  })
}
