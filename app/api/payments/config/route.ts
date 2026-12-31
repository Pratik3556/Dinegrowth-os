import { eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { restaurants } from '@/lib/db/schema'
import { getContext } from '@/lib/auth/context'
import { can } from '@/lib/permissions'
import { paymentConfigSchema, readPaymentConfig, type PaymentConfig } from '@/lib/upi'

export const dynamic = 'force-dynamic'

export async function GET() {
  const context = await getContext()
  if (!context) return Response.json({ error: 'Unauthorized' }, { status: 401 })
  if (!can(context.role, 'settings:write') && !can(context.role, 'finance:read')) {
    return Response.json({ error: 'Forbidden' }, { status: 403 })
  }

  const config = readPaymentConfig(context.restaurant.branding)
  return Response.json({ ok: true, config }, { headers: { 'Cache-Control': 'no-store' } })
}

export async function PUT(request: Request) {
  const context = await getContext()
  if (!context) return Response.json({ error: 'Unauthorized' }, { status: 401 })
  if (!can(context.role, 'settings:write')) {
    return Response.json({ error: 'Forbidden' }, { status: 403 })
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return Response.json({ error: 'Invalid request body.' }, { status: 400 })
  }

  const parsed = paymentConfigSchema.safeParse(body)
  if (!parsed.success) {
    const msg = parsed.error.issues[0]?.message ?? 'Please check your payment details.'
    return Response.json({ error: msg }, { status: 400 })
  }

  const v = parsed.data
  if (v.enabled && !v.confirmMerchantDetails) {
    return Response.json(
      { error: 'Please confirm that these merchant details belong to your restaurant before enabling.' },
      { status: 400 },
    )
  }

  const nextConfig: PaymentConfig = {
    enabled: v.enabled,
    provider: 'upi_qr',
    mode: v.mode,
    ...(v.upiId ? { upiId: v.upiId } : {}),
    ...(v.merchantName ? { merchantName: v.merchantName } : {}),
    ...(v.merchantCode ? { merchantCode: v.merchantCode } : {}),
    ...(v.fallbackQrUrl ? { fallbackQrUrl: v.fallbackQrUrl } : {}),
    ...(v.defaultNote ? { defaultNote: v.defaultNote } : {}),
    autoShowOnBillAttend: v.autoShowOnBillAttend,
    showUpiAppLinks: v.showUpiAppLinks,
    confirmedAt: v.enabled ? new Date().toISOString() : undefined,
    confirmedBy: v.enabled ? (context.user.name?.trim() || context.user.email) : undefined,
  }

  const existingBranding =
    context.restaurant.branding && typeof context.restaurant.branding === 'object'
      ? (context.restaurant.branding as Record<string, unknown>)
      : {}

  await db
    .update(restaurants)
    .set({
      branding: {
        ...existingBranding,
        paymentConfig: nextConfig,
      } as typeof restaurants.$inferInsert.branding,
      updatedAt: new Date(),
    })
    .where(eq(restaurants.id, context.restaurant.id))

  return Response.json({ ok: true, config: nextConfig })
}
