import Link from 'next/link'
import { asc, eq } from 'drizzle-orm'
import { PageHeader } from '@/components/ui/brand'
import { MenuBuilder, type BuilderCategory } from '@/components/dashboard/menu-builder'
import { db } from '@/lib/db'
import { menuCategories, menuItems } from '@/lib/db/schema'
import { requireContext } from '@/lib/auth/context'
import { can } from '@/lib/permissions'

export const metadata = { title: 'Menu builder' }
export const dynamic = 'force-dynamic'

export default async function MenuPage() {
  const context = await requireContext('menu:read')
  const restaurantId = context.restaurant.id

  const [categories, items] = await Promise.all([
    db
      .select()
      .from(menuCategories)
      .where(eq(menuCategories.restaurantId, restaurantId))
      .orderBy(asc(menuCategories.sortOrder), asc(menuCategories.createdAt)),
    db
      .select()
      .from(menuItems)
      .where(eq(menuItems.restaurantId, restaurantId))
      .orderBy(asc(menuItems.sortOrder), asc(menuItems.createdAt)),
  ])

  const builderCategories: BuilderCategory[] = categories.map((category) => ({
    id: category.id,
    name: category.name,
    description: category.description,
    availableDays: category.availableDays ?? [],
    availableStart: category.availableStart,
    availableEnd: category.availableEnd,
    items: items
      .filter((item) => item.categoryId === category.id)
      .map((item) => ({
        id: item.id,
        categoryId: item.categoryId,
        name: item.name,
        description: item.description,
        priceInr: item.priceInr,
        diet: item.diet,
        isJain: item.isJain,
        spiceLevel: item.spiceLevel,
        allergens: item.allergens ?? [],
        isAvailable: item.isAvailable,
        isSignature: item.isSignature,
        modifierGroups: item.modifierGroups ?? [],
        dailyStock: item.dailyStock,
        stockRemaining: item.stockRemaining,
      })),
  }))

  return (
    <div className="grid gap-6">
      <PageHeader
        eyebrow="Menu builder"
        title="Your menu, always current"
        description="Edit dishes, prices and dietary marks in seconds. Toggle a dish “out of stock” and it shows as sold out on your public page immediately — no reprinting."
        actions={
          <Link href={`/r/${context.restaurant.slug}`} target="_blank" className="dg-btn dg-btn-outline dg-btn-sm">
            View public menu ↗
          </Link>
        }
      />
      <MenuBuilder categories={builderCategories} canWrite={can(context.role, 'menu:write')} />
    </div>
  )
}
