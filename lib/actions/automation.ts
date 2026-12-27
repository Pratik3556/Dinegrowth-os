'use server'

import { revalidatePath } from 'next/cache'
import { and, eq, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { whatsappRules } from '@/lib/db/schema'
import { authorize } from '@/lib/auth/context'
import { whatsappRuleSchema } from '@/lib/validation'
import { requireFeature } from '@/lib/plan-features'
import { sendWhatsApp } from '@/lib/whatsapp'
import { checkRateLimit } from '@/lib/rate-limit'

export type AutomationResult =
  | { ok: true; status?: string; messageId?: string; chatWindow?: string }
  | { ok: false; error: string }

export async function saveWhatsappRule(input: unknown): Promise<AutomationResult> {
  let context
  try {
    context = await authorize('automation:write')
  } catch (error) {
    return { ok: false, error: (error as Error).message }
  }
  const gate = await requireFeature(context.restaurant.id, 'automation')
  if (!gate.ok) return gate

  const id = typeof (input as { id?: unknown })?.id === 'string' ? (input as { id: string }).id : undefined
  const parsed = whatsappRuleSchema.safeParse(input)
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? 'Check the rule.' }
  }
  const keyword = parsed.data.keyword.trim().toLowerCase()
  const response = parsed.data.response.trim()

  // Prevent overlapping keywords inside the same outlet — first match wins otherwise.
  const siblings = await db
    .select({ id: whatsappRules.id, keyword: whatsappRules.keyword })
    .from(whatsappRules)
    .where(eq(whatsappRules.restaurantId, context.restaurant.id))
  const clash = siblings.find((rule) => rule.id !== id && rule.keyword.toLowerCase() === keyword)
  if (clash) {
    return { ok: false, error: `“${keyword}” is already used by another rule.` }
  }

  if (id) {
    await db
      .update(whatsappRules)
      .set({ keyword, response, updatedAt: new Date() })
      .where(and(eq(whatsappRules.id, id), eq(whatsappRules.restaurantId, context.restaurant.id)))
  } else {
    const sortOrder = siblings.length
    await db.insert(whatsappRules).values({
      restaurantId: context.restaurant.id,
      keyword,
      response,
      sortOrder,
    })
  }
  revalidatePath('/dashboard/automation')
  return { ok: true }
}

export async function deleteWhatsappRule(id: string): Promise<AutomationResult> {
  let context
  try {
    context = await authorize('automation:write')
  } catch (error) {
    return { ok: false, error: (error as Error).message }
  }
  await db
    .delete(whatsappRules)
    .where(and(eq(whatsappRules.id, id), eq(whatsappRules.restaurantId, context.restaurant.id)))
  revalidatePath('/dashboard/automation')
  return { ok: true }
}

export async function toggleWhatsappRule(id: string): Promise<AutomationResult> {
  let context
  try {
    context = await authorize('automation:write')
  } catch (error) {
    return { ok: false, error: (error as Error).message }
  }
  await db
    .update(whatsappRules)
    .set({ isActive: sql`not ${whatsappRules.isActive}`, updatedAt: new Date() })
    .where(and(eq(whatsappRules.id, id), eq(whatsappRules.restaurantId, context.restaurant.id)))
  revalidatePath('/dashboard/automation')
  return { ok: true }
}

export async function sendTestWhatsapp(targetPhone?: string): Promise<AutomationResult> {
  let context
  try {
    context = await authorize('automation:write')
  } catch (error) {
    return { ok: false, error: (error as Error).message }
  }
  const { restaurant } = context
  const limit = await checkRateLimit(`wa-test:${restaurant.id}`, 12, 60 * 60)
  if (!limit.allowed) {
    return { ok: false, error: 'You have sent several test messages recently. Try again in a bit.' }
  }
  const to = (targetPhone?.trim() || restaurant.whatsappNumber).replace(/\D/g, '')
  if (to.length < 10) {
    return { ok: false, error: 'Enter a valid 10-digit WhatsApp mobile number.' }
  }

  const { checkZacxChatWindow } = await import('@/lib/whatsapp')
  const chatWindow = await checkZacxChatWindow(to)

  const result = await sendWhatsApp({
    to,
    restaurantId: restaurant.id,
    kind: 'test_message',
    body: `DineGrowth OS test message for ${restaurant.name} — Zacx WhatsApp automation is connected and working!`,
  })
  if (result.status === 'failed') {
    const hint =
      chatWindow === 'inactive'
        ? ' (24h chat window is inactive for this number — send a WhatsApp message to your Zacx number first to open the window.)'
        : ''
    return { ok: false, error: `${result.error ?? 'Zacx send failed.'}${hint}` }
  }
  revalidatePath('/dashboard/automation')
  return {
    ok: true,
    status: result.status === 'dry_run' ? 'dry_run' : 'sent',
    messageId: result.messageId,
    chatWindow,
  }
}
