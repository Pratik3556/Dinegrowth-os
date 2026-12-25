import { describe, expect, it } from 'vitest'
import {
  BOOKING_ERROR_COPY,
  bookingCode,
  generateSlots,
  isSlotAvailable,
  validateBookingSlot,
  type SlotRules,
} from '@/lib/bookings'
import { istDateString, istMinutesOfDay, istTimeString } from '@/lib/format'

const NOW = new Date('2026-12-25T06:00:00.000Z') // 11:30 AM IST, Friday 25 Dec 2026

const RULES: SlotRules = {
  slotIntervalMinutes: 30,
  maxCoversPerSlot: 24,
  maxPartySize: 12,
  minPartySize: 1,
  serviceWindows: [
    { name: 'Lunch', start: '12:00', end: '15:00' },
    { name: 'Dinner', start: '19:00', end: '23:00' },
  ],
  blackoutDates: ['2026-12-26'],
  advanceDays: 30,
}

describe('IST date helpers', () => {
  it('rolls over to the next Indian day before UTC midnight', () => {
    const lateUtc = new Date('2026-12-25T19:00:00.000Z') // 00:30 IST on the 26th
    expect(istDateString(lateUtc)).toBe('2026-12-26')
    expect(istTimeString(lateUtc)).toBe('00:30')
    expect(istMinutesOfDay(lateUtc)).toBe(30)
  })
})

describe('generateSlots — service windows, intervals and lead time', () => {
  it('drops today’s slots inside the 45 minute lead window', () => {
    const slotsToday = generateSlots(RULES, '2026-12-25', NOW)
    // 11:30 IST + 45 min = 12:15, so lunch opens at 12:30.
    expect(slotsToday[0]).toEqual({ time: '12:30', label: '12:30 PM', windowName: 'Lunch' })
    const lunch = slotsToday.filter((slot) => slot.windowName === 'Lunch')
    expect(lunch.map((s) => s.time)).toEqual(['12:30', '13:00', '13:30', '14:00', '14:30'])
    const dinner = slotsToday.filter((slot) => slot.windowName === 'Dinner')
    expect(dinner[0]?.time).toBe('19:00')
    expect(dinner[dinner.length - 1]?.time).toBe('22:30')
    expect(dinner).toHaveLength(8)
  })

  it('returns no slots on blackout dates, past dates or beyond the advance window', () => {
    expect(generateSlots(RULES, '2026-12-26', NOW)).toEqual([]) // blackout
    expect(generateSlots(RULES, '2026-12-24', NOW)).toEqual([]) // past
    expect(generateSlots(RULES, '2027-02-01', NOW)).toEqual([]) // > 30 days
    expect(generateSlots(RULES, 'not-a-date', NOW)).toEqual([])
  })

  it('opens the full window on future dates and honours custom intervals', () => {
    const tomorrow = generateSlots(RULES, '2026-12-27', NOW)
    expect(tomorrow.filter((s) => s.windowName === 'Lunch').map((s) => s.time)).toEqual([
      '12:00',
      '12:30',
      '13:00',
      '13:30',
      '14:00',
      '14:30',
    ])
    const hourly = generateSlots({ ...RULES, slotIntervalMinutes: 60 }, '2026-12-27', NOW)
    expect(hourly.filter((s) => s.windowName === 'Lunch').map((s) => s.time)).toEqual([
      '12:00',
      '13:00',
      '14:00',
    ])
  })
})

describe('slot capacity rules', () => {
  it('allows a party that exactly fills the slot and blocks one cover over', () => {
    expect(isSlotAvailable(RULES, 20, 4)).toBe(true)
    expect(isSlotAvailable(RULES, 21, 4)).toBe(false)
    expect(isSlotAvailable(RULES, 0, 24 > RULES.maxPartySize ? 12 : 12)).toBe(true)
  })

  it('enforces minimum/maximum party size and integer covers', () => {
    expect(isSlotAvailable(RULES, 0, 13)).toBe(false)
    expect(isSlotAvailable(RULES, 0, 0)).toBe(false)
    expect(isSlotAvailable(RULES, 0, 2.5)).toBe(false)
    expect(isSlotAvailable({ ...RULES, minPartySize: 2 }, 0, 1)).toBe(false)
  })
})

describe('validateBookingSlot — public booking guard rails', () => {
  it('accepts a valid future booking', () => {
    expect(
      validateBookingSlot(
        RULES,
        { date: '2026-12-27', time: '20:00', partySize: 4 },
        20,
        NOW,
      ),
    ).toEqual({ ok: true })
  })

  it('reports each rejection with a guest-friendly reason', () => {
    const cases: Array<[Parameters<typeof validateBookingSlot>[1], number, string]> = [
      [{ date: '2026-12-24', time: '20:00', partySize: 2 }, 0, 'date_in_past'],
      [{ date: '2027-03-01', time: '20:00', partySize: 2 }, 0, 'too_far_ahead'],
      [{ date: '2026-12-26', time: '20:00', partySize: 2 }, 0, 'blackout_date'],
      [{ date: '2026-12-27', time: '20:15', partySize: 2 }, 0, 'invalid_slot'],
      [{ date: '2026-12-27', time: '20:00', partySize: 0 }, 0, 'party_too_small'],
      [{ date: '2026-12-27', time: '20:00', partySize: 13 }, 0, 'party_too_large'],
      [{ date: '2026-12-27', time: '20:00', partySize: 8 }, 20, 'slot_full'],
      [{ date: 'bad', time: '20:00', partySize: 2 }, 0, 'invalid_date'],
    ]
    for (const [input, covers, expected] of cases) {
      const result = validateBookingSlot(RULES, input, covers, NOW)
      expect(result, `${input.date} ${input.time}`).toEqual({ ok: false, error: expected })
    }
  })

  it('has guest-facing copy for every error code', () => {
    const codes = [
      'invalid_date',
      'date_in_past',
      'too_far_ahead',
      'blackout_date',
      'invalid_slot',
      'party_too_small',
      'party_too_large',
      'slot_full',
    ] as const
    for (const code of codes) {
      expect(BOOKING_ERROR_COPY[code].length).toBeGreaterThan(10)
    }
  })

  it('never offers a slot for today that is already in the past', () => {
    const result = validateBookingSlot(
      RULES,
      { date: '2026-12-25', time: '12:00', partySize: 2 },
      0,
      NOW,
    )
    expect(result).toEqual({ ok: false, error: 'invalid_slot' })
  })
})

describe('booking references', () => {
  it('creates DG-xxxxxx codes without ambiguous characters', () => {
    const code = bookingCode()
    expect(code).toMatch(/^DG-[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/)
    expect(code).not.toMatch(/[IO01]/)
  })
})
