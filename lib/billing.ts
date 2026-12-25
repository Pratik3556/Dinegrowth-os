import { createHmac } from 'node:crypto'
import { safeEqual } from '@/lib/security'

export type PlanKey = 'digital_setup' | 'growth_partnership' | 'automation_setup'

export type Plan = {
  key: PlanKey
  name: string
  priceInr: number
  cadence: string
  tagline: string
  features: string[]
  recommended?: boolean
}

export const PLANS: Plan[] = [
  {
    key: 'digital_setup',
    name: 'Digital setup',
    priceInr: 1499,
    cadence: 'per month',
    tagline: 'Put your menu, QR codes and bookings online properly.',
    features: [
      'Public restaurant microsite & INR digital menu',
      'Print-ready QR studio for tables, takeaways and review stands',
      'Direct table bookings with email confirmations',
      '1 outlet',
    ],
  },
  {
    key: 'growth_partnership',
    name: 'Growth partnership',
    priceInr: 3499,
    cadence: 'per month',
    tagline: 'Fill quiet days and turn first-time diners into regulars.',
    features: [
      'Everything in Digital setup',
      'WhatsApp rules, reminders and review booster',
      'Guest CRM with segments, CSV import/export and vouchers',
      'Campaign attribution and weekly owner digest',
      'Up to 3 outlets',
    ],
    recommended: true,
  },
  {
    key: 'automation_setup',
    name: 'Automation setup',
    priceInr: 7999,
    cadence: 'per month',
    tagline: 'A done-for-you growth desk across every outlet.',
    features: [
      'Everything in Growth partnership',
      'Multi-outlet team roles and shared host stand',
      'Razorpay billing, GST invoices and priority support',
      'Managed WhatsApp templates and monthly strategy call',
      'Unlimited outlets',
    ],
  },
]

export function getPlan(key: PlanKey): Plan {
  return PLANS.find((p) => p.key === key) ?? PLANS[0]!
}

export function razorpayConfigured(): boolean {
  return Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET)
}

export function verifyRazorpayPaymentSignature(input: {
  subscriptionId: string
  paymentId: string
  signature: string
}): boolean {
  const secret = process.env.RAZORPAY_KEY_SECRET
  if (!secret) return false
  const expected = createHmac('sha256', secret)
    .update(`${input.subscriptionId}|${input.paymentId}`)
    .digest('hex')
  return safeEqual(expected, input.signature)
}

export function verifyRazorpayWebhookSignature(rawBody: string, signature: string): boolean {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET
  if (!secret) return false
  const expected = createHmac('sha256', secret).update(rawBody).digest('hex')
  return safeEqual(expected, signature)
}
