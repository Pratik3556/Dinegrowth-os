'use server'

import { revalidatePath } from 'next/cache'
import { and, eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { guests, vouchers } from '@/lib/db/schema'
import { authorize } from '@/lib/auth/context'
import { voucherSchema } from '@/lib/validation'
import { generateVoucherCode } from '@/lib/vouchers'
import { requireFeature } from '@/lib/plan-features'
import { redeemVoucherForOutlet, type RedeemVoucherResult } from '@/lib/services/vouchers'

export type VoucherActionResult =
  | { ok: true; code?: string }
  | { ok: false; error: string }

export async function createVoucher(input: unknown): Promise<VoucherActionResult> {
  let context
  try {
    context = await authorize('vouchers:write')
  } catch (error) {
    return { ok: false, error: (error as Error).message }
  }
  const gate = await requireFeature(context.restaurant.id, 'vouchers')
  if (!gate.ok) return gate
  if (context.role === 'host') {
    return { ok: false, error: 'Only owners and managers can issue vouchers.' }
  }

  const parsed = voucherSchema.safeParse(input)
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? 'Check the voucher details.' }
  }
  const data = parsed.data
  const restaurantId = context.restaurant.id

  let guestId: string | null = null
  if (data.guestId) {
    const [guest] = await db
      .select({ id: guests.id })
      .from(guests)
      .where(and(eq(guests.id, data.guestId), eq(guests.restaurantId, restaurantId)))
      .limit(1)
    if (!guest) return { ok: false, error: 'That guest is not in this outlet’s guest book.' }
    guestId = guest.id
  }

  const expiresAt = data.expiresAt ? new Date(`${data.expiresAt}T23:59:59+05:30`) : null

  for (let attempt = 0; attempt < 8; attempt++) {
    const code = generateVoucherCode()
    const inserted = await db
      .insert(vouchers)
      .values({
        restaurantId,
        code,
        title: data.title,
        description: data.description || null,
        guestId,
        issuedToPhone: data.issuedToPhone ?? null,
        expiresAt,
      })
      .onConflictDoNothing({ target: vouchers.code })
      .returning({ code: vouchers.code })
    if (inserted.length > 0) {
      revalidatePath('/dashboard/vouchers')
      revalidatePath('/dashboard')
      return { ok: true, code: inserted[0]!.code }
    }
  }
  return { ok: false, error: 'Could not generate a unique voucher code. Please try again.' }
}

export async function voidVoucher(id: string): Promise<VoucherActionResult> {
  let context
  try {
    context = await authorize('vouchers:write')
  } catch (error) {
    return { ok: false, error: (error as Error).message }
  }
  if (context.role === 'host') {
    return { ok: false, error: 'Only owners and managers can void vouchers.' }
  }
  const updated = await db
    .update(vouchers)
    .set({ status: 'void' })
    .where(
      and(
        eq(vouchers.id, id),
        eq(vouchers.restaurantId, context.restaurant.id),
        eq(vouchers.status, 'active'),
      ),
    )
    .returning({ id: vouchers.id })
  if (updated.length === 0) {
    return { ok: false, error: 'Only active vouchers can be voided.' }
  }
  revalidatePath('/dashboard/vouchers')
  return { ok: true }
}

/** Host-desk redemption: authorises the caller, then delegates to the scoped service. */
export async function redeemVoucher(rawCode: string): Promise<RedeemVoucherResult> {
  let context
  try {
    context = await authorize('vouchers:write')
  } catch (error) {
    return { ok: false, error: (error as Error).message }
  }

  const result = await redeemVoucherForOutlet({
    restaurantId: context.restaurant.id,
    userId: context.user.id,
    rawCode,
  })

  if (result.ok) {
    revalidatePath('/dashboard/vouchers')
    revalidatePath('/dashboard')
  }
  return result
}
