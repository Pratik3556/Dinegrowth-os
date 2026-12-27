import { and, eq } from 'drizzle-orm'
import { headers } from 'next/headers'
import { db } from '@/lib/db'
import { trackingLinks } from '@/lib/db/schema'
import { getContext } from '@/lib/auth/context'
import { generateQrPng, generateQrSvg, resolveLogoDataUri } from '@/lib/qr'
import { getThemePreset, resolveBranding } from '@/lib/branding'
import { resolveAppUrl } from '@/lib/urls'

/** Plain print-ready QR for the active outlet's tracked link. */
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
  const format = url.searchParams.get('format') === 'svg' ? 'svg' : 'png'
  const download = url.searchParams.get('download') === '1'
  const withLogo = url.searchParams.get('logo') !== '0'
  const size = Math.min(2048, Math.max(256, Number(url.searchParams.get('size') ?? '1024') || 1024))
  const target = `${resolveAppUrl(await headers())}/go/${link.code}`
  const branding = resolveBranding(context.restaurant.branding)
  const theme = getThemePreset(branding.themeId)
  const color = url.searchParams.get('color') || theme.ink

  const disposition = `${download ? 'attachment' : 'inline'}; filename="dinegrowth-${link.code}.${format}"`

  if (format === 'svg') {
    const logoDataUri = withLogo ? await resolveLogoDataUri(context.restaurant.logoUrl) : null
    const svg = await generateQrSvg(target, color, { logoDataUri })
    return new Response(svg, {
      headers: {
        'content-type': 'image/svg+xml; charset=utf-8',
        'content-disposition': disposition,
        'cache-control': 'no-store',
      },
    })
  }

  const png = await generateQrPng(target, size, color)
  return new Response(new Uint8Array(png), {
    headers: {
      'content-type': 'image/png',
      'content-disposition': disposition,
      'cache-control': 'no-store',
    },
  })
}
