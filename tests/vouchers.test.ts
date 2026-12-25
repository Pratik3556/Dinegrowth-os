import { describe, expect, it } from 'vitest'
import {
  generateVoucherCode,
  normalizeVoucherCode,
  shortTrackingCode,
  voucherIsRedeemable,
} from '@/lib/vouchers'
import { daysUntilAnnual, isBirthdayThisWeek, isLapsed, matchesSegment } from '@/lib/guests'
import { parseCsv, toCsv } from '@/lib/csv'

describe('voucher codes', () => {
  it('generates DG-492K style codes from an unambiguous alphabet', () => {
    for (let i = 0; i < 200; i++) {
      expect(generateVoucherCode()).toMatch(/^DG-[A-HJ-NP-Z2-9]{4}$/)
    }
  })

  it('normalises what a host types at the desk', () => {
    expect(normalizeVoucherCode('dg-492k')).toBe('DG-492K')
    expect(normalizeVoucherCode('  DG 492K ')).toBe('DG-492K')
    expect(normalizeVoucherCode('dg492k')).toBe('DG-492K')
    expect(normalizeVoucherCode('492k')).toBe('DG-492K')
    expect(normalizeVoucherCode('   ')).toBe('')
  })

  it('only treats active, unexpired vouchers as redeemable', () => {
    const now = new Date('2026-12-25T10:00:00Z')
    const future = new Date('2026-12-31T10:00:00Z')
    const past = new Date('2026-12-24T10:00:00Z')
    expect(voucherIsRedeemable('active', future, now)).toBe(true)
    expect(voucherIsRedeemable('active', null, now)).toBe(true)
    expect(voucherIsRedeemable('active', past, now)).toBe(false)
    expect(voucherIsRedeemable('redeemed', future, now)).toBe(false)
    expect(voucherIsRedeemable('void', future, now)).toBe(false)
    expect(voucherIsRedeemable('expired', future, now)).toBe(false)
  })

  it('short tracking codes are url-safe', () => {
    for (let i = 0; i < 50; i++) {
      expect(shortTrackingCode()).toMatch(/^[a-hj-np-z2-9]{7}$/)
    }
  })
})

describe('guest segments', () => {
  const today = '2026-12-25'

  it('computes days until the next birthday across the year boundary', () => {
    expect(daysUntilAnnual('1992-12-25', today)).toBe(0)
    expect(daysUntilAnnual('1992-12-28', today)).toBe(3)
    expect(daysUntilAnnual('1992-12-31', today)).toBe(6)
    expect(daysUntilAnnual('1992-01-02', today)).toBe(8)
    expect(daysUntilAnnual(null, today)).toBeNull()
    expect(daysUntilAnnual('not-a-date', today)).toBeNull()
  })

  it('flags birthdays in the next 7 days only', () => {
    expect(isBirthdayThisWeek('1990-12-25', today)).toBe(true)
    expect(isBirthdayThisWeek('1990-01-01', today)).toBe(false)
    expect(isBirthdayThisWeek(null, today)).toBe(false)
  })

  it('treats guests unseen for 30+ days as lapsed', () => {
    const now = new Date('2026-12-25T10:00:00Z')
    expect(isLapsed('2026-11-25T09:00:00Z', now)).toBe(true)
    expect(isLapsed('2026-12-01T09:00:00Z', now)).toBe(false)
    expect(isLapsed(null, now)).toBe(false)
  })

  it('matches each one-click segment correctly', () => {
    const now = new Date('2026-12-25T10:00:00Z')
    const guest = {
      id: 'g1',
      phone: '+919845012345',
      visitCount: 3,
      lastVisitAt: new Date('2026-11-01T10:00:00Z'),
      birthday: '1990-12-27',
      marketingOptIn: true,
      highParty: true,
    }
    expect(matchesSegment(guest, 'all', now, today)).toBe(true)
    expect(matchesSegment(guest, 'regulars', now, today)).toBe(true)
    expect(matchesSegment(guest, 'lapsed', now, today)).toBe(true)
    expect(matchesSegment(guest, 'birthdays', now, today)).toBe(true)
    expect(matchesSegment(guest, 'high_party', now, today)).toBe(true)
    expect(matchesSegment(guest, 'opted_in', now, today)).toBe(true)

    const quietGuest = { ...guest, visitCount: 1, lastVisitAt: now, birthday: null, marketingOptIn: false, highParty: false }
    expect(matchesSegment(quietGuest, 'regulars', now, today)).toBe(false)
    expect(matchesSegment(quietGuest, 'lapsed', now, today)).toBe(false)
    expect(matchesSegment(quietGuest, 'birthdays', now, today)).toBe(false)
    expect(matchesSegment(quietGuest, 'high_party', now, today)).toBe(false)
    expect(matchesSegment(quietGuest, 'opted_in', now, today)).toBe(false)
  })
})

describe('CSV parsing for guest imports', () => {
  it('handles quoted fields, escaped quotes and CRLF', () => {
    const rows = parseCsv('Name,Phone,Notes\r\n"Rao, Ananya",9845012345,"Says ""hi"""\r\nRohit,9845012346,\r\n')
    expect(rows).toEqual([
      ['Name', 'Phone', 'Notes'],
      ['Rao, Ananya', '9845012345', 'Says "hi"'],
      ['Rohit', '9845012346', ''],
    ])
  })

  it('round-trips through toCsv with escaping', () => {
    const csv = toCsv([
      ['Name', 'Note'],
      ['Rao, Ananya', 'Line "one"'],
    ])
    expect(parseCsv(csv)).toEqual([
      ['Name', 'Note'],
      ['Rao, Ananya', 'Line "one"'],
    ])
  })
})
