import QRCode from 'qrcode'
import { extractKeyFromMediaUrl, getMediaObject } from '@/lib/storage/r2'
import {
  POSTER_TEMPLATES,
  renderPosterSvgSync,
  renderQrSvgSync,
  safeHex,
  type PosterFontStyle,
  type PosterInput,
  type PosterTemplate,
  type QrDesignOptions,
  type QrDotStyle,
  type QrEyeStyle,
  type QrFrameStyle,
  type QrLogoShape,
} from '@/lib/qr-svg'

export {
  POSTER_TEMPLATES,
  safeHex,
  type PosterFontStyle,
  type PosterInput,
  type PosterTemplate,
  type QrDesignOptions,
  type QrDotStyle,
  type QrEyeStyle,
  type QrFrameStyle,
  type QrLogoShape,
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
  return renderQrSvgSync(target, darkColor, {
    ...opts,
    idSeed: Math.floor(Math.random() * 1_000_000).toString(36),
  })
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

export async function buildPosterSvg(input: PosterInput): Promise<string> {
  return renderPosterSvgSync(input)
}
