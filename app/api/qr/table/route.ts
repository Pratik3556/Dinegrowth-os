import { and, eq } from 'drizzle-orm'
import { headers } from 'next/headers'
import { db } from '@/lib/db'
import { restaurantTables } from '@/lib/db/schema'
import { getContext } from '@/lib/auth/context'
import { can } from '@/lib/permissions'
import { buildPosterSvg, generateQrSvg, resolveLogoDataUri, POSTER_TEMPLATES, type PosterTemplate, type QrDesignOptions } from '@/lib/qr'
import { getThemePreset, resolveBranding } from '@/lib/branding'
import { formatPhoneDisplay } from '@/lib/phone'
import { randomToken } from '@/lib/security'
import { resolveAppUrl } from '@/lib/urls'

export const dynamic = 'force-dynamic'

function makeCode(): string {
  return randomToken(6).toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 8) || `t${Date.now().toString(36).slice(-5)}`
}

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
  const withLogo = url.searchParams.get('logo') !== '0'
  const customPrimary = url.searchParams.get('primary') || undefined
  const customQrColor = url.searchParams.get('qrColor') || undefined
  const customPaper = url.searchParams.get('paper') || undefined

  const restaurant = context.restaurant

  // Collision-safe lookup/insert of persisted unique qrCode for /r/[slug]/dine-[code]
  let [tableRow] = await db
    .select({ qrCode: restaurantTables.qrCode })
    .from(restaurantTables)
    .where(and(eq(restaurantTables.restaurantId, restaurant.id), eq(restaurantTables.label, label)))
    .limit(1)

  if (!tableRow) {
    for (let attempt = 0; attempt < 3; attempt++) {
      const candidate = makeCode()
      try {
        await db
          .insert(restaurantTables)
          .values({
            restaurantId: restaurant.id,
            label,
            zone: 'Main Dining',
            seats: 4,
            qrCode: candidate,
          })
          .onConflictDoNothing()
      } catch {
        /* retry on rare code collision */
      }
      const [found] = await db
        .select({ qrCode: restaurantTables.qrCode })
        .from(restaurantTables)
        .where(and(eq(restaurantTables.restaurantId, restaurant.id), eq(restaurantTables.label, label)))
        .limit(1)
      if (found) {
        tableRow = found
        break
      }
    }
  }

  if (!tableRow) return new Response('Could not allocate table QR code.', { status: 500 })

  const appUrl = resolveAppUrl(await headers())
  const branding = resolveBranding(restaurant.branding)
  const theme = getThemePreset(branding.themeId)
  const savedDesign = (branding.qrDesign ?? {}) as QrDesignOptions
  const menuUrl = `${appUrl}/r/${restaurant.slug}`
  const target = `${menuUrl}/dine-${tableRow.qrCode}`
  const safeName = label.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'table'
  const effectiveShowLogo = url.searchParams.has('logo') ? withLogo : savedDesign.showLogo !== false
  const logoSource = effectiveShowLogo ? (savedDesign.logoUrl || restaurant.logoUrl) : null
  const logoDataUri = logoSource ? await resolveLogoDataUri(logoSource) : null
  const activeTemplate: PosterTemplate = url.searchParams.has('template')
    ? template
    : savedDesign.template && POSTER_TEMPLATES.some((t) => t.key === savedDesign.template)
      ? savedDesign.template
      : template

  if (kind === 'qr') {
    const svg = await generateQrSvg(target, customQrColor ?? savedDesign.qrColor ?? theme.ink, {
      lightColor: savedDesign.qrBgColor ?? '#ffffff',
      eyeColor: savedDesign.eyeColor,
      gradientColor: savedDesign.qrColor2,
      useGradient: savedDesign.qrGradient,
      dotStyle: savedDesign.dotStyle,
      eyeStyle: savedDesign.eyeStyle,
      errorLevel: savedDesign.errorLevel,
      logoDataUri,
      logoShape: savedDesign.logoShape ?? 'rounded',
      logoScale: savedDesign.logoScale,
      scanBrackets: savedDesign.scanBrackets,
    })
    return new Response(svg, {
      headers: {
        'Content-Type': 'image/svg+xml; charset=utf-8',
        'Content-Disposition': `${download ? 'attachment' : 'inline'}; filename="${restaurant.slug}-${safeName}-qr.svg"`,
        'Cache-Control': 'no-store',
      },
    })
  }

  const svg = await buildPosterSvg({
    template: activeTemplate,
    target,
    restaurantName: restaurant.name,
    place: [restaurant.locality, restaurant.city].filter(Boolean).join(', '),
    phone: formatPhoneDisplay(restaurant.phone),
    menuUrl,
    tableLabel: activeTemplate === 'takeaway_flyer' ? undefined : label,
    primaryColor: customPrimary ?? savedDesign.primaryColor ?? branding.primaryColor,
    paperColor: customPaper ?? savedDesign.paperColor ?? theme.paper,
    inkColor: savedDesign.inkColor ?? theme.ink,
    mutedColor: theme.muted,
    lineColor: theme.line,
    design: { ...savedDesign, showLogo: effectiveShowLogo, qrColor: customQrColor ?? savedDesign.qrColor },
    logoDataUri,
  })

  return new Response(svg, {
    headers: {
      'Content-Type': 'image/svg+xml; charset=utf-8',
      'Content-Disposition': `${download ? 'attachment' : 'inline'}; filename="${restaurant.slug}-${safeName}-${template}.svg"`,
      'Cache-Control': 'no-store',
    },
  })
}
