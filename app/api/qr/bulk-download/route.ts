import { eq } from 'drizzle-orm'
import { headers } from 'next/headers'
import { db } from '@/lib/db'
import { restaurants } from '@/lib/db/schema'
import { buildBulkQrZip, verifyBulkQrToken } from '@/lib/qr-bulk'
import { resolveAppUrl } from '@/lib/urls'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const url = new URL(request.url)
  const token = url.searchParams.get('token') ?? ''
  const payload = verifyBulkQrToken(token)
  if (!payload) {
    return new Response('This QR download link is invalid or has expired.', { status: 400 })
  }

  const [restaurant] = await db
    .select()
    .from(restaurants)
    .where(eq(restaurants.id, payload.restaurantId))
    .limit(1)
  if (!restaurant) return new Response('Restaurant not found.', { status: 404 })

  const appUrl = resolveAppUrl(await headers())
  const zipBytes = await buildBulkQrZip({
    restaurant,
    appUrl,
    tables: payload.tables,
    zone: payload.zone,
    template: payload.template,
    includePosters: payload.includePosters,
    design: payload.design,
  })

  return new Response(new Uint8Array(zipBytes), {
    status: 200,
    headers: {
      'Content-Type': 'application/zip',
      'Content-Disposition': `attachment; filename="${restaurant.slug}-qr-pack-${payload.tables.length}.zip"`,
      'Cache-Control': 'no-store',
    },
  })
}
