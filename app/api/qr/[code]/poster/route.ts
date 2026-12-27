import { and, eq } from 'drizzle-orm'
import { headers } from 'next/headers'
import { db } from '@/lib/db'
import { trackingLinks } from '@/lib/db/schema'
import { getContext } from '@/lib/auth/context'
import { buildPosterSvg, resolveLogoDataUri, POSTER_TEMPLATES, type PosterTemplate } from '@/lib/qr'
import { getThemePreset, resolveBranding } from '@/lib/branding'
import { formatPhoneDisplay } from '@/lib/phone'
import { resolveAppUrl } from '@/lib/urls'

/** Print-ready branded poster (SVG) with the link's QR baked in. */
export async function GET(request: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params
  const context = await getContext()
  if (!context) return new Response('Unauthorized', { status: 401 })

  const [link] = await db
    .select({ code: trackingLinks.code })
    .from(trackingLinks)
    .where(and(eq(trackingLinks.code, code), eq(trackingLinks.restaurantId, context.restaurant.id)))
    .limit(1)
  if (!link) return new Response('Not found', { status: 404 })

  const url = new URL(request.url)
  const requested = url.searchParams.get('template') ?? 'table_tent'
  const template: PosterTemplate = POSTER_TEMPLATES.some((t) => t.key === requested)
    ? (requested as PosterTemplate)
    : 'table_tent'
  const download = url.searchParams.get('download') === '1'
  const withLogo = url.searchParams.get('logo') !== '0'

  const appUrl = resolveAppUrl(await headers())
  const restaurant = context.restaurant
  const branding = resolveBranding(restaurant.branding)
  const theme = getThemePreset(branding.themeId)
  const logoDataUri = withLogo ? await resolveLogoDataUri(restaurant.logoUrl) : null

  const svg = await buildPosterSvg({
    template,
    target: `${appUrl}/go/${link.code}`,
    restaurantName: restaurant.name,
    place: [restaurant.locality, restaurant.city].filter(Boolean).join(', '),
    phone: formatPhoneDisplay(restaurant.phone),
    menuUrl: `${appUrl}/r/${restaurant.slug}`,
    tableLabel: url.searchParams.get('table')?.slice(0, 20) || undefined,
    primaryColor: branding.primaryColor,
    paperColor: theme.paper,
    inkColor: theme.ink,
    mutedColor: theme.muted,
    lineColor: theme.line,
    design: { showLogo: withLogo },
    logoDataUri,
  })

  return new Response(svg, {
    headers: {
      'content-type': 'image/svg+xml; charset=utf-8',
      'content-disposition': `${download ? 'attachment' : 'inline'}; filename="${link.code}-${template}.svg"`,
      'cache-control': 'no-store',
    },
  })
}
