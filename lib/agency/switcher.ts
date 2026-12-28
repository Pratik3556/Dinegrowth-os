import { asc } from 'drizzle-orm'
import { db } from '@/lib/db'
import { restaurants, type AccountStatus } from '@/lib/db/schema'

export type SwitcherAccount = {
  id: string
  name: string
  slug: string
  city: string
  locality: string | null
  logoUrl: string | null
  accountStatus: AccountStatus
}

export async function listSwitcherAccounts(): Promise<SwitcherAccount[]> {
  const rows = await db
    .select({
      id: restaurants.id,
      name: restaurants.name,
      slug: restaurants.slug,
      city: restaurants.city,
      locality: restaurants.locality,
      logoUrl: restaurants.logoUrl,
      accountStatus: restaurants.accountStatus,
    })
    .from(restaurants)
    .orderBy(asc(restaurants.name))

  return rows
}
