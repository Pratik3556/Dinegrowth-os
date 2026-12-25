import type { MetadataRoute } from 'next'
import { eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { restaurants } from '@/lib/db/schema'

const base = (process.env.NEXT_PUBLIC_APP_URL ?? 'https://app.dinegrowth.in').replace(/\/$/, '')

export const dynamic = 'force-dynamic'

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const entries: MetadataRoute.Sitemap = [
    { url: `${base}/`, changeFrequency: 'weekly', priority: 1 },
  ]

  try {
    const rows = await db
      .select({ slug: restaurants.slug, updatedAt: restaurants.updatedAt })
      .from(restaurants)
      .where(eq(restaurants.isAcceptingBookings, true))

    for (const row of rows) {
      entries.push({
        url: `${base}/r/${row.slug}`,
        lastModified: row.updatedAt,
        changeFrequency: 'daily',
        priority: 0.8,
      })
    }
  } catch (error) {
    console.log('[v0] sitemap lookup failed:', (error as Error).message)
  }

  return entries
}
