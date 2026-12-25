import QRCode from 'qrcode'
import { escapeHtml } from '@/lib/security'
import { POSTER_TEMPLATES, type PosterTemplate } from '@/lib/poster-meta'

const INK = '#391314'
const PAPER = '#f7f5ef'
const MUTED = '#715c58'
const RED = '#880e16'
const LINE = '#e2d9d1'
const WHITE = '#ffffff'
const SOFT = '#edc5c6'

export { POSTER_TEMPLATES, type PosterTemplate }

export async function generateQrSvg(target: string): Promise<string> {
  return QRCode.toString(target, {
    type: 'svg',
    margin: 2,
    errorCorrectionLevel: 'M',
    color: { dark: INK, light: WHITE },
  })
}

export async function generateQrPng(target: string, width: number): Promise<Buffer> {
  return QRCode.toBuffer(target, {
    type: 'png',
    width,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: { dark: INK, light: WHITE },
  })
}

function text(
  x: number,
  y: number,
  value: string,
  opts: { size: number; weight?: number; fill?: string; anchor?: 'start' | 'middle' | 'end'; spacing?: number; upper?: boolean },
) {
  const anchor = opts.anchor ?? 'start'
  const content = opts.upper ? escapeHtml(value.toUpperCase()) : escapeHtml(value)
  return `<text x="${x}" y="${y}" font-family="Arial, Helvetica, sans-serif" font-size="${opts.size}" font-weight="${opts.weight ?? 400}" fill="${opts.fill ?? INK}" text-anchor="${anchor}"${opts.spacing ? ` letter-spacing="${opts.spacing}"` : ''}>${content}</text>`
}

function qrPanel(qrSvg: string, x: number, y: number, size: number, padding = 46) {
  const qrSize = size - padding * 2
  // Keep the generator's own viewBox so any QR version (URL length) scales correctly.
  const embedded = qrSvg.replace(
    '<svg ',
    `<svg x="${x + padding}" y="${y + padding}" width="${qrSize}" height="${qrSize}" `,
  )
  return `<rect x="${x}" y="${y}" width="${size}" height="${size}" rx="34" fill="${WHITE}" stroke="${LINE}" stroke-width="2"/>
  ${embedded}`
}

function header(name: string, place: string) {
  return `<circle cx="76" cy="80" r="8" fill="${RED}"/>
  ${text(96, 88, `${name}${place ? ` · ${place}` : ''}`, { size: 21, weight: 700, fill: MUTED, spacing: 2.4, upper: true })}`
}

export type PosterInput = {
  template: PosterTemplate
  target: string
  restaurantName: string
  place: string
  phone: string
  menuUrl: string
}

export async function buildPosterSvg(input: PosterInput): Promise<string> {
  const qrSvg = await generateQrSvg(input.target)
  const { template } = input
  const meta = POSTER_TEMPLATES.find((t) => t.key === template)!
  const W = meta.width
  const H = meta.height
  const parts: string[] = []

  if (template === 'table_tent') {
    parts.push(`<rect width="${W}" height="${H}" fill="${PAPER}"/>`)
    parts.push(header(input.restaurantName, input.place))
    parts.push(text(64, 200, 'Today’s menu,', { size: 82, weight: 700, spacing: -3.4 }))
    parts.push(text(64, 278, 'in your pocket.', { size: 82, weight: 700, spacing: -3.4 }))
    parts.push(text(66, 334, 'Scan for live prices in ₹, dietary marks and a table in 20 seconds.', { size: 24, fill: MUTED }))
    parts.push(qrPanel(qrSvg, 120, 392, 560))
    parts.push(`<rect x="238" y="986" width="324" height="60" rx="30" fill="${RED}"/>`)
    parts.push(text(400, 1024, 'Scan with your phone camera', { size: 22, weight: 700, fill: WHITE, anchor: 'middle' }))
    parts.push(text(400, 1084, 'Veg · Non-veg · Egg · Jain marked  ·  No app needed', { size: 19, fill: MUTED, anchor: 'middle' }))
  }

  if (template === 'takeaway_flyer') {
    parts.push(`<rect width="${W}" height="${H}" fill="${PAPER}"/>`)
    parts.push(`<rect width="${W}" height="308" fill="${RED}"/>`)
    parts.push(`<circle cx="76" cy="66" r="8" fill="${SOFT}"/>`)
    parts.push(text(96, 74, `${input.restaurantName} · ${input.place}`, { size: 21, weight: 700, fill: SOFT, spacing: 2.4, upper: true }))
    parts.push(text(64, 168, 'Order direct & save.', { size: 76, weight: 700, fill: WHITE, spacing: -3.2 }))
    parts.push(text(66, 224, 'Skip the 25% app commission.', { size: 26, fill: SOFT }))
    parts.push(text(66, 262, 'Next time, order straight from our kitchen.', { size: 26, fill: SOFT }))
    parts.push(text(400, 388, 'Scan to see today’s menu & order on WhatsApp', { size: 28, weight: 700, anchor: 'middle' }))
    parts.push(qrPanel(qrSvg, 150, 432, 500))
    parts.push(text(400, 1004, `Call or WhatsApp ${input.phone}`, { size: 30, weight: 700, anchor: 'middle' }))
    parts.push(text(400, 1052, 'Same portions. Same kitchen. No app markup.', { size: 23, fill: MUTED, anchor: 'middle' }))
    parts.push(`<rect x="252" y="1084" width="296" height="54" rx="27" fill="${INK}"/>`)
    parts.push(text(400, 1118, 'Dine-in · Takeaway · Catering', { size: 19, weight: 700, fill: PAPER, anchor: 'middle' }))
    parts.push(text(400, 1170, input.menuUrl.replace(/^https?:\/\//, ''), { size: 17, fill: MUTED, anchor: 'middle' }))
  }

  if (template === 'review_stand') {
    parts.push(`<rect width="${W}" height="${H}" fill="${PAPER}"/>`)
    parts.push(header(input.restaurantName, input.place))
    parts.push(text(64, 200, 'Loved your meal?', { size: 82, weight: 700, spacing: -3.4 }))
    parts.push(text(64, 278, 'Tell Google. Or tell us.', { size: 66, weight: 700, spacing: -2.8, fill: RED }))
    parts.push(text(66, 344, 'Scan to rate your visit in 10 seconds.', { size: 25, fill: MUTED }))
    parts.push(text(66, 380, '4–5★ takes you to Google Maps. 1–3★ comes privately', { size: 23, fill: MUTED }))
    parts.push(text(66, 412, 'to the owner — no public damage, we fix it quietly.', { size: 23, fill: MUTED }))
    parts.push(qrPanel(qrSvg, 180, 462, 440))
    parts.push(`<rect x="232" y="944" width="336" height="60" rx="30" fill="${RED}"/>`)
    parts.push(text(400, 982, 'Scan to rate your visit', { size: 22, weight: 700, fill: WHITE, anchor: 'middle' }))
    parts.push(text(400, 1052, 'Thank you for helping our kitchen get better.', { size: 21, fill: MUTED, anchor: 'middle' }))
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${escapeHtml(meta.label)} for ${escapeHtml(input.restaurantName)}">${parts.join('')}</svg>`
}
