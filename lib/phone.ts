const INDIAN_MOBILE = /^[6-9]\d{9}$/

/**
 * Normalises Indian mobile input to E.164 (+91XXXXXXXXXX).
 * Accepts "98450 12345", "098450-12345", "+91 98450 12345", "919845012345", "0091 98450 12345".
 * Returns null for anything that is not a valid 10-digit Indian mobile.
 */
export function normalizeIndianPhone(input: string | null | undefined): string | null {
  if (!input) return null
  const trimmed = input.trim()
  // "080 4123 4567" style landlines use an STD code + separator; mobiles never do.
  if (/^(?!00)0\d{1,4}[\s-]/.test(trimmed)) return null
  let digits = trimmed.replace(/\D/g, '')
  if (digits.startsWith('0091')) digits = digits.slice(4)
  else if (digits.startsWith('91') && digits.length === 12) digits = digits.slice(2)
  else if (digits.startsWith('0') && digits.length === 11) digits = digits.slice(1)
  if (digits.length !== 10) return null
  if (!INDIAN_MOBILE.test(digits)) return null
  return `+91${digits}`
}

/** +919845012345 -> "+91 98450 12345" for display. */
export function formatPhoneDisplay(phone: string): string {
  const match = /^\+91(\d{5})(\d{5})$/.exec(phone)
  return match ? `+91 ${match[1]} ${match[2]}` : phone
}

/** Last 4 digits only — safe to show in lists when full numbers are restricted. */
export function maskPhone(phone: string): string {
  return phone.length > 4 ? `+91 ••••• ${phone.slice(-4)}` : phone
}

/** WhatsApp "click to chat" link from an E.164 number. */
export function whatsappLink(phoneE164: string, message: string): string {
  return `https://wa.me/${phoneE164.replace(/\D/g, '')}?text=${encodeURIComponent(message)}`
}
