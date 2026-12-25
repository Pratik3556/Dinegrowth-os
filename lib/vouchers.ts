const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

/** Single-use, human-readable voucher code such as DG-492K. Confusable chars are excluded. */
export function generateVoucherCode(length = 4): string {
  let code = ''
  for (let i = 0; i < length; i++) {
    code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)]
  }
  return `DG-${code}`
}

/** Normalises what a host types at the desk: "dg 492k" -> "DG-492K". */
export function normalizeVoucherCode(input: string): string {
  const raw = input.trim().toUpperCase().replace(/[^A-Z0-9]/g, '')
  const body = raw.startsWith('DG') ? raw.slice(2) : raw
  return body ? `DG-${body}` : ''
}

export type VoucherState = 'active' | 'redeemed' | 'expired' | 'void'

export function voucherIsRedeemable(state: VoucherState, expiresAt: Date | null, now = new Date()): boolean {
  if (state !== 'active') return false
  if (expiresAt && expiresAt.getTime() < now.getTime()) return false
  return true
}

export const VOUCHER_STATE_LABEL: Record<VoucherState, string> = {
  active: 'Active',
  redeemed: 'Redeemed',
  expired: 'Expired',
  void: 'Void',
}

export function shortTrackingCode(): string {
  const alphabet = 'abcdefghjkmnpqrstuvwxyz23456789'
  let code = ''
  for (let i = 0; i < 7; i++) code += alphabet[Math.floor(Math.random() * alphabet.length)]
  return code
}
