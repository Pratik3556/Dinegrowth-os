import { createHmac } from 'node:crypto'
import { strToU8, zipSync } from 'fflate'
import { safeEqual } from '@/lib/security'
import {
  buildPosterSvg,
  generateQrSvg,
  resolveLogoDataUri,
  type PosterTemplate,
  type QrDesignOptions,
} from '@/lib/qr'
import { formatPhoneDisplay } from '@/lib/phone'
import { getThemePreset, resolveBranding } from '@/lib/branding'
import type { Restaurant } from '@/lib/db/schema'

export type BulkQrTableEntry = { label: string; qrCode: string }

export type BulkQrPayload = {
  restaurantId: string
  tables: BulkQrTableEntry[]
  zone: string
  template: PosterTemplate
  includePosters: boolean
  design?: QrDesignOptions
  exp: number
}

function signingSecret(): string {
  return process.env.SESSION_SECRET || process.env.CRON_SECRET || 'local-dev-qr-secret'
}

export function signBulkQrToken(payload: BulkQrPayload): string {
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url')
  const sig = createHmac('sha256', signingSecret()).update(body).digest('base64url')
  return `${body}.${sig}`
}

export function verifyBulkQrToken(token: string): BulkQrPayload | null {
  const parts = token.split('.')
  if (parts.length !== 2) return null
  const [body, sig] = parts as [string, string]
  const expected = createHmac('sha256', signingSecret()).update(body).digest('base64url')
  if (!safeEqual(sig, expected)) return null
  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as BulkQrPayload
    if (!parsed.restaurantId || !Array.isArray(parsed.tables) || Date.now() > parsed.exp) return null
    return parsed
  } catch {
    return null
  }
}

export function expandTableLabels(input: {
  mode: 'range' | 'list'
  prefix?: string
  start?: number
  end?: number
  customList?: string
}): string[] {
  if (input.mode === 'list') {
    const raw = (input.customList ?? '')
      .split(/[\n,;]+/)
      .map((s) => s.trim().slice(0, 24))
      .filter(Boolean)
    return Array.from(new Set(raw)).slice(0, 100)
  }

  const prefix = (input.prefix ?? 'T').trim().slice(0, 12)
  const start = Math.max(1, Math.min(500, Math.floor(input.start ?? 1)))
  const end = Math.max(start, Math.min(start + 99, Math.floor(input.end ?? start)))
  const out: string[] = []
  for (let i = start; i <= end; i++) {
    out.push(`${prefix}${i}`)
  }
  return out
}

function safeFileSlug(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') || 'table'
}

/** Builds a print-ready ZIP archive in memory (zero R2 storage used) with full custom QR branding & logo. */
export async function buildBulkQrZip(input: {
  restaurant: Restaurant
  appUrl: string
  tables: BulkQrTableEntry[]
  zone: string
  template: PosterTemplate
  includePosters: boolean
  design?: QrDesignOptions
}): Promise<Uint8Array> {
  const branding = resolveBranding(input.restaurant.branding)
  const theme = getThemePreset(branding.themeId)
  const place = [input.restaurant.locality, input.restaurant.city].filter(Boolean).join(', ')
  const phone = formatPhoneDisplay(input.restaurant.phone)
  const menuUrl = `${input.appUrl}/r/${input.restaurant.slug}`

  const design = input.design ?? {}
  const showLogo = design.showLogo !== false
  const logoSource = showLogo ? (design.logoUrl || input.restaurant.logoUrl) : null
  const logoDataUri = logoSource ? await resolveLogoDataUri(logoSource) : null

  const files: Record<string, Uint8Array> = {}
  const manifestLines: string[] = ['Table Label,Zone,Unique Code,Target URL']

  for (const tbl of input.tables) {
    const target = `${menuUrl}/dine-${tbl.qrCode}`
    const fileSlug = safeFileSlug(tbl.label)
    manifestLines.push(
      `"${tbl.label.replace(/"/g, '""')}","${input.zone.replace(/"/g, '""')}","${tbl.qrCode}","${target}"`,
    )

    const qrSvg = await generateQrSvg(target, design.qrColor ?? theme.ink, {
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
    files[`qr-svg/${fileSlug}.svg`] = strToU8(qrSvg)

    if (input.includePosters) {
      const posterSvg = await buildPosterSvg({
        template: input.template,
        target,
        restaurantName: input.restaurant.name,
        place,
        phone,
        menuUrl,
        tableLabel: input.template === 'takeaway_flyer' ? undefined : tbl.label,
        primaryColor: design.primaryColor ?? branding.primaryColor,
        paperColor: design.paperColor ?? theme.paper,
        inkColor: design.inkColor ?? theme.ink,
        mutedColor: theme.muted,
        lineColor: theme.line,
        design,
        logoDataUri,
      })
      files[`posters/${fileSlug}-${input.template}.svg`] = strToU8(posterSvg)
    }
  }

  files['manifest.csv'] = strToU8(manifestLines.join('\n'))
  return zipSync(files, { level: 6 })
}
