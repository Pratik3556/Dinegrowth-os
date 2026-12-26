import QRCode from 'qrcode'
import { escapeHtml } from '@/lib/security'
import { POSTER_TEMPLATES, type PosterTemplate } from '@/lib/poster-meta'

export { POSTER_TEMPLATES, type PosterTemplate }

export async function generateQrSvg(target: string, darkColor = '#241514'): Promise<string> {
  return QRCode.toString(target, {
    type: 'svg',
    margin: 2,
    errorCorrectionLevel: 'M',
    color: { dark: darkColor, light: '#ffffff' },
  })
}

export async function generateQrPng(target: string, width: number, darkColor = '#241514'): Promise<Buffer> {
  return QRCode.toBuffer(target, {
    type: 'png',
    width,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: { dark: darkColor, light: '#ffffff' },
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

function qrPanel(qrSvg: string, x: number, y: number, size: number, lineColor: string, padding = 44) {
  const qrSize = size - padding * 2
  const embedded = qrSvg.replace(
    '<svg ',
    `<svg x="${x + padding}" y="${y + padding}" width="${qrSize}" height="${qrSize}" `,
  )
  return `<rect x="${x}" y="${y}" width="${size}" height="${size}" rx="34" fill="#ffffff" stroke="${lineColor}" stroke-width="2"/>${embedded}`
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
}

export async function buildPosterSvg(input: PosterInput): Promise<string> {
  const PAPER = input.paperColor ?? '#f8f6f2'
  const INK = input.inkColor ?? '#241514'
  const MUTED = input.mutedColor ?? '#6f605b'
  const RED = input.primaryColor ?? '#800e16'
  const LINE = input.lineColor ?? '#e6dfd7'
  const WHITE = '#ffffff'

  const qrSvg = await generateQrSvg(input.target, INK)
  const { template } = input
  const meta = POSTER_TEMPLATES.find((t) => t.key === template) ?? POSTER_TEMPLATES[0]!
  const W = meta.width
  const H = meta.height
  const parts: string[] = []

  const headerLine = `<circle cx="76" cy="80" r="8" fill="${RED}"/>${text(96, 88, `${input.restaurantName}${input.place ? ` · ${input.place}` : ''}`, { size: 21, weight: 700, fill: MUTED, spacing: 2.2, upper: true })}`

  const tableBadge = input.tableLabel
    ? `<rect x="${W - 220}" y="52" width="156" height="52" rx="26" fill="${INK}"/>${text(W - 142, 86, input.tableLabel, { size: 22, weight: 700, fill: WHITE, anchor: 'middle', spacing: 1.5, upper: true })}`
    : ''

  if (template === 'table_tent') {
    parts.push(`<rect width="${W}" height="${H}" fill="${PAPER}"/>`)
    parts.push(headerLine)
    parts.push(tableBadge)
    parts.push(text(64, 198, input.tableLabel ? `Table ${input.tableLabel}` : 'Today’s menu,', { size: 80, weight: 700, fill: INK, spacing: -3 }))
    parts.push(text(64, 274, input.tableLabel ? 'Scan to order.' : 'in your pocket.', { size: 76, weight: 700, fill: RED, spacing: -2.8 }))
    parts.push(text(66, 332, 'Browse live prices, dietary marks & order right from your table.', { size: 24, fill: MUTED }))
    parts.push(qrPanel(qrSvg, 120, 392, 560, LINE))
    parts.push(`<rect x="228" y="986" width="344" height="60" rx="30" fill="${RED}"/>`)
    parts.push(text(400, 1024, 'Scan with your phone camera', { size: 22, weight: 700, fill: WHITE, anchor: 'middle' }))
    parts.push(text(400, 1086, 'Veg · Non-veg · Egg · Jain marked  ·  No app required', { size: 19, fill: MUTED, anchor: 'middle' }))
  }

  if (template === 'takeaway_flyer') {
    parts.push(`<rect width="${W}" height="${H}" fill="${PAPER}"/>`)
    parts.push(`<rect width="${W}" height="308" fill="${RED}"/>`)
    parts.push(`<circle cx="76" cy="66" r="8" fill="${WHITE}"/>`)
    parts.push(text(96, 74, `${input.restaurantName}${input.place ? ` · ${input.place}` : ''}`, { size: 21, weight: 700, fill: '#f3dadc', spacing: 2.2, upper: true }))
    parts.push(text(64, 168, 'Order direct & save.', { size: 76, weight: 700, fill: WHITE, spacing: -3 }))
    parts.push(text(66, 224, 'Skip aggregator markups.', { size: 26, fill: '#f3dadc' }))
    parts.push(text(66, 262, 'Order straight from our kitchen next time.', { size: 26, fill: '#f3dadc' }))
    parts.push(text(400, 388, 'Scan to view our live menu & book a table', { size: 28, weight: 700, fill: INK, anchor: 'middle' }))
    parts.push(qrPanel(qrSvg, 150, 432, 500, LINE))
    parts.push(text(400, 1004, `Call or WhatsApp ${input.phone}`, { size: 30, weight: 700, fill: INK, anchor: 'middle' }))
    parts.push(text(400, 1052, 'Same portions. Same kitchen. Zero commission.', { size: 23, fill: MUTED, anchor: 'middle' }))
    parts.push(`<rect x="252" y="1084" width="296" height="54" rx="27" fill="${INK}"/>`)
    parts.push(text(400, 1118, 'Dine-in · Takeaway · Events', { size: 19, weight: 700, fill: PAPER, anchor: 'middle' }))
    parts.push(text(400, 1170, input.menuUrl.replace(/^https?:\/\//, ''), { size: 17, fill: MUTED, anchor: 'middle' }))
  }

  if (template === 'review_stand') {
    parts.push(`<rect width="${W}" height="${H}" fill="${PAPER}"/>`)
    parts.push(headerLine)
    parts.push(tableBadge)
    parts.push(text(64, 200, 'Loved your meal?', { size: 80, weight: 700, fill: INK, spacing: -3 }))
    parts.push(text(64, 276, 'Share it in one tap.', { size: 68, weight: 700, fill: RED, spacing: -2.6 }))
    parts.push(text(66, 344, 'Scan to rate your visit in 10 seconds.', { size: 25, fill: MUTED }))
    parts.push(text(66, 380, 'Happy guests go straight to Google Maps. Concerns reach', { size: 23, fill: MUTED }))
    parts.push(text(66, 412, 'our manager privately so we can make it right.', { size: 23, fill: MUTED }))
    parts.push(qrPanel(qrSvg, 180, 462, 440, LINE))
    parts.push(`<rect x="232" y="944" width="336" height="60" rx="30" fill="${RED}"/>`)
    parts.push(text(400, 982, 'Scan to rate your visit', { size: 22, weight: 700, fill: WHITE, anchor: 'middle' }))
    parts.push(text(400, 1052, 'Thank you for dining with us.', { size: 21, fill: MUTED, anchor: 'middle' }))
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${escapeHtml(meta.label)} for ${escapeHtml(input.restaurantName)}">${parts.join('')}</svg>`
}
