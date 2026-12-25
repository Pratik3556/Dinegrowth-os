import { eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { subscriptions } from '@/lib/db/schema'
import { getPlan, verifyRazorpayWebhookSignature } from '@/lib/billing'
import { planValues } from '@/lib/validation'

type RazorpayWebhook = {
  event?: string
  payload?: {
    payment_link?: {
      entity?: {
        id?: string
        amount?: number
        currency?: string
        notes?: { restaurantId?: string; planKey?: string }
      }
    }
    payment?: {
      entity?: {
        id?: string
        amount?: number
        currency?: string
        status?: string
      }
    }
  }
}

/**
 * Razorpay webhook — activates a plan only after verifying the signature and that the captured
 * payment matches the plan price in INR. Duplicate deliveries are ignored by payment id.
 */
export async function POST(request: Request) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET
  if (!secret) {
    return Response.json({ error: 'Razorpay webhook secret is not configured.' }, { status: 503 })
  }

  const rawBody = await request.text()
  const signature = request.headers.get('x-razorpay-signature') ?? ''
  if (!verifyRazorpayWebhookSignature(rawBody, signature)) {
    return Response.json({ error: 'Invalid signature.' }, { status: 401 })
  }

  let payload: RazorpayWebhook
  try {
    payload = JSON.parse(rawBody) as RazorpayWebhook
  } catch {
    return Response.json({ error: 'Invalid JSON.' }, { status: 400 })
  }

  if (payload.event !== 'payment_link.paid') {
    return Response.json({ ok: true, ignored: payload.event ?? 'unknown' })
  }

  const link = payload.payload?.payment_link?.entity
  const payment = payload.payload?.payment?.entity
  const restaurantId = link?.notes?.restaurantId
  const planKey = link?.notes?.planKey

  if (!restaurantId || !planKey || !planValues.includes(planKey as (typeof planValues)[number])) {
    return Response.json({ error: 'Payment link is missing DineGrowth notes.' }, { status: 400 })
  }
  if (!payment?.id || payment.status !== 'captured' || payment.currency !== 'INR') {
    return Response.json({ error: 'Payment is not a captured INR payment.' }, { status: 400 })
  }

  const plan = getPlan(planKey as (typeof planValues)[number])
  const expectedPaise = plan.priceInr * 100
  if (payment.amount !== expectedPaise || (link?.amount !== undefined && link.amount !== expectedPaise)) {
    console.log('[v0] razorpay amount mismatch:', { expectedPaise, paid: payment.amount, link: link?.amount })
    return Response.json({ error: 'Paid amount does not match the plan price.' }, { status: 400 })
  }

  const [existing] = await db
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.restaurantId, restaurantId))
    .limit(1)

  if (existing?.razorpayPaymentId && existing.razorpayPaymentId === payment.id) {
    return Response.json({ ok: true, duplicate: true })
  }

  const now = new Date()
  const periodEnd = new Date(now.getTime() + 30 * 86_400_000)

  await db
    .insert(subscriptions)
    .values({
      restaurantId,
      plan: plan.key,
      status: 'active',
      amountInr: plan.priceInr,
      razorpayPaymentId: payment.id,
      razorpaySubscriptionId: link?.id ?? null,
      currentPeriodStart: now,
      currentPeriodEnd: periodEnd,
    })
    .onConflictDoUpdate({
      target: subscriptions.restaurantId,
      set: {
        plan: plan.key,
        status: 'active',
        amountInr: plan.priceInr,
        razorpayPaymentId: payment.id,
        razorpaySubscriptionId: link?.id ?? null,
        currentPeriodStart: now,
        currentPeriodEnd: periodEnd,
        updatedAt: now,
      },
    })

  return Response.json({ ok: true, activated: plan.key })
}
