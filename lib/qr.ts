import QRCode from 'qrcode'
import { escapeHtml } from '@/lib/security'
import { extractKeyFromMediaUrl, getMediaObject } from '@/lib/storage/r2'
import { POSTER_TEMPLATES, type PosterTemplate } from '@/lib/poster-meta'

export { POSTER_TEMPLATES, type PosterTemplate }

export type QrLogoShape = 'rounded' | 'circle' | 'square'
export type QrFrameStyle = 'card' | 'border' | 'banner' | 'minimal'

export type QrDesignOptions = {
  primaryColor?: string
  qrColor?: string
  qrBgColor?: string
  paperColor?: string
  inkColor?: string
  mutedColor?: string
  lineColor?: string
  headline?: string
  subheadline?: string
  ctaText?: string
  footerText?: string
  showLogo?: boolean
  logoUrl?: string
  logoShape?: QrLogoShape
  frameStyle?: QrFrameStyle
  showPhone?: boolean
  showUrl?: boolean
  showTableBadge?: boolean
}

const HEX_RE = /^#[0-9a-fA-F]{6}$/
export function safeHex(val: string | undefined, fallback: string): string {
  return val && HEX_RE.test(val) ? val : fallback
}

/**
 * Safely converts an uploaded R2 media URL (e.g. /api/media/...) or data URL
 * into an inline base64 data URI so logos always render inside standalone SVGs & ZIP exports
 * without broken relative paths or Cloudflare loopback requests.
 */
export async function resolveLogoDataUri(logoUrl: string | undefined | null): Promise<string | null> {
  if (!logoUrl) return null
  const trimmed = logoUrl.trim()
  if (!trimmed) return null
  if (trimmed.startsWith('data:image/')) return trimmed.slice(0, 400_000)

  const key = extractKeyFromMediaUrl(trimmed)
  if (key) {
    try {
      const obj = await getMediaObject(key)
      if (!obj || obj.data.byteLength > 2 * 1024 * 1024) return null
      const b64 = Buffer.from(obj.data).toString('base64')
      return `data:${obj.contentType};base64,${b64}`
    } catch {
      return null
    }
  }

  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const res = await fetch(trimmed, { signal: AbortSignal.timeout(4000) })
      if (!res.ok) return null
      const ct = res.headers.get('content-type') ?? 'image/png'
      if (!ct.startsWith('image/')) return null
      const buf = new Uint8Array(await res.arrayBuffer())
      if (buf.byteLength === 0 || buf.byteLength > 1.5 * 1024 * 1024) return null
      return `data:${ct};base64,${Buffer.from(buf).toString('base64')}`
    } catch {
      return null
    }
  }

  return null
}

function buildLogoOverlaySvg(
  x: number,
  y: number,
  qrSize: number,
  logoDataUri: string,
  shape: QrLogoShape,
  bgColor: string,
  clipId: string,
): string {
  const box = Math.round(qrSize * 0.23)
  const pad = Math.max(4, Math.round(box * 0.12))
  const bx = Math.round(x + (qrSize - box) / 2)
  const by = Math.round(y + (qrSize - box) / 2)
  const ix = bx + pad
  const iy = by + pad
  const imgSize = box - pad * 2
  const outerRx = shape === 'circle' ? Math.round(box / 2) : shape === 'square' ? 4 : Math.round(box * 0.2)
  const innerRx = shape === 'circle' ? Math.round(imgSize / 2) : shape === 'square' ? 2 : Math.round(imgSize * 0.16)

  return [
    `<defs><clipPath id="${clipId}"><rect x="${ix}" y="${iy}" width="${imgSize}" height="${imgSize}" rx="${innerRx}"/></clipPath></defs>`,
    `<rect x="${bx}" y="${by}" width="${box}" height="${box}" rx="${outerRx}" fill="${bgColor}" stroke="#e6dfd7" stroke-width="1.5"/>`,
    `<image href="${logoDataUri}" x="${ix}" y="${iy}" width="${imgSize}" height="${imgSize}" preserveAspectRatio="xMidYMid slice" clip-path="url(#${clipId})"/>`,
  ].join('')
}

export async function generateQrSvg(
  target: string,
  darkColor = '#241514',
  opts?: { lightColor?: string; logoDataUri?: string | null; logoShape?: QrLogoShape },
): Promise<string> {
  const dark = safeHex(darkColor, '#241514')
  const light = safeHex(opts?.lightColor, '#ffffff')
  const hasLogo = Boolean(opts?.logoDataUri)
  // Always upgrade to H (30% recovery) whenever a center logo covers part of the matrix!
  const rawSvg = await QRCode.toString(target, {
    type: 'svg',
    margin: 2,
    errorCorrectionLevel: hasLogo ? 'H' : 'M',
    color: { dark, light },
  })

  if (!hasLogo || !opts?.logoDataUri) return rawSvg

  const match = rawSvg.match(/viewBox="0 0 (\d+(?:\.\d+)?) (\d+(?:\.\d+)?)"/)
  const vbSize = match ? Number(match[1]) : 45
  const overlay = buildLogoOverlaySvg(
    0,
    0,
    vbSize,
    opts.logoDataUri,
    opts.logoShape ?? 'rounded',
    light,
    `dg-qr-clip-${Math.floor(Math.random() * 100000)}`,
  )
  return rawSvg.replace('</svg>', `${overlay}</svg>`)
}

export async function generateQrPng(
  target: string,
  width: number,
  darkColor = '#241514',
  lightColor = '#ffffff',
): Promise<Buffer> {
  return QRCode.toBuffer(target, {
    type: 'png',
    width,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: {
      dark: safeHex(darkColor, '#241514'),
      light: safeHex(lightColor, '#ffffff'),
    },
  })
}

function text(
  x: number,
  y: number,
  value: string,
  opts: {
    size: number
    weight?: number
    fill?: string
    anchor?: 'start' | 'middle' | 'end'
    spacing?: number
    upper?: boolean
  },
) {
  const anchor = opts.anchor ?? 'start'
  const content = opts.upper ? escapeHtml(value.toUpperCase()) : escapeHtml(value)
  return `<text x="${x}" y="${y}" font-family="Arial, Helvetica, sans-serif" font-size="${opts.size}" font-weight="${opts.weight ?? 400}" fill="${opts.fill ?? '#241514'}" text-anchor="${anchor}"${opts.spacing ? ` letter-spacing="${opts.spacing}"` : ''}>${content}</text>`
}

function qrPanel(
  qrSvg: string,
  x: number,
  y: number,
  size: number,
  lineColor: string,
  bgColor: string,
  frameStyle: QrFrameStyle,
  padding = 40,
) {
  const qrSize = size - padding * 2
  const embedded = qrSvg.replace(
    '<svg ',
    `<svg x="${x + padding}" y="${y + padding}" width="${qrSize}" height="${qrSize}" `,
  )
  const strokeW = frameStyle === 'border' ? 6 : frameStyle === 'minimal' ? 1 : 2
  const rx = frameStyle === 'minimal' ? 18 : 34
  return `<rect x="${x}" y="${y}" width="${size}" height="${size}" rx="${rx}" fill="${bgColor}" stroke="${lineColor}" stroke-width="${strokeW}"/>${embedded}`
}

export type PosterInput = {
  template: PosterTemplate
  target: string
  restaurantName: string
  place: string
  phone: string
  menuUrl: string
  tableLabel?: string
  primaryColor?: string
  paperColor?: string
  inkColor?: string
  mutedColor?: string
  lineColor?: string
  design?: QrDesignOptions
  logoDataUri?: string | null
}

export async function buildPosterSvg(input: PosterInput): Promise<string> {
  const d = input.design ?? {}
  const PAPER = safeHex(d.paperColor ?? input.paperColor, '#f8f6f2')
  const INK = safeHex(d.inkColor ?? input.inkColor, '#241514')
  const MUTED = safeHex(d.mutedColor ?? input.mutedColor, '#6f605b')
  const PRIMARY = safeHex(d.primaryColor ?? input.primaryColor, '#800e16')
  const QR_DARK = safeHex(d.qrColor ?? INK, '#241514')
  const QR_BG = safeHex(d.qrBgColor, '#ffffff')
  const LINE = safeHex(d.lineColor ?? input.lineColor, '#e6dfd7')
  const WHITE = '#ffffff'
  const frameStyle: QrFrameStyle = d.frameStyle ?? 'card'
  const showLogo = d.showLogo !== false
  const logoDataUri = showLogo ? (input.logoDataUri ?? null) : null
  const logoShape: QrLogoShape = d.logoShape ?? 'rounded'
  const showPhone = d.showPhone !== false
  const showUrl = d.showUrl !== false
  const showTableBadge = d.showTableBadge !== false

  const qrSvg = await generateQrSvg(input.target, QR_DARK, {
    lightColor: QR_BG,
    logoDataUri,
    logoShape,
  })

  const { template } = input
  const meta = POSTER_TEMPLATES.find((t) => t.key === template) ?? POSTER_TEMPLATES[0]!
  const W = meta.width
  const H = meta.height
  const parts: string[] = []

  parts.push(`<rect width="${W}" height="${H}" fill="${PAPER}"/>`)

  // Outer decorative frame styles
  if (frameStyle === 'border') {
    parts.push(`<rect x="24" y="24" width="${W - 48}" height="${H - 48}" rx="28" fill="none" stroke="${PRIMARY}" stroke-width="5"/>`)
    parts.push(`<rect x="36" y="36" width="${W - 72}" height="${H - 72}" rx="20" fill="none" stroke="${LINE}" stroke-width="2"/>`)
  }

  const headerLogo = logoDataUri
    ? `<defs><clipPath id="dg-hdr-logo"><rect x="64" y="54" width="44" height="44" rx="10"/></clipPath></defs><image href="${logoDataUri}" x="64" y="54" width="44" height="44" preserveAspectRatio="xMidYMid slice" clip-path="url(#dg-hdr-logo)"/>`
    : `<circle cx="76" cy="76" r="8" fill="${PRIMARY}"/>`
  const headerTextX = logoDataUri ? 120 : 96
  const headerLine = `${headerLogo}${text(headerTextX, 84, `${input.restaurantName}${input.place ? ` · ${input.place}` : ''}`, { size: 20, weight: 700, fill: frameStyle === 'banner' || template === 'takeaway_flyer' ? '#f3dadc' : MUTED, spacing: 1.8, upper: true })}`

  const tableBadge =
    showTableBadge && input.tableLabel
      ? `<rect x="${W - 220}" y="50" width="156" height="50" rx="25" fill="${frameStyle === 'banner' || template === 'takeaway_flyer' ? WHITE : INK}"/>${text(W - 142, 83, input.tableLabel, { size: 21, weight: 700, fill: frameStyle === 'banner' || template === 'takeaway_flyer' ? PRIMARY : WHITE, anchor: 'middle', spacing: 1.2, upper: true })}`
      : ''

  const cleanUrl = input.menuUrl.replace(/^https?:\/\//, '')

  if (template === 'takeaway_flyer' || frameStyle === 'banner') {
    const headline = d.headline?.trim() || (template === 'review_stand' ? 'Loved your meal?' : template === 'takeaway_flyer' ? 'Order direct & save.' : input.tableLabel ? `Table ${input.tableLabel}` : 'Today’s menu')
    const subheadline = d.subheadline?.trim() || (template === 'review_stand' ? 'Share it in one tap.' : template === 'takeaway_flyer' ? 'Skip aggregator markups. Order direct.' : 'Scan to browse menu & order.')
    const cta = d.ctaText?.trim() || (template === 'review_stand' ? 'Scan to rate your visit' : 'Scan with phone camera')
    const footer = d.footerText?.trim() || (showPhone ? `Call or WhatsApp ${input.phone}` : 'No app required')

    parts.push(`<rect width="${W}" height="312" fill="${PRIMARY}"/>`)
    parts.push(headerLine)
    parts.push(tableBadge)
    parts.push(text(64, 180, headline, { size: 68, weight: 700, fill: WHITE, spacing: -2.2 }))
    parts.push(text(66, 240, subheadline, { size: 25, fill: '#f3e1e3' }))
    parts.push(qrPanel(qrSvg, 145, 390, 510, frameStyle === 'border' ? PRIMARY : LINE, QR_BG, frameStyle))
    parts.push(`<rect x="210" y="948" width="380" height="58" rx="29" fill="${PRIMARY}"/>`)
    parts.push(text(400, 984, cta, { size: 21, weight: 700, fill: WHITE, anchor: 'middle' }))
    parts.push(text(400, 1060, footer, { size: 25, weight: 700, fill: INK, anchor: 'middle' }))
    if (showUrl) {
      parts.push(text(400, 1110, cleanUrl, { size: 17, fill: MUTED, anchor: 'middle' }))
    }
  } else if (template === 'review_stand') {
    const headline = d.headline?.trim() || 'Loved your meal?'
    const subheadline = d.subheadline?.trim() || 'Share it in one tap.'
    const cta = d.ctaText?.trim() || 'Scan to rate your visit'
    const footer = d.footerText?.trim() || 'Thank you for dining with us.'

    parts.push(headerLine)
    parts.push(tableBadge)
    parts.push(text(64, 200, headline, { size: 74, weight: 700, fill: INK, spacing: -2.5 }))
    parts.push(text(64, 272, subheadline, { size: 62, weight: 700, fill: PRIMARY, spacing: -2.2 }))
    parts.push(text(66, 338, 'Scan to rate your visit in 10 seconds — happy guests go straight to Google.', { size: 21, fill: MUTED }))
    parts.push(qrPanel(qrSvg, 155, 412, 490, frameStyle === 'border' ? PRIMARY : LINE, QR_BG, frameStyle))
    parts.push(`<rect x="210" y="944" width="380" height="60" rx="30" fill="${PRIMARY}"/>`)
    parts.push(text(400, 982, cta, { size: 22, weight: 700, fill: WHITE, anchor: 'middle' }))
    parts.push(text(400, 1054, footer, { size: 20, fill: MUTED, anchor: 'middle' }))
    if (showUrl) {
      parts.push(text(400, 1094, cleanUrl, { size: 16, fill: MUTED, anchor: 'middle' }))
    }
  } else {
    const headline = d.headline?.trim() || (input.tableLabel ? `Table ${input.tableLabel}` : 'Today’s menu,')
    const subheadline = d.subheadline?.trim() || (input.tableLabel ? 'Scan to order.' : 'in your pocket.')
    const cta = d.ctaText?.trim() || 'Scan with your phone camera'
    const footer = d.footerText?.trim() || 'Veg · Non-veg · Egg · Jain marked  ·  No app required'

    parts.push(headerLine)
    parts.push(tableBadge)
    parts.push(text(64, 198, headline, { size: 76, weight: 700, fill: INK, spacing: -2.6 }))
    parts.push(text(64, 274, subheadline, { size: 70, weight: 700, fill: PRIMARY, spacing: -2.4 }))
    parts.push(text(66, 332, 'Browse live prices, dietary marks & order right from your table.', { size: 23, fill: MUTED }))
    parts.push(qrPanel(qrSvg, 120, 390, 560, frameStyle === 'border' ? PRIMARY : LINE, QR_BG, frameStyle))
    parts.push(`<rect x="205" y="986" width="390" height="60" rx="30" fill="${PRIMARY}"/>`)
    parts.push(text(400, 1024, cta, { size: 21, weight: 700, fill: WHITE, anchor: 'middle' }))
    parts.push(text(400, 1088, footer, { size: 19, fill: MUTED, anchor: 'middle' }))
    if (showPhone) {
      parts.push(text(400, 1130, `${input.phone}${showUrl ? ` · ${cleanUrl}` : ''}`, { size: 16, fill: MUTED, anchor: 'middle' }))
    } else if (showUrl) {
      parts.push(text(400, 1130, cleanUrl, { size: 16, fill: MUTED, anchor: 'middle' }))
    }
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${escapeHtml(meta.label)} for ${escapeHtml(input.restaurantName)}">${parts.join('')}</svg>`
}
