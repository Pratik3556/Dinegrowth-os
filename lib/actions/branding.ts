'use server'

import { revalidatePath } from 'next/cache'
import { eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { restaurants } from '@/lib/db/schema'
import { authorize } from '@/lib/auth/context'
import { brandingSchema, orderConfigSchema, socialLinksSchema } from '@/lib/validation'
import { extractKeyFromMediaUrl, deleteMediaObject } from '@/lib/storage/r2'

export type ActionResult = { ok: true } | { ok: false; error: string }

export async function completeMandatoryAssetsAction(input: {
  logoUrl: string
  coverImageUrl: string
}): Promise<ActionResult> {
  const { restaurant } = await authorize('settings:write')
  const logo = input.logoUrl.trim()
  const cover = input.coverImageUrl.trim()
  if (!logo || !cover) {
    return { ok: false, error: 'Please upload both your restaurant logo and cover photo.' }
  }

  await db
    .update(restaurants)
    .set({
      logoUrl: logo,
      coverImageUrl: cover,
      profileCompletedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(restaurants.id, restaurant.id))

  revalidatePath('/dashboard', 'layout')
  revalidatePath(`/r/${restaurant.slug}`)
  return { ok: true }
}

export async function saveBrandingAction(input: {
  logoUrl: string
  coverImageUrl: string
  branding: unknown
}): Promise<ActionResult> {
  const { restaurant } = await authorize('settings:write')
  const parsed = brandingSchema.safeParse(input.branding)
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid branding settings.' }
  }
  const logoUrl = input.logoUrl.trim()
  const coverImageUrl = input.coverImageUrl.trim()
  if (!logoUrl || !coverImageUrl) {
    return { ok: false, error: 'Both your logo and cover photo are required.' }
  }

  // Clean up replaced R2 assets safely
  if (restaurant.logoUrl && restaurant.logoUrl !== logoUrl) {
    await deleteMediaObject(extractKeyFromMediaUrl(restaurant.logoUrl))
  }
  if (restaurant.coverImageUrl && restaurant.coverImageUrl !== coverImageUrl) {
    await deleteMediaObject(extractKeyFromMediaUrl(restaurant.coverImageUrl))
  }

  const rawExisting = (restaurant.branding ?? {}) as {
    qrDesign?: Record<string, unknown>
    floorScene?: Record<string, unknown>
    uiTheme?: Record<string, unknown>
    tableQrState?: Record<string, unknown>
  }
  await db
    .update(restaurants)
    .set({
      logoUrl,
      coverImageUrl,
      branding: {
        ...parsed.data,
        ...(rawExisting.qrDesign ? { qrDesign: rawExisting.qrDesign } : {}),
        ...(rawExisting.floorScene ? { floorScene: rawExisting.floorScene } : {}),
        ...(rawExisting.uiTheme ? { uiTheme: rawExisting.uiTheme } : {}),
        ...(rawExisting.tableQrState ? { tableQrState: rawExisting.tableQrState } : {}),
      },
      profileCompletedAt: restaurant.profileCompletedAt ?? new Date(),
      updatedAt: new Date(),
    })
    .where(eq(restaurants.id, restaurant.id))

  revalidatePath('/dashboard/settings')
  revalidatePath(`/r/${restaurant.slug}`)
  return { ok: true }
}

export async function saveSocialLinksAction(input: unknown): Promise<ActionResult> {
  const { restaurant } = await authorize('settings:write')
  const parsed = socialLinksSchema.safeParse(input)
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? 'Check your social media URLs.' }
  }

  await db
    .update(restaurants)
    .set({
      socialLinks: parsed.data,
      updatedAt: new Date(),
    })
    .where(eq(restaurants.id, restaurant.id))

  revalidatePath('/dashboard/settings')
  revalidatePath(`/r/${restaurant.slug}`)
  return { ok: true }
}

export async function saveOrderConfigAction(input: unknown): Promise<ActionResult> {
  const { restaurant } = await authorize('settings:write')
  const parsed = orderConfigSchema.safeParse(input)
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid portal settings.' }
  }

  await db
    .update(restaurants)
    .set({
      orderConfig: parsed.data,
      updatedAt: new Date(),
    })
    .where(eq(restaurants.id, restaurant.id))

  revalidatePath('/dashboard', 'layout')
  revalidatePath('/dashboard/settings')
  revalidatePath(`/r/${restaurant.slug}`)
  return { ok: true }
}
