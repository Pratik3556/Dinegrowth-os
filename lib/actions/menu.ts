'use server'

import { revalidatePath } from 'next/cache'
import { and, asc, eq, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { menuCategories, menuItems } from '@/lib/db/schema'
import { authorize } from '@/lib/auth/context'
import { menuCategorySchema, menuItemSchema } from '@/lib/validation'

export type MenuResult = { ok: true } | { ok: false; error: string }

async function guard() {
  const context = await authorize('menu:write')
  return context
}

function revalidateMenu(slug: string) {
  revalidatePath('/dashboard/menu')
  revalidatePath(`/r/${slug}`)
}

export async function createCategory(input: unknown): Promise<MenuResult> {
  let context
  try {
    context = await guard()
  } catch (error) {
    return { ok: false, error: (error as Error).message }
  }
  const parsed = menuCategorySchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? 'Check the category.' }

  const [{ max }] = await db
    .select({ max: sql<number>`coalesce(max(${menuCategories.sortOrder}), -1)::int` })
    .from(menuCategories)
    .where(eq(menuCategories.restaurantId, context.restaurant.id))

  await db.insert(menuCategories).values({
    restaurantId: context.restaurant.id,
    name: parsed.data.name,
    description: parsed.data.description || null,
    sortOrder: Number(max) + 1,
  })
  revalidateMenu(context.restaurant.slug)
  return { ok: true }
}

export async function updateCategory(input: { id: string; name: string; description?: string }): Promise<MenuResult> {
  let context
  try {
    context = await guard()
  } catch (error) {
    return { ok: false, error: (error as Error).message }
  }
  const parsed = menuCategorySchema.safeParse({ name: input.name, description: input.description })
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? 'Check the category.' }

  await db
    .update(menuCategories)
    .set({ name: parsed.data.name, description: parsed.data.description || null })
    .where(and(eq(menuCategories.id, input.id), eq(menuCategories.restaurantId, context.restaurant.id)))
  revalidateMenu(context.restaurant.slug)
  return { ok: true }
}

export async function deleteCategory(id: string): Promise<MenuResult> {
  let context
  try {
    context = await guard()
  } catch (error) {
    return { ok: false, error: (error as Error).message }
  }
  await db
    .delete(menuCategories)
    .where(and(eq(menuCategories.id, id), eq(menuCategories.restaurantId, context.restaurant.id)))
  revalidateMenu(context.restaurant.slug)
  return { ok: true }
}

export async function moveCategory(id: string, direction: 'up' | 'down'): Promise<MenuResult> {
  let context
  try {
    context = await guard()
  } catch (error) {
    return { ok: false, error: (error as Error).message }
  }
  const rows = await db
    .select({ id: menuCategories.id })
    .from(menuCategories)
    .where(eq(menuCategories.restaurantId, context.restaurant.id))
    .orderBy(asc(menuCategories.sortOrder), asc(menuCategories.createdAt))

  const index = rows.findIndex((row) => row.id === id)
  const target = direction === 'up' ? index - 1 : index + 1
  if (index < 0 || target < 0 || target >= rows.length) return { ok: true }

  const ids = rows.map((row) => row.id)
  ;[ids[index], ids[target]] = [ids[target]!, ids[index]!]

  await db.transaction(async (tx) => {
    for (const [order, categoryId] of ids.entries()) {
      await tx
        .update(menuCategories)
        .set({ sortOrder: order })
        .where(and(eq(menuCategories.id, categoryId), eq(menuCategories.restaurantId, context.restaurant.id)))
    }
  })
  revalidateMenu(context.restaurant.slug)
  return { ok: true }
}

export type MenuItemInput = {
  id?: string
  categoryId: string
  name: string
  description?: string
  priceInr: number
  diet: 'veg' | 'non_veg' | 'egg' | 'jain'
  isJain?: boolean
  spiceLevel?: number
  isSignature?: boolean
  allergens?: string[]
}

async function assertOwnedCategory(restaurantId: string, categoryId: string): Promise<boolean> {
  const [row] = await db
    .select({ id: menuCategories.id })
    .from(menuCategories)
    .where(and(eq(menuCategories.id, categoryId), eq(menuCategories.restaurantId, restaurantId)))
    .limit(1)
  return Boolean(row)
}

export async function saveMenuItem(input: MenuItemInput): Promise<MenuResult> {
  let context
  try {
    context = await guard()
  } catch (error) {
    return { ok: false, error: (error as Error).message }
  }
  const parsed = menuItemSchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? 'Check the dish.' }
  const restaurantId = context.restaurant.id

  if (!(await assertOwnedCategory(restaurantId, parsed.data.categoryId))) {
    return { ok: false, error: 'That category does not belong to this outlet.' }
  }

  if (input.id) {
    const updated = await db
      .update(menuItems)
      .set({
        categoryId: parsed.data.categoryId,
        name: parsed.data.name,
        description: parsed.data.description || null,
        priceInr: parsed.data.priceInr,
        diet: parsed.data.diet,
        isJain: parsed.data.isJain ?? false,
        spiceLevel: parsed.data.spiceLevel ?? 0,
        isSignature: parsed.data.isSignature ?? false,
        allergens: parsed.data.allergens ?? [],
        updatedAt: new Date(),
      })
      .where(and(eq(menuItems.id, input.id), eq(menuItems.restaurantId, restaurantId)))
      .returning({ id: menuItems.id })
    if (updated.length === 0) return { ok: false, error: 'That dish no longer exists.' }
  } else {
    const [{ max }] = await db
      .select({ max: sql<number>`coalesce(max(${menuItems.sortOrder}), -1)::int` })
      .from(menuItems)
      .where(eq(menuItems.restaurantId, restaurantId))
    await db.insert(menuItems).values({
      restaurantId,
      categoryId: parsed.data.categoryId,
      name: parsed.data.name,
      description: parsed.data.description || null,
      priceInr: parsed.data.priceInr,
      diet: parsed.data.diet,
      isJain: parsed.data.isJain ?? false,
      spiceLevel: parsed.data.spiceLevel ?? 0,
      isSignature: parsed.data.isSignature ?? false,
      allergens: parsed.data.allergens ?? [],
      sortOrder: Number(max) + 1,
    })
  }

  revalidateMenu(context.restaurant.slug)
  return { ok: true }
}

export async function toggleMenuItem(id: string): Promise<MenuResult> {
  let context
  try {
    context = await guard()
  } catch (error) {
    return { ok: false, error: (error as Error).message }
  }
  await db
    .update(menuItems)
    .set({ isAvailable: sql`not ${menuItems.isAvailable}`, updatedAt: new Date() })
    .where(and(eq(menuItems.id, id), eq(menuItems.restaurantId, context.restaurant.id)))
  revalidateMenu(context.restaurant.slug)
  return { ok: true }
}

export async function deleteMenuItem(id: string): Promise<MenuResult> {
  let context
  try {
    context = await guard()
  } catch (error) {
    return { ok: false, error: (error as Error).message }
  }
  await db
    .delete(menuItems)
    .where(and(eq(menuItems.id, id), eq(menuItems.restaurantId, context.restaurant.id)))
  revalidateMenu(context.restaurant.slug)
  return { ok: true }
}

export async function moveMenuItem(id: string, direction: 'up' | 'down'): Promise<MenuResult> {
  let context
  try {
    context = await guard()
  } catch (error) {
    return { ok: false, error: (error as Error).message }
  }
  const restaurantId = context.restaurant.id
  const [item] = await db
    .select({ id: menuItems.id, categoryId: menuItems.categoryId })
    .from(menuItems)
    .where(and(eq(menuItems.id, id), eq(menuItems.restaurantId, restaurantId)))
    .limit(1)
  if (!item) return { ok: false, error: 'That dish no longer exists.' }

  const siblings = await db
    .select({ id: menuItems.id })
    .from(menuItems)
    .where(and(eq(menuItems.restaurantId, restaurantId), eq(menuItems.categoryId, item.categoryId)))
    .orderBy(asc(menuItems.sortOrder), asc(menuItems.createdAt))

  const index = siblings.findIndex((row) => row.id === id)
  const target = direction === 'up' ? index - 1 : index + 1
  if (index < 0 || target < 0 || target >= siblings.length) return { ok: true }

  const ids = siblings.map((row) => row.id)
  ;[ids[index], ids[target]] = [ids[target]!, ids[index]!]

  await db.transaction(async (tx) => {
    for (const [order, itemId] of ids.entries()) {
      await tx
        .update(menuItems)
        .set({ sortOrder: order })
        .where(and(eq(menuItems.id, itemId), eq(menuItems.restaurantId, restaurantId)))
    }
  })
  revalidateMenu(context.restaurant.slug)
  return { ok: true }
}
