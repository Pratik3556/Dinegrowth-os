import { asc, desc, eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import {
  agencySnapshots,
  bookingSettings,
  menuCategories,
  menuItems,
  restaurants,
  type SnapshotPayload,
} from '@/lib/db/schema'

export async function listAgencySnapshots() {
  const rows = await db
    .select({
      id: agencySnapshots.id,
      name: agencySnapshots.name,
      description: agencySnapshots.description,
      category: agencySnapshots.category,
      sourceRestaurantId: agencySnapshots.sourceRestaurantId,
      payload: agencySnapshots.payload,
      createdAt: agencySnapshots.createdAt,
    })
    .from(agencySnapshots)
    .orderBy(desc(agencySnapshots.createdAt))

  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    description: r.description,
    category: r.category,
    categoriesCount: r.payload?.categories?.length ?? 0,
    itemsCount: (r.payload?.categories ?? []).reduce((sum, c) => sum + (c.items?.length ?? 0), 0),
    createdAt: r.createdAt.toISOString(),
  }))
}

export async function captureSnapshotFromRestaurant(input: {
  sourceRestaurantId: string
  name: string
  description?: string
  category?: string
}): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const [[restaurant], cats, items, [bs]] = await Promise.all([
    db.select().from(restaurants).where(eq(restaurants.id, input.sourceRestaurantId)).limit(1),
    db
      .select()
      .from(menuCategories)
      .where(eq(menuCategories.restaurantId, input.sourceRestaurantId))
      .orderBy(asc(menuCategories.sortOrder)),
    db
      .select()
      .from(menuItems)
      .where(eq(menuItems.restaurantId, input.sourceRestaurantId))
      .orderBy(asc(menuItems.sortOrder)),
    db
      .select()
      .from(bookingSettings)
      .where(eq(bookingSettings.restaurantId, input.sourceRestaurantId))
      .limit(1),
  ])

  if (!restaurant) return { ok: false, error: 'Source restaurant not found.' }

  const payload: SnapshotPayload = {
    branding: restaurant.branding,
    orderConfig: restaurant.orderConfig,
    serviceWindows: bs?.serviceWindows,
    categories: cats.map((cat) => ({
      name: cat.name,
      description: cat.description,
      station: cat.station,
      sortOrder: cat.sortOrder,
      availableDays: cat.availableDays,
      availableStart: cat.availableStart,
      availableEnd: cat.availableEnd,
      items: items
        .filter((i) => i.categoryId === cat.id)
        .map((i) => ({
          name: i.name,
          description: i.description,
          priceInr: i.priceInr,
          diet: i.diet,
          isJain: i.isJain,
          spiceLevel: i.spiceLevel,
          isSignature: i.isSignature,
          modifierGroups: i.modifierGroups,
        })),
    })),
  }

  const [created] = await db
    .insert(agencySnapshots)
    .values({
      name: input.name.trim(),
      description: input.description?.trim() || null,
      category: input.category?.trim() || 'General',
      sourceRestaurantId: restaurant.id,
      payload,
    })
    .returning({ id: agencySnapshots.id })

  return { ok: true, id: created!.id }
}

export async function applySnapshotToRestaurant(
  snapshotId: string,
  targetRestaurantId: string,
  options: { applyBranding?: boolean; applyMenu?: boolean } = {
    applyBranding: true,
    applyMenu: true,
  },
): Promise<{ ok: true; addedCategories: number; addedItems: number } | { ok: false; error: string }> {
  const [[snap], [target]] = await Promise.all([
    db.select().from(agencySnapshots).where(eq(agencySnapshots.id, snapshotId)).limit(1),
    db.select().from(restaurants).where(eq(restaurants.id, targetRestaurantId)).limit(1),
  ])

  if (!snap) return { ok: false, error: 'Snapshot not found.' }
  if (!target) return { ok: false, error: 'Target restaurant not found.' }

  let addedCategories = 0
  let addedItems = 0

  await db.transaction(async (tx) => {
    if (options.applyBranding && snap.payload.branding) {
      await tx
        .update(restaurants)
        .set({
          branding: snap.payload.branding,
          ...(snap.payload.orderConfig ? { orderConfig: snap.payload.orderConfig } : {}),
          updatedAt: new Date(),
        })
        .where(eq(restaurants.id, targetRestaurantId))
    }

    if (snap.payload.serviceWindows?.length) {
      await tx
        .update(bookingSettings)
        .set({ serviceWindows: snap.payload.serviceWindows, updatedAt: new Date() })
        .where(eq(bookingSettings.restaurantId, targetRestaurantId))
    }

    if (options.applyMenu !== false) {
      for (const cat of snap.payload.categories ?? []) {
        const [newCat] = await tx
          .insert(menuCategories)
          .values({
            restaurantId: targetRestaurantId,
            name: cat.name,
            description: cat.description ?? null,
            station: cat.station ?? 'kitchen',
            sortOrder: cat.sortOrder ?? addedCategories,
            isActive: true,
            availableDays: cat.availableDays ?? [],
            availableStart: cat.availableStart ?? null,
            availableEnd: cat.availableEnd ?? null,
          })
          .returning({ id: menuCategories.id })
        addedCategories += 1

        if (cat.items?.length) {
          await tx.insert(menuItems).values(
            cat.items.map((item, idx) => ({
              restaurantId: targetRestaurantId,
              categoryId: newCat!.id,
              name: item.name,
              description: item.description ?? null,
              priceInr: item.priceInr,
              diet: item.diet,
              isJain: Boolean(item.isJain),
              spiceLevel: item.spiceLevel ?? 0,
              isSignature: Boolean(item.isSignature),
              isAvailable: true,
              sortOrder: idx,
              modifierGroups: item.modifierGroups ?? [],
            })),
          )
          addedItems += cat.items.length
        }
      }
    }
  })

  return { ok: true, addedCategories, addedItems }
}
