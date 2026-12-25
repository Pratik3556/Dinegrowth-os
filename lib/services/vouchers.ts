import { and, eq, gt, isNull, or } from 'drizzle-orm'
import { db } from '@/lib/db'
import { guests, trackingEvents, vouchers } from '@/lib/db/schema'
import { normalizeVoucherCode } from '@/lib/vouchers'

export type RedeemVoucherResult =
  | {
      ok: true
      voucher: {
        code: string
        title: string
        description: string | null
        guestName: string | null
        guestPhone: string | null
      }
    }
  | { ok: false; error: string }

/**
 * Single-use redemption scoped to one restaurant. The status transition is a single conditional
 * UPDATE, so concurrent attempts on the same code produce exactly one winner.
 */
export async function redeemVoucherForOutlet(input: {
  restaurantId: string
  userId: string
  rawCode: string
}): Promise<RedeemVoucherResult> {
  const code = normalizeVoucherCode(String(input.rawCode ?? ''))
  if (!code) return { ok: false, error: 'Enter a voucher code like DG-492K.' }

  const { restaurantId, userId } = input
  const now = new Date()

  const redeemed = await db
    .update(vouchers)
    .set({ status: 'redeemed', redeemedAt: now, redeemedByUserId: userId })
    .where(
      and(
        eq(vouchers.code, code),
        eq(vouchers.restaurantId, restaurantId),
        eq(vouchers.status, 'active'),
        or(isNull(vouchers.expiresAt), gt(vouchers.expiresAt, now)),
      ),
    )
    .returning({
      id: vouchers.id,
      code: vouchers.code,
      title: vouchers.title,
      description: vouchers.description,
      guestId: vouchers.guestId,
      issuedToPhone: vouchers.issuedToPhone,
    })

  if (redeemed.length === 0) {
    const [existing] = await db
      .select({
        status: vouchers.status,
        expiresAt: vouchers.expiresAt,
      })
      .from(vouchers)
      .where(and(eq(vouchers.code, code), eq(vouchers.restaurantId, restaurantId)))
      .limit(1)

    if (!existing) return { ok: false, error: `${code} is not a voucher for this outlet.` }
    if (existing.status === 'redeemed') {
      return { ok: false, error: `${code} was already redeemed and cannot be used again.` }
    }
    if (existing.status === 'void') return { ok: false, error: `${code} has been voided.` }
    if (existing.status === 'expired' || (existing.expiresAt && existing.expiresAt < now)) {
      return { ok: false, error: `${code} expired and cannot be redeemed.` }
    }
    return { ok: false, error: `${code} could not be redeemed. Please check the code.` }
  }

  const voucher = redeemed[0]!
  let guestName: string | null = null
  let guestPhone: string | null = voucher.issuedToPhone ?? null
  if (voucher.guestId) {
    const [guest] = await db
      .select({ name: guests.name, phone: guests.phone })
      .from(guests)
      .where(eq(guests.id, voucher.guestId))
      .limit(1)
    guestName = guest?.name ?? null
    guestPhone = guest?.phone ?? guestPhone
  }

  await db.insert(trackingEvents).values({
    restaurantId,
    type: 'voucher_redemption',
    metadata: { voucherId: voucher.id, code: voucher.code, redeemedBy: userId },
  })

  return {
    ok: true,
    voucher: {
      code: voucher.code,
      title: voucher.title,
      description: voucher.description,
      guestName,
      guestPhone,
    },
  }
}
