import QRCode from 'qrcode'
import { escapeHtml } from '@/lib/security'
import { extractKeyFromMediaUrl, getMediaObject } from '@/lib/storage/r2'
import { POSTER_TEMPLATES, type PosterTemplate } from '@/lib/poster-meta'

export { POSTER_TEMPLATES, type PosterTemplate }

export type QrLogoShape = 'rounded' | 'circle' | 'square'
export type QrFrameStyle = 'card' | 'border' | 'banner' | 'minimal' | 'brackets'
export type QrDotStyle = 'square' | 'rounded' | 'dots' | 'diamond' | 'classy'
export type QrEyeStyle = 'square' | 'rounded' | 'circle'
export type PosterFontStyle = 'sans' | 'serif' | 'mono'

export type QrDesignOptions = {
  primaryColor?: string
  qrColor?: string
  qrColor2?: string
  qrGradient?: boolean
  eyeColor?: string
  qrBgColor?: string
  paperColor?: string
  inkColor?: string
  mutedColor?: string
  lineColor?: string
  dotStyle?: QrDotStyle
  eyeStyle?: QrEyeStyle
  errorLevel?: 'M' | 'Q' | 'H'
  logoScale?: number
  scanBrackets?: boolean
  cardShadow?: boolean
  fontStyle?: PosterFontStyle
  headline?: string
  subheadline?: string
  ctaText?: string
  footerText?: string
  wifiName?: string
  wifiPassword?: string
  instagramHandle?: string
  showLogo?: boolean
  logoUrl?: string
  logoShape?: QrLogoShape
  frameStyle?: QrFrameStyle
  showPhone?: boolean
  showUrl?: boolean
  showTableBadge?: boolean
  showStars?: boolean
}

const HEX_RE = /^#[0-9a-fA-F]{6}$/
export function safeHex(val: string | undefined, fallback: string): string {
  return val && HEX_RE.test(val) ? val : fallback
}

function fontStack(style: PosterFontStyle | undefined): string {
  if (style === 'serif') return 'Georgia, "Times New Roman", serif'
  if (style === 'mono') return '"Courier New", ui-monospace, monospace'
  return 'Arial, Helvetica, sans-serif'
}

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

function isFinderModule(r: number, c: number, size: number): boolean {
  const inTopLeft = r < 7 && c < 7
  const inTopRight = r < 7 && c >= size - 7
  const inBottomLeft = r >= size - 7 && c < 7
  return inTopLeft || inTopRight || inBottomLeft
}

function renderFinderEye(x: number, y: number, eyeStyle: QrEyeStyle, fill: string): string {
  if (eyeStyle === 'circle') {
    return [
      `<circle cx="${x + 3.5}" cy="${y + 3.5}" r="3" fill="none" stroke="${fill}" stroke-width="1"/>`,
      `<circle cx="${x + 3.5}" cy="${y + 3.5}" r="1.5" fill="${fill}"/>`,
    ].join('')
  }
  if (eyeStyle === 'rounded') {
    return [
      `<rect x="${x + 0.5}" y="${y + 0.5}" width="6" height="6" rx="1.6" fill="none" stroke="${fill}" stroke-width="1"/>`,
      `<rect x="${x + 2}" y="${y + 2}" width="3" height="3" rx="0.8" fill="${fill}"/>`,
    ].join('')
  }
  return [
    `<rect x="${x + 0.5}" y="${y + 0.5}" width="6" height="6" fill="none" stroke="${fill}" stroke-width="1"/>`,
    `<rect x="${x + 2}" y="${y + 2}" width="3" height="3" fill="${fill}"/>`,
  ].join('')
}

function buildLogoOverlaySvg(
  vbSize: number,
  logoDataUri: string,
  shape: QrLogoShape,
  bgColor: string,
  scaleRatio: number,
  clipId: string,
): string {
  const safeScale = Math.max(0.14, Math.min(0.28, scaleRatio))
  const box = vbSize * safeScale
  const pad = box * 0.13
  const bx = (vbSize - box) / 2
  const by = (vbSize - box) / 2
  const ix = bx + pad
  const iy = by + pad
  const imgSize = box - pad * 2
  const outerRx = shape === 'circle' ? box / 2 : shape === 'square' ? 0.4 : box * 0.22
  const innerRx = shape === 'circle' ? imgSize / 2 : shape === 'square' ? 0.2 : imgSize * 0.18

  return [
    `<clipPath id="${clipId}"><rect x="${ix.toFixed(2)}" y="${iy.toFixed(2)}" width="${imgSize.toFixed(2)}" height="${imgSize.toFixed(2)}" rx="${innerRx.toFixed(2)}"/></clipPath>`,
    `<rect x="${bx.toFixed(2)}" y="${by.toFixed(2)}" width="${box.toFixed(2)}" height="${box.toFixed(2)}" rx="${outerRx.toFixed(2)}" fill="${bgColor}" stroke="rgba(0,0,0,0.08)" stroke-width="0.25"/>`,
    `<image href="${logoDataUri}" x="${ix.toFixed(2)}" y="${iy.toFixed(2)}" width="${imgSize.toFixed(2)}" height="${imgSize.toFixed(2)}" preserveAspectRatio="xMidYMid slice" clip-path="url(#${clipId})"/>`,
  ].join('')
}

export async function generateQrSvg(
  target: string,
  darkColor = '#241514',
  opts?: {
    lightColor?: string
    eyeColor?: string
    gradientColor?: string
    useGradient?: boolean
    dotStyle?: QrDotStyle
    eyeStyle?: QrEyeStyle
    errorLevel?: 'M' | 'Q' | 'H'
    logoDataUri?: string | null
    logoShape?: QrLogoShape
    logoScale?: number
    scanBrackets?: boolean
  },
): Promise<string> {
  const dark = safeHex(darkColor, '#241514')
  const light = safeHex(opts?.lightColor, '#ffffff')
  const eyeFill = safeHex(opts?.eyeColor, dark)
  const useGrad = Boolean(opts?.useGradient && opts?.gradientColor)
  const gradEnd = safeHex(opts?.gradientColor, dark)
  const dotStyle: QrDotStyle = opts?.dotStyle ?? 'square'
  const eyeStyle: QrEyeStyle = opts?.eyeStyle ?? 'square'
  const hasLogo = Boolean(opts?.logoDataUri)
  const ecc: 'M' | 'Q' | 'H' = hasLogo ? 'H' : (opts?.errorLevel ?? 'M')

  const qr = QRCode.create(target, { errorCorrectionLevel: ecc })
  const count = qr.modules.size
  const data = qr.modules.data
  const margin = 2
  const vb = count + margin * 2
  const uid = Math.floor(Math.random() * 1_000_000).toString(36)
  const gradId = `dg-qrg-${uid}`
  const dotFill = useGrad ? `url(#${gradId})` : dark

  const defs: string[] = []
  if (useGrad) {
    defs.push(
      `<linearGradient id="${gradId}" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="${dark}"/><stop offset="100%" stop-color="${gradEnd}"/></linearGradient>`,
    )
  }

  const shapes: string[] = []
  for (let r = 0; r < count; r++) {
    for (let c = 0; c < count; c++) {
      if (!data[r * count + c]) continue
      if (isFinderModule(r, c, count)) continue
      const x = c + margin
      const y = r + margin
      if (dotStyle === 'dots') {
        shapes.push(`<circle cx="${(x + 0.5).toFixed(2)}" cy="${(y + 0.5).toFixed(2)}" r="0.44"/>`)
      } else if (dotStyle === 'rounded') {
        shapes.push(`<rect x="${(x + 0.06).toFixed(2)}" y="${(y + 0.06).toFixed(2)}" width="0.88" height="0.88" rx="0.28"/>`)
      } else if (dotStyle === 'diamond') {
        shapes.push(`<polygon points="${x + 0.5},${y + 0.05} ${x + 0.95},${y + 0.5} ${x + 0.5},${y + 0.95} ${x + 0.05},${y + 0.5}"/>`)
      } else if (dotStyle === 'classy') {
        shapes.push(`<rect x="${x}" y="${y}" width="1.01" height="1.01" rx="0.35"/>`)
      } else {
        shapes.push(`<rect x="${x}" y="${y}" width="1.01" height="1.01"/>`)
      }
    }
  }

  const eyes = [
    renderFinderEye(margin, margin, eyeStyle, eyeFill),
    renderFinderEye(margin + count - 7, margin, eyeStyle, eyeFill),
    renderFinderEye(margin, margin + count - 7, eyeStyle, eyeFill),
  ].join('')

  const brackets = opts?.scanBrackets
    ? [
        `<path d="M 0.6 5.2 L 0.6 0.6 L 5.2 0.6" fill="none" stroke="${eyeFill}" stroke-width="0.65" stroke-linecap="round"/>`,
        `<path d="M ${vb - 5.2} 0.6 L ${vb - 0.6} 0.6 L ${vb - 0.6} 5.2" fill="none" stroke="${eyeFill}" stroke-width="0.65" stroke-linecap="round"/>`,
        `<path d="M 0.6 ${vb - 5.2} L 0.6 ${vb - 0.6} L 5.2 ${vb - 0.6}" fill="none" stroke="${eyeFill}" stroke-width="0.65" stroke-linecap="round"/>`,
        `<path d="M ${vb - 5.2} ${vb - 0.6} L ${vb - 0.6} ${vb - 0.6} L ${vb - 0.6} ${vb - 5.2}" fill="none" stroke="${eyeFill}" stroke-width="0.65" stroke-linecap="round"/>`,
      ].join('')
    : ''

  let logoSvg = ''
  if (hasLogo && opts?.logoDataUri) {
    logoSvg = buildLogoOverlaySvg(
      vb,
      opts.logoDataUri,
      opts.logoShape ?? 'rounded',
      light,
      opts.logoScale ?? 0.22,
      `dg-qrclip-${uid}`,
    )
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${vb} ${vb}" shape-rendering="geometricPrecision">${defs.length ? `<defs>${defs.join('')}</defs>` : ''}<rect width="${vb}" height="${vb}" fill="${light}"/><g fill="${dotFill}">${shapes.join('')}</g>${eyes}${brackets}${logoSvg}</svg>`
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

function textEl(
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
    family?: string
  },
) {
  const anchor = opts.anchor ?? 'start'
  const content = opts.upper ? escapeHtml(value.toUpperCase()) : escapeHtml(value)
  const family = opts.family ?? 'Arial, Helvetica, sans-serif'
  return `<text x="${x}" y="${y}" font-family="${family}" font-size="${opts.size}" font-weight="${opts.weight ?? 400}" fill="${opts.fill ?? '#241514'}" text-anchor="${anchor}"${opts.spacing ? ` letter-spacing="${opts.spacing}"` : ''}>${content}</text>`
}

function fiveStarsSvg(cx: number, y: number, color: string): string {
  const stars: string[] = []
  for (let i = 0; i < 5; i++) {
    const sx = cx - 80 + i * 40
    stars.push(
      `<polygon transform="translate(${sx},${y}) scale(1.15)" points="0,-12 3.5,-4 12,-3.5 5.5,2.5 7.5,11 0,6.5 -7.5,11 -5.5,2.5 -12,-3.5 -3.5,-4" fill="${color}"/>`,
    )
  }
  return stars.join('')
}

function qrPanel(
  qrSvg: string,
  x: number,
  y: number,
  size: number,
  lineColor: string,
  bgColor: string,
  frameStyle: QrFrameStyle,
  shadow: boolean,
  padding = 38,
) {
  const qrSize = size - padding * 2
  const embedded = qrSvg.replace(
    '<svg ',
    `<svg x="${x + padding}" y="${y + padding}" width="${qrSize}" height="${qrSize}" `,
  )
  const strokeW = frameStyle === 'border' ? 6 : frameStyle === 'minimal' ? 1.5 : 2
  const rx = frameStyle === 'minimal' ? 18 : 34
  const filterDef = shadow
    ? `<defs><filter id="dg-sh-${x}-${y}" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="18" stdDeviation="20" flood-color="#000000" flood-opacity="0.14"/></filter></defs>`
    : ''
  const filterAttr = shadow ? ` filter="url(#dg-sh-${x}-${y})"` : ''
  const cornerMarks =
    frameStyle === 'brackets'
      ? [
          `<path d="M ${x - 8} ${y + 38} L ${x - 8} ${y - 8} L ${x + 38} ${y - 8}" fill="none" stroke="${lineColor}" stroke-width="5" stroke-linecap="round"/>`,
          `<path d="M ${x + size - 38} ${y - 8} L ${x + size + 8} ${y - 8} L ${x + size + 8} ${y + 38}" fill="none" stroke="${lineColor}" stroke-width="5" stroke-linecap="round"/>`,
          `<path d="M ${x - 8} ${y + size - 38} L ${x - 8} ${y + size + 8} L ${x + 38} ${y + size + 8}" fill="none" stroke="${lineColor}" stroke-width="5" stroke-linecap="round"/>`,
          `<path d="M ${x + size - 38} ${y + size + 8} L ${x + size + 8} ${y + size + 8} L ${x + size + 8} ${y + size - 38}" fill="none" stroke="${lineColor}" stroke-width="5" stroke-linecap="round"/>`,
        ].join('')
      : ''
  return `${filterDef}<rect x="${x}" y="${y}" width="${size}" height="${size}" rx="${rx}" fill="${bgColor}" stroke="${lineColor}" stroke-width="${strokeW}"${filterAttr}/>${cornerMarks}${embedded}`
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
  const isDark = input.template === 'obsidian_luxe'
  const PAPER = isDark ? '#0e1014' : safeHex(d.paperColor ?? input.paperColor, '#f8f6f2')
  const INK = isDark ? '#f8f6f2' : safeHex(d.inkColor ?? input.inkColor, '#241514')
  const MUTED = isDark ? '#9ea3b0' : safeHex(d.mutedColor ?? input.mutedColor, '#6f605b')
  const PRIMARY = safeHex(d.primaryColor ?? input.primaryColor, isDark ? '#d4af37' : '#800e16')
  const QR_DARK = safeHex(d.qrColor ?? (isDark ? '#111318' : INK), '#241514')
  const QR_BG = safeHex(d.qrBgColor, '#ffffff')
  const LINE = isDark ? '#2b303c' : safeHex(d.lineColor ?? input.lineColor, '#e6dfd7')
  const WHITE = '#ffffff'
  const frameStyle: QrFrameStyle = d.frameStyle ?? (input.template === 'acrylic_minimal' ? 'brackets' : 'card')
  const showLogo = d.showLogo !== false
  const logoDataUri = showLogo ? (input.logoDataUri ?? null) : null
  const logoShape: QrLogoShape = d.logoShape ?? 'rounded'
  const showPhone = d.showPhone !== false
  const showUrl = d.showUrl !== false
  const showTableBadge = d.showTableBadge !== false
  const showShadow = d.cardShadow !== false
  const family = fontStack(d.fontStyle)
  const sans = fontStack('sans')

  const qrSvg = await generateQrSvg(input.target, QR_DARK, {
    lightColor: QR_BG,
    eyeColor: d.eyeColor,
    gradientColor: d.qrColor2,
    useGradient: d.qrGradient,
    dotStyle: d.dotStyle,
    eyeStyle: d.eyeStyle,
    errorLevel: d.errorLevel,
    logoDataUri,
    logoShape,
    logoScale: d.logoScale,
    scanBrackets: d.scanBrackets,
  })

  const { template } = input
  const meta = POSTER_TEMPLATES.find((t) => t.key === template) ?? POSTER_TEMPLATES[0]!
  const W = meta.width
  const H = meta.height
  const parts: string[] = []
  const cleanUrl = input.menuUrl.replace(/^https?:\/\//, '')
  const isBannerHeader = template === 'takeaway_flyer' || template === 'modern_split' || frameStyle === 'banner'

  parts.push(`<rect width="${W}" height="${H}" fill="${PAPER}"/>`)

  if (frameStyle === 'border' || isDark) {
    parts.push(`<rect x="24" y="24" width="${W - 48}" height="${H - 48}" rx="28" fill="none" stroke="${PRIMARY}" stroke-width="${isDark ? 2.5 : 5}" stroke-opacity="${isDark ? 0.65 : 1}"/>`)
    parts.push(`<rect x="36" y="36" width="${W - 72}" height="${H - 72}" rx="20" fill="none" stroke="${LINE}" stroke-width="1.5"/>`)
  }

  const headerLogo = logoDataUri
    ? `<defs><clipPath id="dg-hdr-logo"><rect x="64" y="54" width="44" height="44" rx="10"/></clipPath></defs><image href="${logoDataUri}" x="64" y="54" width="44" height="44" preserveAspectRatio="xMidYMid slice" clip-path="url(#dg-hdr-logo)"/>`
    : `<circle cx="76" cy="76" r="8" fill="${PRIMARY}"/>`
  const headerTextX = logoDataUri ? 120 : 96
  const headerFill = isBannerHeader ? '#f3e3e4' : MUTED
  const headerLine = `${headerLogo}${textEl(headerTextX, 84, `${input.restaurantName}${input.place ? ` · ${input.place}` : ''}`, { size: 19, weight: 700, fill: headerFill, spacing: 1.8, upper: true, family: sans })}`

  const tableBadge =
    showTableBadge && input.tableLabel
      ? `<rect x="${W - 220}" y="50" width="156" height="48" rx="24" fill="${isBannerHeader ? WHITE : isDark ? PRIMARY : INK}"/>${textEl(W - 142, 81, input.tableLabel, { size: 20, weight: 700, fill: isBannerHeader ? PRIMARY : isDark ? '#0e1014' : WHITE, anchor: 'middle', spacing: 1.2, upper: true, family: sans })}`
      : ''

  // Extra utility chips (Wi-Fi / Instagram)
  const extraParts: string[] = []
  if (d.wifiName?.trim()) {
    extraParts.push(`Wi-Fi: ${d.wifiName.trim()}${d.wifiPassword?.trim() ? `  ·  Pass: ${d.wifiPassword.trim()}` : ''}`)
  }
  if (d.instagramHandle?.trim()) {
    extraParts.push(d.instagramHandle.trim().startsWith('@') ? d.instagramHandle.trim() : `@${d.instagramHandle.trim()}`)
  }
  const extraLine = extraParts.join('   •   ')

  if (template === 'obsidian_luxe') {
    const headline = d.headline?.trim() || (input.tableLabel ? `Table ${input.tableLabel}` : input.restaurantName)
    const subheadline = d.subheadline?.trim() || 'Scan to view menu & order'
    const cta = d.ctaText?.trim() || 'POINT CAMERA TO SCAN'
    const footer = d.footerText?.trim() || 'No app required · Instant ordering'

    parts.push(headerLine)
    parts.push(tableBadge)
    parts.push(`<line x1="64" y1="126" x2="${W - 64}" y2="126" stroke="${LINE}" stroke-width="1"/>`)
    parts.push(textEl(400, 212, headline, { size: 68, weight: 700, fill: INK, anchor: 'middle', spacing: -1.5, family }))
    parts.push(textEl(400, 260, subheadline, { size: 22, fill: PRIMARY, anchor: 'middle', spacing: 0.6, family: sans }))
    if (d.showStars) parts.push(fiveStarsSvg(400, 304, PRIMARY))
    parts.push(qrPanel(qrSvg, 145, 344, 510, PRIMARY, QR_BG, frameStyle === 'minimal' ? 'minimal' : 'card', showShadow, 34))
    parts.push(`<rect x="210" y="902" width="380" height="54" rx="27" fill="${PRIMARY}"/>`)
    parts.push(textEl(400, 936, cta, { size: 17, weight: 700, fill: '#0e1014', anchor: 'middle', spacing: 2, family: sans }))
    parts.push(textEl(400, 996, footer, { size: 18, fill: MUTED, anchor: 'middle', family: sans }))
    if (extraLine) parts.push(textEl(400, 1032, extraLine, { size: 15, weight: 600, fill: INK, anchor: 'middle', family: fontStack('mono') }))
    if (showUrl || showPhone) {
      parts.push(textEl(400, 1068, [showPhone ? input.phone : '', showUrl ? cleanUrl : ''].filter(Boolean).join(' · '), { size: 14, fill: MUTED, anchor: 'middle', family: sans }))
    }
  } else if (template === 'acrylic_minimal') {
    const headline = d.headline?.trim() || input.restaurantName
    const subheadline = d.subheadline?.trim() || (input.tableLabel ? `TABLE ${input.tableLabel} · DIGITAL MENU` : 'SCAN FOR MENU')
    const cta = d.ctaText?.trim() || 'Scan with camera'
    const footer = d.footerText?.trim() || ''

    parts.push(logoDataUri
      ? `<defs><clipPath id="dg-min-logo"><rect x="364" y="88" width="72" height="72" rx="18"/></clipPath></defs><image href="${logoDataUri}" x="364" y="88" width="72" height="72" preserveAspectRatio="xMidYMid slice" clip-path="url(#dg-min-logo)"/>`
      : `<circle cx="400" cy="124" r="14" fill="${PRIMARY}"/>`)
    parts.push(textEl(400, 224, headline, { size: 46, weight: 700, fill: INK, anchor: 'middle', spacing: -1, family }))
    parts.push(textEl(400, 266, subheadline, { size: 16, weight: 600, fill: MUTED, anchor: 'middle', spacing: 3.5, upper: true, family: fontStack('mono') }))
    if (d.showStars) parts.push(fiveStarsSvg(400, 314, PRIMARY))
    parts.push(qrPanel(qrSvg, 165, 360, 470, PRIMARY, QR_BG, 'brackets', false, 28))
    parts.push(textEl(400, 898, cta, { size: 22, weight: 600, fill: PRIMARY, anchor: 'middle', family: sans }))
    if (footer) parts.push(textEl(400, 940, footer, { size: 17, fill: MUTED, anchor: 'middle', family: sans }))
    if (extraLine) parts.push(textEl(400, 984, extraLine, { size: 15, weight: 600, fill: INK, anchor: 'middle', family: fontStack('mono') }))
    if (showUrl || showPhone) {
      parts.push(textEl(400, 1044, [showPhone ? input.phone : '', showUrl ? cleanUrl : ''].filter(Boolean).join('  ·  '), { size: 15, fill: MUTED, anchor: 'middle', family: sans }))
    }
  } else if (isBannerHeader) {
    const headline = d.headline?.trim() || (template === 'review_stand' ? 'Loved your meal?' : template === 'takeaway_flyer' ? 'Order direct & save.' : input.tableLabel ? `Table ${input.tableLabel}` : 'Today’s menu')
    const subheadline = d.subheadline?.trim() || (template === 'takeaway_flyer' ? 'Skip aggregator markups. Order direct.' : 'Scan to browse menu & order.')
    const cta = d.ctaText?.trim() || (template === 'review_stand' ? 'Scan to rate your visit' : 'Scan with phone camera')
    const footer = d.footerText?.trim() || (showPhone ? `Call or WhatsApp ${input.phone}` : 'No app required')

    parts.push(`<rect width="${W}" height="312" fill="${PRIMARY}"/>`)
    parts.push(headerLine)
    parts.push(tableBadge)
    parts.push(textEl(64, 182, headline, { size: 64, weight: 700, fill: WHITE, spacing: -2, family }))
    parts.push(textEl(66, 240, subheadline, { size: 24, fill: '#f3e1e3', family: sans }))
    parts.push(qrPanel(qrSvg, 145, 368, 510, frameStyle === 'border' ? PRIMARY : LINE, QR_BG, frameStyle === 'banner' ? 'card' : frameStyle, showShadow))
    if (d.showStars) parts.push(fiveStarsSvg(400, 912, PRIMARY))
    parts.push(`<rect x="210" y="948" width="380" height="58" rx="29" fill="${PRIMARY}"/>`)
    parts.push(textEl(400, 984, cta, { size: 21, weight: 700, fill: WHITE, anchor: 'middle', family: sans }))
    parts.push(textEl(400, 1054, footer, { size: 22, weight: 700, fill: INK, anchor: 'middle', family: sans }))
    if (extraLine) parts.push(textEl(400, 1094, extraLine, { size: 15, weight: 600, fill: MUTED, anchor: 'middle', family: fontStack('mono') }))
    if (showUrl) parts.push(textEl(400, 1134, cleanUrl, { size: 16, fill: MUTED, anchor: 'middle', family: sans }))
  } else if (template === 'review_stand') {
    const headline = d.headline?.trim() || 'Loved your meal?'
    const subheadline = d.subheadline?.trim() || 'Share it in one tap.'
    const cta = d.ctaText?.trim() || 'Scan to rate your visit'
    const footer = d.footerText?.trim() || 'Thank you for dining with us.'

    parts.push(headerLine)
    parts.push(tableBadge)
    parts.push(textEl(64, 190, headline, { size: 70, weight: 700, fill: INK, spacing: -2.2, family }))
    parts.push(textEl(64, 256, subheadline, { size: 56, weight: 700, fill: PRIMARY, spacing: -1.8, family }))
    parts.push(fiveStarsSvg(400, 314, PRIMARY))
    parts.push(qrPanel(qrSvg, 160, 360, 480, frameStyle === 'border' ? PRIMARY : LINE, QR_BG, frameStyle, showShadow))
    parts.push(`<rect x="210" y="896" width="380" height="60" rx="30" fill="${PRIMARY}"/>`)
    parts.push(textEl(400, 934, cta, { size: 22, weight: 700, fill: WHITE, anchor: 'middle', family: sans }))
    parts.push(textEl(400, 1002, footer, { size: 20, fill: MUTED, anchor: 'middle', family: sans }))
    if (extraLine) parts.push(textEl(400, 1040, extraLine, { size: 15, weight: 600, fill: INK, anchor: 'middle', family: fontStack('mono') }))
    if (showUrl) parts.push(textEl(400, 1078, cleanUrl, { size: 16, fill: MUTED, anchor: 'middle', family: sans }))
  } else {
    const headline = d.headline?.trim() || (input.tableLabel ? `Table ${input.tableLabel}` : 'Today’s menu,')
    const subheadline = d.subheadline?.trim() || (input.tableLabel ? 'Scan to order.' : 'in your pocket.')
    const cta = d.ctaText?.trim() || 'Scan with your phone camera'
    const footer = d.footerText?.trim() || 'Veg · Non-veg · Egg · Jain marked  ·  No app required'

    parts.push(headerLine)
    parts.push(tableBadge)
    parts.push(textEl(64, 194, headline, { size: 72, weight: 700, fill: INK, spacing: -2.4, family }))
    parts.push(textEl(64, 266, subheadline, { size: 62, weight: 700, fill: PRIMARY, spacing: -2.1, family }))
    if (d.showStars) {
      parts.push(fiveStarsSvg(400, 322, PRIMARY))
    } else {
      parts.push(textEl(66, 324, 'Browse live prices, dietary marks & order right from your table.', { size: 22, fill: MUTED, family: sans }))
    }
    parts.push(qrPanel(qrSvg, 130, 366, 540, frameStyle === 'border' ? PRIMARY : LINE, QR_BG, frameStyle, showShadow))
    parts.push(`<rect x="205" y="950" width="390" height="58" rx="29" fill="${PRIMARY}"/>`)
    parts.push(textEl(400, 986, cta, { size: 21, weight: 700, fill: WHITE, anchor: 'middle', family: sans }))
    parts.push(textEl(400, 1046, footer, { size: 18, fill: MUTED, anchor: 'middle', family: sans }))
    if (extraLine) parts.push(textEl(400, 1080, extraLine, { size: 14, weight: 600, fill: INK, anchor: 'middle', family: fontStack('mono') }))
    if (showPhone || showUrl) {
      parts.push(textEl(400, 1110, [showPhone ? input.phone : '', showUrl ? cleanUrl : ''].filter(Boolean).join(' · '), { size: 15, fill: MUTED, anchor: 'middle', family: sans }))
    }
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${escapeHtml(meta.label)} for ${escapeHtml(input.restaurantName)}">${parts.join('')}</svg>`
}
