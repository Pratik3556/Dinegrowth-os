import { z } from 'zod'

export type PaymentProviderInfo = {
  id: string
  name: string
  category: 'upi_qr' | 'gateway' | 'pos'
  status: 'active' | 'coming_soon'
  summary: string
  badge: string
}

export const PAYMENT_PROVIDERS: PaymentProviderInfo[] = [
  {
    id: 'upi_qr',
    name: 'UPI Merchant QR',
    category: 'upi_qr',
    status: 'active',
    summary:
      'Upload your existing GPay, PhonePe, Paytm, BharatPe or bank merchant QR. We decode it privately in your browser and generate amount-specific table QRs.',
    badge: 'Active · Zero commission',
  },
  {
    id: 'razorpay',
    name: 'Razorpay',
    category: 'gateway',
    status: 'coming_soon',
    summary: 'Automated UPI, cards, netbanking, instant settlement webhooks & auto-reconciled table bills.',
    badge: 'Coming soon',
  },
  {
    id: 'phonepe_pg',
    name: 'PhonePe Business',
    category: 'gateway',
    status: 'coming_soon',
    summary: 'Dynamic PhonePe QR & automatic server-verified payment confirmations.',
    badge: 'Coming soon',
  },
  {
    id: 'paytm_pg',
    name: 'Paytm for Business',
    category: 'gateway',
    status: 'coming_soon',
    summary: 'Dynamic Soundbox-compatible QR sync and automated daily payout reconciliation.',
    badge: 'Coming soon',
  },
  {
    id: 'cashfree',
    name: 'Cashfree Payments',
    category: 'gateway',
    status: 'coming_soon',
    summary: 'Instant UPI intents, split settlements, and automated refund workflows.',
    badge: 'Coming soon',
  },
  {
    id: 'payu',
    name: 'PayU India',
    category: 'gateway',
    status: 'coming_soon',
    summary: 'Cards, UPI, EMI, and enterprise settlement reporting.',
    badge: 'Coming soon',
  },
  {
    id: 'pinelabs',
    name: 'Pine Labs / Plutus',
    category: 'pos',
    status: 'coming_soon',
    summary: 'Tap-to-pay & card machine sync directly from table bill screens.',
    badge: 'Coming soon',
  },
  {
    id: 'bharatpe_pos',
    name: 'BharatPe POS',
    category: 'pos',
    status: 'coming_soon',
    summary: 'Zero-MDR merchant QR & card swipe settlement tracking.',
    badge: 'Coming soon',
  },
  {
    id: 'easebuzz',
    name: 'Easebuzz',
    category: 'gateway',
    status: 'coming_soon',
    summary: 'Smart UPI links, split vendor payouts, and automated billing reminders.',
    badge: 'Coming soon',
  },
  {
    id: 'ccavenue',
    name: 'CCAvenue',
    category: 'gateway',
    status: 'coming_soon',
    summary: 'Broad Indian bank coverage, multi-currency cards, and corporate invoicing.',
    badge: 'Coming soon',
  },
]

export type PaymentConfig = {
  enabled: boolean
  provider: 'upi_qr'
  mode: 'dynamic_upi' | 'fallback_qr'
  upiId?: string
  merchantName?: string
  merchantCode?: string
  fallbackQrUrl?: string
  defaultNote?: string
  autoShowOnBillAttend: boolean
  showUpiAppLinks: boolean
  confirmedAt?: string
  confirmedBy?: string
}

export const DEFAULT_PAYMENT_CONFIG: PaymentConfig = {
  enabled: false,
  provider: 'upi_qr',
  mode: 'dynamic_upi',
  autoShowOnBillAttend: true,
  showUpiAppLinks: true,
}

const VPA_REGEX = /^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z][a-zA-Z0-9.\-]{1,64}$/

export function isValidUpiId(value: string): boolean {
  return VPA_REGEX.test(value.trim())
}

export type ParsedUpiResult =
  | {
      compatible: true
      upiId: string
      merchantName: string
      merchantCode: string
      currency: string
      note: string
    }
  | {
      compatible: false
      reason: string
      detectedPreview: string
    }

/**
 * Pure client- and server-safe parser for decoded UPI QR payloads.
 * Strictly accepts only `upi://pay?...` URIs with a valid VPA and INR currency.
 */
export function parseUpiUri(rawInput: string): ParsedUpiResult {
  const raw = rawInput.trim()
  if (!raw) {
    return { compatible: false, reason: 'QR code is empty.', detectedPreview: '' }
  }

  const lower = raw.toLowerCase()
  if (!lower.startsWith('upi://pay')) {
    return {
      compatible: false,
      reason:
        'This QR code is not a standard dynamic UPI payment link. You can still save the original QR image as a fallback.',
      detectedPreview: raw.slice(0, 80),
    }
  }

  let parsed: URL
  try {
    parsed = new URL(raw)
  } catch {
    return {
      compatible: false,
      reason: 'Could not parse the UPI link format. Save the original QR as a fallback instead.',
      detectedPreview: raw.slice(0, 80),
    }
  }

  if (parsed.protocol !== 'upi:' || parsed.hostname.toLowerCase() !== 'pay') {
    return {
      compatible: false,
      reason: 'Unsupported payment scheme. Only standard UPI merchant QRs support automatic amounts.',
      detectedPreview: raw.slice(0, 80),
    }
  }

  const upiId = (parsed.searchParams.get('pa') ?? '').trim()
  if (!isValidUpiId(upiId)) {
    return {
      compatible: false,
      reason: 'No valid UPI ID (example: shop@okaxis) was found inside this QR.',
      detectedPreview: raw.slice(0, 80),
    }
  }

  const currency = (parsed.searchParams.get('cu') ?? 'INR').trim().toUpperCase()
  if (currency !== 'INR') {
    return {
      compatible: false,
      reason: `Unsupported currency (${currency}). Only INR UPI QRs can generate amount-specific links.`,
      detectedPreview: raw.slice(0, 80),
    }
  }

  const merchantName = (parsed.searchParams.get('pn') ?? '').trim().slice(0, 80)
  const merchantCode = (parsed.searchParams.get('mc') ?? '').trim().replace(/[^a-zA-Z0-9]/g, '').slice(0, 12)
  const note = (parsed.searchParams.get('tn') ?? '').trim().slice(0, 60)

  return {
    compatible: true,
    upiId,
    merchantName,
    merchantCode,
    currency: 'INR',
    note,
  }
}

/**
 * Generates an NPCI-compliant amount-specific `upi://pay` URI using stored merchant details.
 */
export function buildUpiPayUri(input: {
  upiId: string
  merchantName?: string | null
  merchantCode?: string | null
  amountInr?: number | null
  note?: string | null
  transactionRef?: string | null
}): string {
  const params = new URLSearchParams()
  params.set('pa', input.upiId.trim())
  if (input.merchantName?.trim()) {
    params.set('pn', input.merchantName.trim().slice(0, 60))
  }
  if (input.merchantCode?.trim()) {
    params.set('mc', input.merchantCode.trim().replace(/[^a-zA-Z0-9]/g, '').slice(0, 12))
  }
  if (typeof input.amountInr === 'number' && Number.isFinite(input.amountInr) && input.amountInr > 0) {
    params.set('am', input.amountInr.toFixed(2))
  }
  params.set('cu', 'INR')
  if (input.note?.trim()) {
    params.set('tn', input.note.trim().slice(0, 60))
  }
  if (input.transactionRef?.trim()) {
    params.set('tr', input.transactionRef.trim().replace(/[^a-zA-Z0-9\-_]/g, '').slice(0, 35))
  }
  return `upi://pay?${params.toString()}`
}

export type UpiAppOption = {
  id: 'gpay' | 'phonepe' | 'paytm' | 'bhim' | 'amazonpay' | 'cred' | 'other'
  name: string
  short: string
  bg: string
  fg: string
  subtitle: string
  href: string
}

/**
 * Generates app-specific deep links for reputed Indian UPI apps so mobile browsers
 * open the guest's chosen payment app instead of defaulting to WhatsApp / random handlers.
 */
export function buildUpiAppLinks(input: {
  upiId: string
  merchantName?: string | null
  merchantCode?: string | null
  amountInr?: number | null
  note?: string | null
  transactionRef?: string | null
}): UpiAppOption[] {
  const generic = buildUpiPayUri(input)
  const query = generic.slice('upi://pay?'.length)
  return [
    {
      id: 'gpay',
      name: 'Google Pay',
      short: 'G',
      bg: '#1a73e8',
      fg: '#ffffff',
      subtitle: 'GPay UPI',
      href: `tez://upi/pay?${query}`,
    },
    {
      id: 'phonepe',
      name: 'PhonePe',
      short: 'Pe',
      bg: '#5f259f',
      fg: '#ffffff',
      subtitle: 'PhonePe UPI',
      href: `phonepe://pay?${query}`,
    },
    {
      id: 'paytm',
      name: 'Paytm',
      short: 'P',
      bg: '#00baf2',
      fg: '#042a43',
      subtitle: 'Paytm UPI',
      href: `paytmmp://pay?${query}`,
    },
    {
      id: 'bhim',
      name: 'BHIM',
      short: 'B',
      bg: '#e56f1a',
      fg: '#ffffff',
      subtitle: 'NPCI BHIM',
      href: `bhim://upi/pay?${query}`,
    },
    {
      id: 'amazonpay',
      name: 'Amazon Pay',
      short: 'A',
      bg: '#232f3e',
      fg: '#ff9900',
      subtitle: 'Amazon UPI',
      href: `amazonpay://upi/pay?${query}`,
    },
    {
      id: 'cred',
      name: 'CRED',
      short: 'C',
      bg: '#111111',
      fg: '#ffffff',
      subtitle: 'CRED UPI',
      href: `credpay://upi/pay?${query}`,
    },
    {
      id: 'other',
      name: 'Other UPI app',
      short: 'UPI',
      bg: '#f2f1ed',
      fg: '#1a1816',
      subtitle: 'System chooser',
      href: generic,
    },
  ]
}

export const paymentConfigSchema = z
  .object({
    enabled: z.boolean(),
    provider: z.literal('upi_qr').default('upi_qr'),
    mode: z.enum(['dynamic_upi', 'fallback_qr']),
    upiId: z.string().trim().max(160).optional(),
    merchantName: z.string().trim().max(80).optional(),
    merchantCode: z.string().trim().max(12).optional(),
    fallbackQrUrl: z
      .string()
      .trim()
      .max(400)
      .refine(
        (v) => !v || v.startsWith('/api/media/') || /^https:\/\//i.test(v),
        'Fallback QR URL must be an uploaded media file.',
      )
      .optional(),
    defaultNote: z.string().trim().max(60).optional(),
    autoShowOnBillAttend: z.boolean().default(true),
    showUpiAppLinks: z.boolean().default(true),
    confirmMerchantDetails: z.boolean().optional(),
  })
  .superRefine((val, ctx) => {
    if (!val.enabled) return
    if (val.mode === 'dynamic_upi') {
      if (!val.upiId || !isValidUpiId(val.upiId)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['upiId'],
          message: 'Please provide a valid UPI ID (e.g. restaurant@okhdfcbank).',
        })
      }
      if (!val.merchantName?.trim()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['merchantName'],
          message: 'Merchant display name is required.',
        })
      }
    } else if (val.mode === 'fallback_qr') {
      if (!val.fallbackQrUrl?.trim()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['fallbackQrUrl'],
          message: 'Please upload the original merchant QR image as a fallback.',
        })
      }
    }
  })

export function readPaymentConfig(branding: unknown): PaymentConfig {
  if (!branding || typeof branding !== 'object') return DEFAULT_PAYMENT_CONFIG
  const raw = (branding as { paymentConfig?: unknown }).paymentConfig
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return DEFAULT_PAYMENT_CONFIG
  const r = raw as Record<string, unknown>
  return {
    enabled: Boolean(r.enabled),
    provider: 'upi_qr',
    mode: r.mode === 'fallback_qr' ? 'fallback_qr' : 'dynamic_upi',
    upiId: typeof r.upiId === 'string' && isValidUpiId(r.upiId) ? r.upiId.trim() : undefined,
    merchantName: typeof r.merchantName === 'string' ? r.merchantName.trim().slice(0, 80) : undefined,
    merchantCode:
      typeof r.merchantCode === 'string'
        ? r.merchantCode.trim().replace(/[^a-zA-Z0-9]/g, '').slice(0, 12) || undefined
        : undefined,
    fallbackQrUrl: typeof r.fallbackQrUrl === 'string' && r.fallbackQrUrl.trim() ? r.fallbackQrUrl.trim() : undefined,
    defaultNote: typeof r.defaultNote === 'string' ? r.defaultNote.trim().slice(0, 60) : undefined,
    autoShowOnBillAttend: r.autoShowOnBillAttend !== false,
    showUpiAppLinks: r.showUpiAppLinks !== false,
    confirmedAt: typeof r.confirmedAt === 'string' ? r.confirmedAt : undefined,
    confirmedBy: typeof r.confirmedBy === 'string' ? r.confirmedBy : undefined,
  }
}

export type PublicPaymentConfig = {
  enabled: boolean
  mode: 'dynamic_upi' | 'fallback_qr'
  merchantName: string
  upiId?: string
  defaultNote?: string
  fallbackQrUrl?: string
  showUpiAppLinks: boolean
}

/** Public-safe subset exposed to verified diners on the table payment screen. */
export function toPublicPaymentConfig(config: PaymentConfig, restaurantName: string): PublicPaymentConfig | null {
  if (!config.enabled) return null
  if (config.mode === 'dynamic_upi' && !config.upiId) return null
  if (config.mode === 'fallback_qr' && !config.fallbackQrUrl) return null
  return {
    enabled: true,
    mode: config.mode,
    merchantName: config.merchantName || restaurantName,
    upiId: config.mode === 'dynamic_upi' ? config.upiId : undefined,
    defaultNote: config.defaultNote,
    fallbackQrUrl: config.fallbackQrUrl,
    showUpiAppLinks: config.showUpiAppLinks,
  }
}

export type SplitPayments = {
  upiInr?: number
  cashInr?: number
  cardInr?: number
  otherInr?: number
}

export function sanitizeSplitPayments(raw: SplitPayments | null | undefined): SplitPayments | null {
  if (!raw || typeof raw !== 'object') return null
  const out: SplitPayments = {}
  const upi = Math.max(0, Math.round(Number(raw.upiInr) || 0))
  const cash = Math.max(0, Math.round(Number(raw.cashInr) || 0))
  const card = Math.max(0, Math.round(Number(raw.cardInr) || 0))
  const other = Math.max(0, Math.round(Number(raw.otherInr) || 0))
  if (upi > 0) out.upiInr = upi
  if (cash > 0) out.cashInr = cash
  if (card > 0) out.cardInr = card
  if (other > 0) out.otherInr = other
  return Object.keys(out).length > 0 ? out : null
}

export function sumSplitPayments(split: SplitPayments | null | undefined): number {
  if (!split) return 0
  return (split.upiInr ?? 0) + (split.cashInr ?? 0) + (split.cardInr ?? 0) + (split.otherInr ?? 0)
}
