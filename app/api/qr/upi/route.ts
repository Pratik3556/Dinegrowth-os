import { getPublicRestaurant } from '@/lib/services/public'
import { generateQrSvg } from '@/lib/qr'
import { buildUpiPayUri, isValidUpiId, readPaymentConfig } from '@/lib/upi'
import { isDemoSlug } from '@/lib/demo-outlet'

export const dynamic = 'force-dynamic'

/**
 * Generates a crisp amount-specific dynamic UPI QR SVG using DineGrowth's existing QR engine.
 * - Zero external API calls, zero storage writes, zero PII exposed.
 * - Accepts `?slug=<restaurant>&amount=<inr>&table=<lbl>&ref=<ref>`
 *   OR preview mode `?upiId=<vpa>&name=<merchant>&amount=<inr>` (authenticated or safe validated VPA).
 */
export async function GET(request: Request) {
  const url = new URL(request.url)
  const slug = (url.searchParams.get('slug') ?? '').trim()
  const previewUpiId = (url.searchParams.get('upiId') ?? '').trim()
  const previewName = (url.searchParams.get('name') ?? '').trim().slice(0, 60)
  const previewMc = (url.searchParams.get('mc') ?? '').trim().replace(/[^a-zA-Z0-9]/g, '').slice(0, 12)
  const rawAmount = Number(url.searchParams.get('amount') ?? '0')
  const amountInr = Number.isFinite(rawAmount) && rawAmount > 0 && rawAmount <= 500_000 ? rawAmount : null
  const tableLabel = (url.searchParams.get('table') ?? '').trim().slice(0, 20)
  const ref = (url.searchParams.get('ref') ?? '').trim().slice(0, 32)
  const noteParam = (url.searchParams.get('note') ?? '').trim().slice(0, 60)

  let upiId = ''
  let merchantName = ''
  let merchantCode = ''
  let note = noteParam

  if (slug) {
    if (isDemoSlug(slug)) {
      upiId = 'dinegrowthdemo@upi'
      merchantName = 'DineGrowth Demo Bistro'
      note = note || (tableLabel ? `Demo Table ${tableLabel}` : 'Demo Bill')
    } else {
      const restaurant = await getPublicRestaurant(slug)
      if (!restaurant) return new Response('Not found', { status: 404 })
      const config = readPaymentConfig(restaurant.branding)
      if (!config.enabled || config.mode !== 'dynamic_upi' || !config.upiId) {
        return new Response('Dynamic UPI not configured', { status: 404 })
      }
      upiId = config.upiId
      merchantName = config.merchantName || restaurant.name
      merchantCode = config.merchantCode || ''
      note = note || config.defaultNote || (tableLabel ? `Table ${tableLabel} Bill` : `${restaurant.name} Bill`)
    }
  } else if (previewUpiId && isValidUpiId(previewUpiId)) {
    upiId = previewUpiId
    merchantName = previewName || 'Merchant'
    merchantCode = previewMc
    note = note || 'Test Payment'
  } else {
    return new Response('Missing slug or valid UPI ID', { status: 400 })
  }

  const upiUri = buildUpiPayUri({
    upiId,
    merchantName,
    merchantCode,
    amountInr,
    note,
    transactionRef: ref || undefined,
  })

  // High-contrast crisp black-on-white SVG for maximum scan reliability across every Indian UPI app!
  const svg = await generateQrSvg(upiUri, '#111111', {
    lightColor: '#ffffff',
    errorLevel: 'M',
    dotStyle: 'square',
    eyeStyle: 'square',
  })

  return new Response(svg, {
    headers: {
      'Content-Type': 'image/svg+xml; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  })
}
