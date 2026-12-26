import { redirect } from 'next/navigation'
import { eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { restaurantMembers, restaurants, type MemberRole, type Restaurant, type User } from '@/lib/db/schema'
import { getSessionUser, readActiveOutletCookie } from '@/lib/auth/session'
import { can, type Capability } from '@/lib/permissions'

export type Membership = {
  membershipId: string
  restaurant: Restaurant
  role: MemberRole
}

export type AppContext = {
  user: User
  restaurant: Restaurant
  role: MemberRole
  memberships: Membership[]
}

export function homePathForRole(role: MemberRole): string {
  if (role === 'kitchen') return '/dashboard/kitchen'
  if (role === 'waiter') return '/dashboard/waiter'
  return can(role, 'dashboard:read') ? '/dashboard' : '/dashboard/bookings'
}

export async function listMemberships(userId: string): Promise<Membership[]> {
  const rows = await db
    .select({
      membershipId: restaurantMembers.id,
      role: restaurantMembers.role,
      restaurant: restaurants,
    })
    .from(restaurantMembers)
    .innerJoin(restaurants, eq(restaurants.id, restaurantMembers.restaurantId))
    .where(eq(restaurantMembers.userId, userId))
    .orderBy(restaurants.name)

  return rows.map((row) => ({
    membershipId: row.membershipId,
    role: row.role,
    restaurant: row.restaurant,
  }))
}

/** Resolves the signed-in user's active outlet, always from verified membership rows. */
export async function getContext(): Promise<AppContext | null> {
  const user = await getSessionUser()
  if (!user) return null
  const memberships = await listMemberships(user.id)
  if (memberships.length === 0) return null

  const preferredId = await readActiveOutletCookie()
  const active = memberships.find((m) => m.restaurant.id === preferredId) ?? memberships[0]!

  return {
    user,
    restaurant: active.restaurant,
    role: active.role,
    memberships,
  }
}

export async function requireUser(): Promise<User> {
  const user = await getSessionUser()
  if (!user) redirect('/login')
  return user
}

export async function requireContext(capability?: Capability): Promise<AppContext> {
  const context = await getContext()
  if (!context) {
    const user = await getSessionUser()
    redirect(user ? '/onboarding' : '/login')
  }
  if (capability && !can(context.role, capability)) {
    redirect(`${homePathForRole(context.role)}?denied=1`)
  }
  return context
}

export class AuthorizationError extends Error {
  status: number
  constructor(message = 'You do not have permission to do that.', status = 403) {
    super(message)
    this.status = status
  }
}

/** Guard for server actions / route handlers: throws AuthorizationError. */
export async function authorize(capability: Capability): Promise<AppContext> {
  const context = await getContext()
  if (!context) throw new AuthorizationError('Please sign in to continue.', 401)
  if (!can(context.role, capability)) throw new AuthorizationError()
  return context
}

/** Returns the active outlet only if it belongs to the user — used for public-ish reads. */
export async function getRestaurantBySlug(slug: string): Promise<Restaurant | null> {
  const [row] = await db.select().from(restaurants).where(eq(restaurants.slug, slug)).limit(1)
  return row ?? null
}
