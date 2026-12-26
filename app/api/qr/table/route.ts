import { and, eq } from 'drizzle-orm'
import { headers } from 'next/headers'
import { db } from '@/lib/db'
import { restaurantTables } from '@/lib/db/schema'
import { getContext } from '@/lib/auth/context'
import { can } from '@/lib/permissions'
import { buildPosterSvg, generateQrSvg, POSTER_TEMPLATES, type PosterTemplate } from '@/lib/qr'
import { getThemePreset, resolveBranding } from '@/lib/branding'
import { formatPhoneDisplay } from '@/lib/phone'
import { randomToken } from '@/lib/security'
import { resolveAppUrl } from '@/lib/urls'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const context = await getContext()
  if (!context) return new Response('Unauthorized', { status: 401 })
  if (!can(context.role, 'links:write')) return new Response('Forbidden', { status: 403 })

  const url = new URL(request.url)
  const label = (url.searchParams.get('label') ?? 'T1').trim().slice(0, 24)
  const kind = url.searchParams.get('kind') === 'qr' ? 'qr' : 'poster'
  const templateRaw = url.searchParams.get('template') ?? 'table_tent'
  const template: PosterTemplate = POSTER_TEMPLATES.some((t) => t.key === templateRaw)
    ? (templateRaw as PosterTemplate)
    : 'table_tent'
  const download = url.searchParams.get('download') === '1'

  const restaurant = context.restaurant

  // Ensure table has a persisted unique qrCode for /r/[slug]/dine-[code]
  await db
    .insert(restaurantTables)
    .values({
      restaurantId: restaurant.id,
      label,
      zone: 'Main Dining',
      seats: 4,
      qrCode: randomToken(6).toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 8) || 'tbl1a2b',
    })
    .onConflictDoNothing()

  const [tableRow] = await db
    .select({ qrCode: restaurantTables.qrCode })
    .from(restaurantTables)
    .where(and(eq(restaurantTables.restaurantId, restaurant.id), eq(restaurantTables.label, label)))
    .limit(1)

  const appUrl = resolveAppUrl(await headers())
  const branding = resolveBranding(restaurant.branding)
  const theme = getThemePreset(branding.themeId)
  const menuUrl = `${appUrl}/r/${restaurant.slug}`
  const target = `${menuUrl}/dine-${tableRow!.qrCode}`
  const safeName = label.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'table'

  if (kind === 'qr') {
    const svg = await generateQrSvg(target, theme.ink)
    return new Response(svg, {
      headers: {
        'Content-Type': 'image/svg+xml; charset=utf-8',
        'Content-Disposition': `${download ? 'attachment' : 'inline'}; filename="${restaurant.slug}-${safeName}-qr.svg"`,
        'Cache-Control': 'no-store',
      },
    })
  }

  const svg = await buildPosterSvg({
    template,
    target,
    restaurantName: restaurant.name,
    place: [restaurant.locality, restaurant.city].filter(Boolean).join(', '),
    phone: formatPhoneDisplay(restaurant.phone),
    menuUrl,
    tableLabel: template === 'takeaway_flyer' ? undefined : label,
    primaryColor: branding.primaryColor,
    paperColor: theme.paper,
    inkColor: theme.ink,
    mutedColor: theme.muted,
    lineColor: theme.line,
  })

  return new Response(svg, {
    headers: {
      'Content-Type': 'image/svg+xml; charset=utf-8',
      'Content-Disposition': `${download ? 'attachment' : 'inline'}; filename="${restaurant.slug}-${safeName}-${template}.svg"`,
      'Cache-Control': 'no-store',
    },
  })
}
