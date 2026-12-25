import { createHmac } from 'node:crypto'
import { and, asc, eq, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { restaurants, whatsappRules } from '@/lib/db/schema'
import { normalizeIndianPhone } from '@/lib/phone'
import { safeEqual } from '@/lib/security'
import { sendWhatsApp } from '@/lib/whatsapp'
import { checkRateLimit } from '@/lib/rate-limit'

/** Meta webhook verification handshake. */
export async function GET(request: Request) {
  const url = new URL(request.url)
  const mode = url.searchParams.get('hub.mode')
  const token = url.searchParams.get('hub.verify_token')
  const challenge = url.searchParams.get('hub.challenge')
  const expected = process.env.WHATSAPP_VERIFY_TOKEN

  if (!expected) {
    return new Response('WhatsApp webhook is not configured.', { status: 503 })
  }
  if (mode === 'subscribe' && token && safeEqual(token, expected)) {
    return new Response(challenge ?? '', { status: 200, headers: { 'content-type': 'text/plain' } })
  }
  return new Response('Forbidden', { status: 403 })
}

type MetaWebhookBody = {
  entry?: Array<{
    changes?: Array<{
      value?: {
        metadata?: { phone_number_id?: string; display_phone_number?: string }
        messages?: Array<{
          id?: string
          from?: string
          type?: string
          text?: { body?: string }
        }>
      }
    }>
  }>
}

/**
 * Inbound WhatsApp messages → FAQ auto-responder.
 * Fails closed unless WHATSAPP_APP_SECRET is configured so every POST carries a valid
 * X-Hub-Signature-256 computed over the raw body.
 */
export async function POST(request: Request) {
  const appSecret = process.env.WHATSAPP_APP_SECRET
  if (!appSecret) {
    console.log('[v0] whatsapp webhook rejected: WHATSAPP_APP_SECRET not configured')
    return new Response('Webhook not configured', { status: 503 })
  }

  const rawBody = await request.text()
  const signature = request.headers.get('x-hub-signature-256') ?? ''
  const expected = `sha256=${createHmac('sha256', appSecret).update(rawBody).digest('hex')}`
  if (!safeEqual(signature, expected)) {
    return new Response('Invalid signature', { status: 401 })
  }

  let payload: MetaWebhookBody
  try {
    payload = JSON.parse(rawBody) as MetaWebhookBody
  } catch {
    return new Response('Bad request', { status: 400 })
  }

  let replied = 0

  for (const entry of payload.entry ?? []) {
    for (const change of entry.changes ?? []) {
      const value = change.value
      const businessDigits = (value?.metadata?.display_phone_number ?? '').replace(/\D/g, '').slice(-10)
      for (const message of value?.messages ?? []) {
        if (message.type !== 'text' || !message.text?.body || !message.from) continue

        // Meta retries deliveries; process each message id once.
        if (message.id) {
          const dedupe = await checkRateLimit(`wa-inbound:${message.id}`, 1, 10 * 60)
          if (!dedupe.allowed) continue
        }

        const from = normalizeIndianPhone(message.from)
        const body = message.text.body.trim().toLowerCase()
        if (!from || !body || businessDigits.length !== 10) continue

        // Route by the receiving business number; unmatched numbers are ignored (fail closed).
        const candidates = await db
          .select({
            id: restaurants.id,
            name: restaurants.name,
            slug: restaurants.slug,
            whatsappNumber: restaurants.whatsappNumber,
            notificationEmail: restaurants.notificationEmail,
          })
          .from(restaurants)
        const matches = candidates.filter(
          (candidate) => candidate.whatsappNumber.replace(/\D/g, '').slice(-10) === businessDigits,
        )
        if (matches.length !== 1) continue
        const restaurant = matches[0]!

        const rules = await db
          .select()
          .from(whatsappRules)
          .where(and(eq(whatsappRules.restaurantId, restaurant.id), eq(whatsappRules.isActive, true)))
          .orderBy(asc(whatsappRules.sortOrder))

        const matched = rules.find((rule) => body.includes(rule.keyword.toLowerCase()))
        if (!matched) continue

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
        if (result.status !== 'failed') replied++
      }
    }
  }

  return Response.json({ ok: true, replied })
}
