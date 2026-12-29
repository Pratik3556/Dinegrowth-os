'use server'

import { revalidatePath } from 'next/cache'
import { headers } from 'next/headers'
import { and, count, eq, isNull } from 'drizzle-orm'
import { db } from '@/lib/db'
import {
  restaurantMembers,
  restaurants,
  subscriptions,
  teamInvites,
  users,
} from '@/lib/db/schema'
import { authorize } from '@/lib/auth/context'
import { inviteSchema, restaurantSettingsSchema } from '@/lib/validation'
import { normalizeIndianPhone } from '@/lib/phone'
import { randomToken, sha256 } from '@/lib/security'
import { sendEmail } from '@/lib/email/brevo'
import { teamInviteEmail } from '@/lib/email/templates'
import { ROLE_LABELS } from '@/lib/permissions'
import { resolveAppUrl } from '@/lib/urls'
import type { MemberRole } from '@/lib/db/schema'

export type SettingsResult = { ok: true } | { ok: false; error: string }
export type InviteResult = { ok: true; emailed: boolean } | { ok: false; error: string }

export async function updateRestaurantProfile(input: unknown): Promise<SettingsResult> {
  let context
  try {
    context = await authorize('settings:write')
  } catch (error) {
    return { ok: false, error: (error as Error).message }
  }
  const parsed = restaurantSettingsSchema.safeParse(input)
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? 'Check the form.' }
  }
  const data = parsed.data
  const phone = normalizeIndianPhone(data.phone)
  if (!phone) return { ok: false, error: 'Enter a valid 10-digit Indian phone number.' }

  await db
    .update(restaurants)
    .set({
      name: data.name,
      city: data.city,
      locality: data.locality || null,
      cuisine: data.cuisine,
      format: data.format,
      description: data.description || null,
      phone,
      whatsappNumber: data.whatsappNumber,
      notificationEmail: data.notificationEmail,
      googleReviewUrl: data.googleReviewUrl ?? null,
      googleMapsUrl: data.googleMapsUrl ?? null,
      logoUrl: data.logoUrl ?? null,
      coverImageUrl: data.coverImageUrl ?? null,
      operatingHours: data.operatingHours || null,
      gstin: data.gstin || null,
      isAcceptingBookings: data.isAcceptingBookings,
      updatedAt: new Date(),
    })
    .where(eq(restaurants.id, context.restaurant.id))

  if (data.gstin) {
    await db
      .update(subscriptions)
      .set({ gstin: data.gstin, updatedAt: new Date() })
      .where(eq(subscriptions.restaurantId, context.restaurant.id))
  }

  revalidatePath('/dashboard', 'layout')
  revalidatePath('/dashboard/settings')
  revalidatePath(`/r/${context.restaurant.slug}`)
  return { ok: true }
}

async function ownerCount(restaurantId: string): Promise<number> {
  const [row] = await db
    .select({ value: count() })
    .from(restaurantMembers)
    .where(and(eq(restaurantMembers.restaurantId, restaurantId), eq(restaurantMembers.role, 'owner')))
  return Number(row?.value ?? 0)
}

export async function inviteMember(input: unknown): Promise<InviteResult> {
  let context
  try {
    context = await authorize('team:manage')
  } catch (error) {
    return { ok: false, error: (error as Error).message }
  }
  const parsed = inviteSchema.safeParse(input)
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? 'Check the invite details.' }
  }
  const { email, role } = parsed.data
  const restaurantId = context.restaurant.id

  const existingMember = await db
    .select({ id: restaurantMembers.id })
    .from(restaurantMembers)
    .innerJoin(users, eq(users.id, restaurantMembers.userId))
    .where(and(eq(restaurantMembers.restaurantId, restaurantId), eq(users.email, email)))
    .limit(1)
  if (existingMember.length > 0) {
    return { ok: false, error: 'That person is already on your team.' }
  }

  const [pending] = await db
    .select({ id: teamInvites.id })
    .from(teamInvites)
    .where(
      and(
        eq(teamInvites.restaurantId, restaurantId),
        eq(teamInvites.email, email),
        isNull(teamInvites.acceptedAt),
      ),
    )
    .limit(1)
  if (pending) {
    return { ok: false, error: 'An invitation is already pending for that email.' }
  }

  const token = randomToken(24)
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
  await db.insert(teamInvites).values({
    restaurantId,
    email,
    role,
    tokenHash: sha256(token),
    invitedByUserId: context.user.id,
    expiresAt,
  })

  const appUrl = resolveAppUrl(await headers())
  const inviteUrl = `${appUrl}/login?email=${encodeURIComponent(email)}&invite=${token}`
  const mail = teamInviteEmail({
    restaurantName: context.restaurant.name,
    roleLabel: ROLE_LABELS[role],
    inviterName: context.user.name ?? context.user.email,
    inviteUrl,
  })
  const result = await sendEmail({
    to: email,
    subject: mail.subject,
    html: mail.html,
    restaurantId,
    kind: 'team_invite',
  })

  revalidatePath('/dashboard/settings')
  revalidatePath('/dashboard/staff')
  return { ok: true, emailed: result.status === 'sent' }
}

export async function cancelInvite(id: string): Promise<SettingsResult> {
  let context
  try {
    context = await authorize('team:manage')
  } catch (error) {
    return { ok: false, error: (error as Error).message }
  }
  await db
    .delete(teamInvites)
    .where(
      and(
        eq(teamInvites.id, id),
        eq(teamInvites.restaurantId, context.restaurant.id),
        isNull(teamInvites.acceptedAt),
      ),
    )
  revalidatePath('/dashboard/settings')
  revalidatePath('/dashboard/staff')
  return { ok: true }
}

export async function updateMemberRole(input: { memberId: string; role: MemberRole }): Promise<SettingsResult> {
  let context
  try {
    context = await authorize('team:manage')
  } catch (error) {
    return { ok: false, error: (error as Error).message }
  }
  if (!['owner', 'manager', 'host', 'waiter', 'kitchen'].includes(input.role)) {
    return { ok: false, error: 'Unknown role.' }
  }
  const restaurantId = context.restaurant.id
  const [member] = await db
    .select()
    .from(restaurantMembers)
    .where(and(eq(restaurantMembers.id, input.memberId), eq(restaurantMembers.restaurantId, restaurantId)))
    .limit(1)
  if (!member) return { ok: false, error: 'That team member is no longer on this outlet.' }

  if (member.role === 'owner' && input.role !== 'owner' && (await ownerCount(restaurantId)) <= 1) {
    return { ok: false, error: 'Every outlet needs at least one owner.' }
  }

  await db
    .update(restaurantMembers)
    .set({ role: input.role })
    .where(and(eq(restaurantMembers.id, input.memberId), eq(restaurantMembers.restaurantId, restaurantId)))
  revalidatePath('/dashboard', 'layout')
  return { ok: true }
}

export async function removeMember(memberId: string): Promise<SettingsResult> {
  let context
  try {
    context = await authorize('team:manage')
  } catch (error) {
    return { ok: false, error: (error as Error).message }
  }
  const restaurantId = context.restaurant.id
  const [member] = await db
    .select()
    .from(restaurantMembers)
    .where(and(eq(restaurantMembers.id, memberId), eq(restaurantMembers.restaurantId, restaurantId)))
    .limit(1)
  if (!member) return { ok: true }
  if (member.userId === context.user.id) {
    return { ok: false, error: 'You cannot remove yourself. Ask another owner.' }
  }
  if (member.role === 'owner' && (await ownerCount(restaurantId)) <= 1) {
    return { ok: false, error: 'Every outlet needs at least one owner.' }
  }
  await db
    .delete(restaurantMembers)
    .where(and(eq(restaurantMembers.id, memberId), eq(restaurantMembers.restaurantId, restaurantId)))
  revalidatePath('/dashboard', 'layout')
  return { ok: true }
}
