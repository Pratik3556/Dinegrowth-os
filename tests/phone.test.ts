import { describe, expect, it } from 'vitest'
import { formatPhoneDisplay, maskPhone, normalizeIndianPhone, whatsappLink } from '@/lib/phone'

describe('normalizeIndianPhone — +91 phone-first identity', () => {
  it('accepts every common Indian input format', () => {
    const variants = [
      '9845012345',
      '98450 12345',
      '98450-12345',
      '+91 98450 12345',
      '+919845012345',
      '919845012345',
      '098450 12345',
      '0091 98450 12345',
      '  +91-98450-12345  ',
    ]
    for (const input of variants) {
      expect(normalizeIndianPhone(input), input).toBe('+919845012345')
    }
  })

  it('accepts all valid Indian mobile prefixes 6-9', () => {
    expect(normalizeIndianPhone('6123456789')).toBe('+916123456789')
    expect(normalizeIndianPhone('7123456789')).toBe('+917123456789')
    expect(normalizeIndianPhone('8123456789')).toBe('+918123456789')
    expect(normalizeIndianPhone('9123456789')).toBe('+919123456789')
  })

  it('rejects landlines, wrong lengths, prefixes 0-5 and junk', () => {
    const invalid = [
      '',
      null,
      undefined,
      '12345',
      '5845012345', // starts with 5
      '080 4123 4567', // Bengaluru landline
      '+1 415 555 0100',
      '984501234', // 9 digits
      '98450123456', // 11 digits
      'not a phone',
      '0000000000',
    ]
    for (const input of invalid) {
      expect(normalizeIndianPhone(input as string | null | undefined), String(input)).toBeNull()
    }
  })

  it('formats and masks numbers for display without leaking full numbers', () => {
    expect(formatPhoneDisplay('+919845012345')).toBe('+91 98450 12345')
    expect(formatPhoneDisplay('+14155550100')).toBe('+14155550100')
    expect(maskPhone('+919845012345')).toBe('+91 ••••• 2345')
  })

  it('builds a WhatsApp deep link with an encoded message', () => {
    const link = whatsappLink('+919845012345', 'Hi, table for 2?')
    expect(link).toBe('https://wa.me/919845012345?text=Hi%2C%20table%20for%202%3F')
  })
})
