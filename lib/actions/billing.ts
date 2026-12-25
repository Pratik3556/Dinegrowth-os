'use server'

import { revalidatePath } from 'next/cache'
import { headers } from 'next/headers'
import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '@/lib/db'
import { restaurants, subscriptions } from '@/lib/db/schema'
import { authorize } from '@/lib/auth/context'
import { PLANS, getPlan, razorpayConfigured, type PlanKey } from '@/lib/billing'
import { emailSchema, planValues } from '@/lib/validation'
import { resolveAppUrl } from '@/lib/urls'

export type BillingResult =
  | { ok: true; message: string; checkoutUrl?: string }
  | { ok: false; error: string }

const planInput = z.object({ plan: z.enum(planValues) })

export async function changePlan(input: unknown): Promise<BillingResult> {
  let context
  try {
    context = await authorize('billing:manage')
  } catch (error) {
    return { ok: false, error: (error as Error).message }
  }
  const parsed = planInput.safeParse(input)
  if (!parsed.success) return { ok: false, error: 'Choose one of the three DineGrowth plans.' }
  const plan = getPlan(parsed.data.plan as PlanKey)
  const restaurant = context.restaurant

  const [existing] = await db
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.restaurantId, restaurant.id))
    .limit(1)

  if (razorpayConfigured()) {
    const keyId = process.env.RAZORPAY_KEY_ID!
    const keySecret = process.env.RAZORPAY_KEY_SECRET!
    const appUrl = resolveAppUrl(await headers())
    try {
      const response = await fetch('https://api.razorpay.com/v1/payment_links', {
        method: 'POST',
        headers: {
          authorization: `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString('base64')}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          amount: plan.priceInr * 100,
          currency: 'INR',
          accept_partial: false,
          description: `DineGrowth OS — ${plan.name} (monthly)`,
          customer: {
            name: existing?.billingName || restaurant.name,
            email: existing?.billingEmail || restaurant.notificationEmail,
          },
          notify: { email: true, sms: false },
          reminder_enable: true,
          notes: { restaurantId: restaurant.id, planKey: plan.key },
          callback_url: `${appUrl}/dashboard/billing?checkout=done`,
          callback_method: 'get',
        }),
        signal: AbortSignal.timeout(12_000),
      })
      if (!response.ok) {
        const detail = await response.text().catch(() => '')
        console.log('[v0] razorpay payment link failed:', response.status, detail.slice(0, 200))
        return { ok: false, error: 'Razorpay could not create the payment link. Please try again.' }
      }
      const data = (await response.json()) as { id?: string; short_url?: string }
      if (!data.short_url) return { ok: false, error: 'Razorpay did not return a checkout link.' }
      return {
        ok: true,
        checkoutUrl: data.short_url,
        message: `Opening Razorpay to collect ${plan.name}. Your plan upgrades automatically once the payment is verified.`,
      }
    } catch (error) {
      console.log('[v0] razorpay request error:', (error as Error).message)
      return { ok: false, error: 'Could not reach Razorpay right now. Please try again.' }
    }
  }

  // Sandbox: without Razorpay keys, save the preferred plan so the team can invoice manually.
  await db
    .insert(subscriptions)
    .values({
      restaurantId: restaurant.id,
      plan: plan.key,
      amountInr: plan.priceInr,
      status: existing?.status ?? 'trialing',
      billingEmail: existing?.billingEmail ?? restaurant.notificationEmail,
      billingName: existing?.billingName ?? restaurant.name,
      gstin: existing?.gstin ?? restaurant.gstin ?? null,
    })
    .onConflictDoUpdate({
      target: subscriptions.restaurantId,
      set: { plan: plan.key, amountInr: plan.priceInr, updatedAt: new Date() },
    })

  revalidatePath('/dashboard', 'layout')
  revalidatePath('/dashboard/billing')
  return {
    ok: true,
    message: `Preferred plan set to ${plan.name}. Razorpay is not connected yet, so no payment was collected — our team will raise the invoice.`,
  }
}

const billingDetailsSchema = z.object({
  billingName: z.string().trim().min(2).max(120),
  billingEmail: emailSchema,
  gstin: z
    .string()
    .trim()
    .toUpperCase()
    .optional()
    .refine((value) => !value || /^[0-9A-Z]{15}$/.test(value), 'GSTIN must be 15 characters'),
})

export async function updateBillingDetails(input: unknown): Promise<BillingResult> {
  let context
  try {
    context = await authorize('billing:manage')
  } catch (error) {
    return { ok: false, error: (error as Error).message }
  }
  const parsed = billingDetailsSchema.safeParse(input)
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? 'Check the billing details.' }
  }
  const data = parsed.data
  const defaultPlan = PLANS[0]!

  await db
    .insert(subscriptions)
    .values({
      restaurantId: context.restaurant.id,
      plan: defaultPlan.key,
      amountInr: defaultPlan.priceInr,
      status: 'trialing',
      billingName: data.billingName,
      billingEmail: data.billingEmail,
      gstin: data.gstin || null,
    })
    .onConflictDoUpdate({
      target: subscriptions.restaurantId,
      set: {
        billingName: data.billingName,
        billingEmail: data.billingEmail,
        gstin: data.gstin || null,
        updatedAt: new Date(),
      },
    })

  await db
    .update(restaurants)
    .set({ gstin: data.gstin || null, updatedAt: new Date() })
    .where(eq(restaurants.id, context.restaurant.id))

  revalidatePath('/dashboard/billing')
  return { ok: true, message: 'Billing details saved. GSTIN is printed on every invoice.' }
}
