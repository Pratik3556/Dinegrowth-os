import { NextResponse } from 'next/server'
import { eq, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { restaurants, trackingEvents, trackingLinks } from '@/lib/db/schema'
import { resolveAppUrl } from '@/lib/urls'

/** Short tracked link: records the click, then 302s to the public microsite with attribution. */
export async function GET(request: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params
  const appUrl = resolveAppUrl(request.headers)

  const [link] = await db
    .select({
      id: trackingLinks.id,
      restaurantId: trackingLinks.restaurantId,
      channel: trackingLinks.channel,
      destinationPath: trackingLinks.destinationPath,
      slug: restaurants.slug,
    })
    .from(trackingLinks)
    .innerJoin(restaurants, eq(restaurants.id, trackingLinks.restaurantId))
    .where(eq(trackingLinks.code, code))
    .limit(1)

  if (!link) {
    return NextResponse.redirect(`${appUrl}/`, { status: 302 })
  }

  try {
    await db
      .update(trackingLinks)
      .set({ clicks: sql`${trackingLinks.clicks} + 1` })
      .where(eq(trackingLinks.id, link.id))
    await db.insert(trackingEvents).values({
      restaurantId: link.restaurantId,
      trackingLinkId: link.id,
      type: 'click',
      metadata: { channel: link.channel, userAgent: request.headers.get('user-agent')?.slice(0, 160) ?? null },
    })
  } catch (error) {
    console.log('[v0] click tracking failed:', (error as Error).message)
  }

  const defaultDest =
    link.channel === 'table_tent' ? `/r/${link.slug}/dine` : `/r/${link.slug}`
  const destination =
    link.channel === 'table_tent'
      ? `/r/${link.slug}/dine`
      : link.destinationPath.startsWith('/')
        ? link.destinationPath
        : defaultDest
  const target = new URL(destination, appUrl)
  target.searchParams.set('lref', code)
  if (!target.searchParams.has('src')) target.searchParams.set('src', link.channel)

  return NextResponse.redirect(target.toString(), { status: 302 })
}
