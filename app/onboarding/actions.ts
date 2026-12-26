'use server'

import { eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import {
  bookingSettings,
  menuCategories,
  menuItems,
  restaurantMembers,
  restaurants,
  subscriptions,
} from '@/lib/db/schema'
import { getSessionUser, setActiveOutlet } from '@/lib/auth/session'
import { DEFAULT_ORDER_CONFIG, getThemePreset } from '@/lib/branding'
import { onboardingSchema } from '@/lib/validation'
import { checkRateLimit } from '@/lib/rate-limit'

export type OnboardingState = { ok: true } | { ok: false; error: string; field?: string }

const STARTER_MENU: Array<{
  category: string
  items: Array<{ name: string; description: string; priceInr: number; diet: 'veg' | 'non_veg'; isJain?: boolean; isSignature?: boolean }>
}> = [
  {
    category: 'Starters',
    items: [
      { name: 'Paneer Tikka', description: 'Charred cottage cheese, ajwain and mint chutney.', priceInr: 320, diet: 'veg', isJain: true },
      { name: 'Chicken 65', description: 'Chettinad-spiced fried chicken, curry leaves.', priceInr: 380, diet: 'non_veg' },
    ],
  },
  {
    category: 'Mains',
    items: [
      { name: 'Dal Tadka', description: 'Yellow dal with ghee, garlic and dried red chilli.', priceInr: 260, diet: 'veg', isJain: true },
      { name: 'Butter Chicken', description: 'Tandoori chicken in a silky tomato gravy.', priceInr: 460, diet: 'non_veg', isSignature: true },
    ],
  },
  {
    category: 'Breads & Rice',
    items: [
      { name: 'Butter Roti', description: 'Whole-wheat tandoori roti.', priceInr: 45, diet: 'veg', isJain: true },
      { name: 'Jeera Rice', description: 'Basmati rice tempered with cumin.', priceInr: 190, diet: 'veg', isJain: true },
    ],
  },
]

export async function createRestaurant(input: unknown): Promise<OnboardingState> {
  const user = await getSessionUser()
  if (!user) return { ok: false, error: 'Your session expired. Please sign in again.' }

  const limit = await checkRateLimit(`onboarding:${user.id}`, 6, 60 * 60)
  if (!limit.allowed) {
    return { ok: false, error: 'You have created several outlets recently. Please try again later.' }
  }

  const parsed = onboardingSchema.safeParse(input)
  if (!parsed.success) {
    const issue = parsed.error.issues[0]
    return {
      ok: false,
      error: issue?.message ?? 'Please check the form and try again.',
      field: issue?.path?.[0] ? String(issue.path[0]) : undefined,
    }
  }
  const data = parsed.data

  const [taken] = await db
    .select({ id: restaurants.id })
    .from(restaurants)
    .where(eq(restaurants.slug, data.slug))
    .limit(1)
  if (taken) {
    return {
      ok: false,
      error: 'That public web address is already taken. Try a small variation.',
      field: 'slug',
    }
  }

  try {
    const restaurantId = await db.transaction(async (tx) => {
      const theme = getThemePreset(data.themeId)
      const [restaurant] = await tx
        .insert(restaurants)
        .values({
          slug: data.slug,
          name: data.name,
          city: data.city,
          locality: data.locality || null,
          cuisine: data.cuisine,
          format: data.format,
          description: data.description || null,
          phone: data.phone,
          whatsappNumber: data.whatsappNumber ?? data.phone,
          notificationEmail: user.email,
          logoUrl: data.logoUrl,
          coverImageUrl: data.coverImageUrl,
          googleReviewUrl: data.googleReviewUrl ?? null,
          googleMapsUrl: data.googleMapsUrl ?? null,
          operatingHours: data.operatingHours,
          profileCompletedAt: new Date(),
          branding: {
            themeId: theme.id,
            primaryColor: theme.primaryColor,
            accentColor: theme.accentColor,
            fontPreset: theme.fontPreset,
            radiusPreset: theme.radiusPreset,
            heroLayout: 'split',
            announcementText: '',
            showPriceTags: true,
            showAllergens: true,
            showSpiceLevel: true,
            showSearch: true,
            showSocials: true,
          },
          orderConfig: {
            ...DEFAULT_ORDER_CONFIG,
            enableTableBookings: data.enableTableBookings ?? true,
            enableDineInOrdering: data.enableDineInOrdering ?? true,
            enableWaiterPortal: data.enableWaiterPortal ?? true,
            enableKitchenPortal: data.enableKitchenPortal ?? true,
            orderFlow: data.orderFlow ?? 'waiter_verified',
          },
        })
        .returning()

      await tx.insert(restaurantMembers).values({
        restaurantId: restaurant!.id,
        userId: user.id,
        role: 'owner',
      })

      await tx.insert(bookingSettings).values({ restaurantId: restaurant!.id })

      await tx.insert(subscriptions).values({
        restaurantId: restaurant!.id,
        plan: 'digital_setup',
        status: 'trialing',
        amountInr: 1499,
        billingEmail: user.email,
        billingName: data.name,
        currentPeriodStart: new Date(),
        currentPeriodEnd: new Date(Date.now() + 14 * 86_400_000),
      })

      if (data.seedSampleMenu) {
        let itemOrder = 0
        for (const [categoryIndex, group] of STARTER_MENU.entries()) {
          const [category] = await tx
            .insert(menuCategories)
            .values({
              restaurantId: restaurant!.id,
              name: group.category,
              sortOrder: categoryIndex,
            })
            .returning()
          await tx.insert(menuItems).values(
            group.items.map((item) => ({
              restaurantId: restaurant!.id,
              categoryId: category!.id,
              name: item.name,
              description: item.description,
              priceInr: item.priceInr,
              diet: item.diet,
              isJain: item.isJain ?? false,
              isSignature: item.isSignature ?? false,
              sortOrder: itemOrder++,
            })),
          )
        }
      }

      return restaurant!.id
    })

    await setActiveOutlet(restaurantId)
    return { ok: true }
  } catch (error) {
    console.log('[v0] onboarding failed:', (error as Error).message)
    return { ok: false, error: 'We could not create your restaurant right now. Please try again.' }
  }
}
