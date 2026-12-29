import { headers } from 'next/headers'
import { getContext } from '@/lib/auth/context'
import { can } from '@/lib/permissions'
import {
  buildPosterSvg,
  generateQrSvg,
  resolveLogoDataUri,
  POSTER_TEMPLATES,
  type PosterTemplate,
  type QrDesignOptions,
} from '@/lib/qr'
import { getThemePreset, resolveBranding } from '@/lib/branding'
import { formatPhoneDisplay } from '@/lib/phone'
import { resolveAppUrl } from '@/lib/urls'

export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  const context = await getContext()
  if (!context) return new Response('Unauthorized', { status: 401 })
  if (!can(context.role, 'links:write')) return new Response('Forbidden', { status: 403 })

  let body: {
    target?: string
    kind?: 'poster' | 'qr'
    template?: string
    tableLabel?: string
    download?: boolean
    filename?: string
    design?: QrDesignOptions
  }

  try {
    body = (await request.json()) as typeof body
  } catch {
    return new Response('Invalid JSON', { status: 400 })
  }

  const appUrl = resolveAppUrl(await headers())
  const restaurant = context.restaurant
  const defaultTarget = `${appUrl}/r/${restaurant.slug}/dine`
  const rawTarget = (body.target ?? '').trim()
  const target =
    /^https?:\/\//i.test(rawTarget) ? rawTarget.slice(0, 500) : defaultTarget

  const template: PosterTemplate = POSTER_TEMPLATES.some((t) => t.key === body.template)
    ? (body.template as PosterTemplate)
    : 'table_tent'

  const branding = resolveBranding(restaurant.branding)
  const theme = getThemePreset(branding.themeId)
  const design = body.design ?? {}
  const showLogo = design.showLogo !== false
  const logoSource = showLogo ? (design.logoUrl || restaurant.logoUrl) : null
  const logoDataUri = logoSource ? await resolveLogoDataUri(logoSource) : null

  const safeFile = (body.filename ?? `${restaurant.slug}-${template}`).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 60) || 'dinegrowth-qr'

  if (body.kind === 'qr') {
    const svg = await generateQrSvg(target, design.qrColor ?? theme.ink, {
      lightColor: design.qrBgColor ?? '#ffffff',
      eyeColor: design.eyeColor,
      gradientColor: design.qrColor2,
      useGradient: design.qrGradient,
      dotStyle: design.dotStyle,
      eyeStyle: design.eyeStyle,
      errorLevel: design.errorLevel,
      logoDataUri,
      logoShape: design.logoShape ?? 'rounded',
      logoScale: design.logoScale,
      scanBrackets: design.scanBrackets,
    })
    return new Response(svg, {
      headers: {
        'Content-Type': 'image/svg+xml; charset=utf-8',
        'Content-Disposition': `${body.download ? 'attachment' : 'inline'}; filename="${safeFile}.svg"`,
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
    menuUrl: `${appUrl}/r/${restaurant.slug}`,
    tableLabel: body.tableLabel?.trim().slice(0, 24) || undefined,
    primaryColor: design.primaryColor ?? branding.primaryColor,
    paperColor: design.paperColor ?? theme.paper,
    inkColor: design.inkColor ?? theme.ink,
    mutedColor: theme.muted,
    lineColor: theme.line,
    design,
    logoDataUri,
  })

  return new Response(svg, {
    headers: {
      'Content-Type': 'image/svg+xml; charset=utf-8',
      'Content-Disposition': `${body.download ? 'attachment' : 'inline'}; filename="${safeFile}.svg"`,
      'Cache-Control': 'no-store',
    },
  })
}
