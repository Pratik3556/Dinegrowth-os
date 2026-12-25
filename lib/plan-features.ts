import { eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { subscriptions } from '@/lib/db/schema'
import type { PlanKey } from '@/lib/billing'

export type FeatureKey =
  | 'automation'
  | 'vouchers'
  | 'reviews'
  | 'attribution'
  | 'guests_export'
  | 'multi_outlet'
  | 'team'

/** Feature matrix for DineGrowth's three tiers. Trialing outlets unlock everything for 14 days. */
export const PLAN_FEATURES: Record<PlanKey, Record<FeatureKey, boolean>> = {
  digital_setup: {
    automation: false,
    vouchers: false,
    reviews: false,
    attribution: false,
    guests_export: false,
    multi_outlet: false,
    team: false,
  },
  growth_partnership: {
    automation: true,
    vouchers: true,
    reviews: true,
    attribution: true,
    guests_export: true,
    multi_outlet: false,
    team: false,
  },
  automation_setup: {
    automation: true,
    vouchers: true,
    reviews: true,
    attribution: true,
    guests_export: true,
    multi_outlet: true,
    team: true,
  },
}

export const FEATURE_LABELS: Record<FeatureKey, string> = {
  automation: 'WhatsApp automation',
  vouchers: 'Single-use vouchers',
  reviews: 'Google review booster',
  attribution: 'Tracked links & attribution',
  guests_export: 'Guest CSV export',
  multi_outlet: 'Multi-outlet switching',
  team: 'Team roles & invites',
}

export type PlanState = {
  plan: PlanKey
  status: 'trialing' | 'active' | 'past_due' | 'cancelled'
  trialActive: boolean
  features: Record<FeatureKey, boolean>
}

export async function getPlanState(restaurantId: string): Promise<PlanState> {
  const [row] = await db
    .select({ plan: subscriptions.plan, status: subscriptions.status })
    .from(subscriptions)
    .where(eq(subscriptions.restaurantId, restaurantId))
    .limit(1)

  const plan: PlanKey = row?.plan ?? 'digital_setup'
  const status = row?.status ?? 'trialing'
  const trialActive = status === 'trialing'

  return {
    plan,
    status,
    trialActive,
    features: Object.fromEntries(
      Object.entries(PLAN_FEATURES[plan]).map(([key, allowed]) => [key, trialActive || allowed]),
    ) as Record<FeatureKey, boolean>,
  }
}

export async function hasFeature(restaurantId: string, feature: FeatureKey): Promise<boolean> {
  const state = await getPlanState(restaurantId)
  return state.features[feature]
}

export type FeatureCheck = { ok: true } | { ok: false; error: string }

/** Server-side gate for mutations that belong to a paid tier. Fails closed. */
export async function requireFeature(restaurantId: string, feature: FeatureKey): Promise<FeatureCheck> {
  const allowed = await hasFeature(restaurantId, feature)
  if (allowed) return { ok: true }
  return {
    ok: false,
    error: `${FEATURE_LABELS[feature]} is part of Growth partnership and above. Upgrade in Billing to switch it on.`,
  }
}
