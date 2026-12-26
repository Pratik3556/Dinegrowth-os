'use server'

import { revalidatePath } from 'next/cache'
import { and, eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { trackingLinks } from '@/lib/db/schema'
import { authorize } from '@/lib/auth/context'
import { trackingLinkSchema } from '@/lib/validation'
import { shortTrackingCode } from '@/lib/vouchers'

export type ActionResult = { ok: true } | { ok: false; error: string }
export type CreateLinkResult = { ok: true; code: string } | { ok: false; error: string }

export async function createTrackingLink(input: unknown): Promise<CreateLinkResult> {
  let context
  try {
    context = await authorize('links:write')
  } catch (error) {
    return { ok: false, error: (error as Error).message }
  }

  const parsed = trackingLinkSchema.safeParse(input)
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? 'Please check the link details.' }
  }

  const { label, channel } = parsed.data
  const destinationPath =
    channel === 'table_tent'
      ? `/r/${context.restaurant.slug}/dine`
      : channel === 'review_stand'
        ? `/r/${context.restaurant.slug}/review`
        : `/r/${context.restaurant.slug}?src=${channel}`

  for (let attempt = 0; attempt < 6; attempt++) {
    const code = shortTrackingCode()
    const inserted = await db
      .insert(trackingLinks)
      .values({
        restaurantId: context.restaurant.id,
        code,
        label,
        channel,
        destinationPath,
      })
      .onConflictDoNothing({ target: trackingLinks.code })
      .returning({ id: trackingLinks.id })

    if (inserted.length > 0) {
      revalidatePath('/dashboard/analytics')
      revalidatePath('/dashboard/qr')
      return { ok: true, code }
    }
  }

  return { ok: false, error: 'Could not allocate a short link. Please try again.' }
}

export async function deleteTrackingLink(id: string): Promise<ActionResult> {
  let context
  try {
    context = await authorize('links:write')
  } catch (error) {
    return { ok: false, error: (error as Error).message }
  }

  await db
    .delete(trackingLinks)
    .where(and(eq(trackingLinks.id, id), eq(trackingLinks.restaurantId, context.restaurant.id)))

  revalidatePath('/dashboard/analytics')
  revalidatePath('/dashboard/qr')
  return { ok: true }
}
