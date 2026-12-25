import {
  dateStringDiffDays,
  isValidDateString,
  istDateString,
  istMinutesOfDay,
  minutesToTimeLabel,
} from '@/lib/format'

export type SlotWindow = { name: string; start: string; end: string }

export type SlotRules = {
  slotIntervalMinutes: number
  maxCoversPerSlot: number
  maxPartySize: number
  minPartySize: number
  serviceWindows: SlotWindow[]
  blackoutDates: string[]
  advanceDays: number
}

export type Slot = {
  time: string
  label: string
  windowName: string
}

export const ACTIVE_BOOKING_STATUSES = ['confirmed', 'seated'] as const

function toMinutes(time: string): number {
  const [h, m] = time.split(':').map(Number)
  if (!Number.isFinite(h) || !Number.isFinite(m)) return Number.NaN
  return h * 60 + m
}

/**
 * Builds every bookable slot for a date from service windows + interval.
 * Slots on today's date that are less than 45 minutes away are dropped.
 */
export function generateSlots(rules: SlotRules, dateStr: string, now: Date = new Date()): Slot[] {
  if (!isValidDateString(dateStr)) return []
  const today = istDateString(now)
  const diff = dateStringDiffDays(today, dateStr)
  if (diff < 0 || diff > rules.advanceDays) return []
  if (rules.blackoutDates.includes(dateStr)) return []

  const interval = Math.max(15, rules.slotIntervalMinutes)
  const minAhead = diff === 0 ? istMinutesOfDay(now) + 45 : -1
  const slots: Slot[] = []

  for (const window of rules.serviceWindows) {
    let cursor = toMinutes(window.start)
    const end = toMinutes(window.end)
    if (!Number.isFinite(cursor) || !Number.isFinite(end)) continue
    while (cursor < end) {
      if (cursor >= minAhead) {
        slots.push({
          time: `${String(Math.floor(cursor / 60)).padStart(2, '0')}:${String(cursor % 60).padStart(2, '0')}`,
          label: minutesToTimeLabel(cursor),
          windowName: window.name,
        })
      }
      cursor += interval
    }
  }

  return slots.sort((a, b) => a.time.localeCompare(b.time))
}

/** Pure capacity rule: covers already held + this party must fit the slot. */
export function isSlotAvailable(rules: SlotRules, coversBooked: number, partySize: number): boolean {
  if (!Number.isInteger(partySize)) return false
  if (partySize < rules.minPartySize || partySize > rules.maxPartySize) return false
  return coversBooked + partySize <= rules.maxCoversPerSlot
}

export type BookingValidationError =
  | 'invalid_date'
  | 'date_in_past'
  | 'too_far_ahead'
  | 'blackout_date'
  | 'invalid_slot'
  | 'party_too_small'
  | 'party_too_large'
  | 'slot_full'

export function validateBookingSlot(
  rules: SlotRules,
  input: { date: string; time: string; partySize: number },
  coversBooked: number,
  now: Date = new Date(),
): { ok: true } | { ok: false; error: BookingValidationError } {
  if (!isValidDateString(input.date)) return { ok: false, error: 'invalid_date' }
  const today = istDateString(now)
  const diff = dateStringDiffDays(today, input.date)
  if (diff < 0) return { ok: false, error: 'date_in_past' }
  if (diff > rules.advanceDays) return { ok: false, error: 'too_far_ahead' }
  if (rules.blackoutDates.includes(input.date)) return { ok: false, error: 'blackout_date' }
  if (input.partySize < rules.minPartySize) return { ok: false, error: 'party_too_small' }
  if (input.partySize > rules.maxPartySize) return { ok: false, error: 'party_too_large' }
  const slots = generateSlots(rules, input.date, now)
  if (!slots.some((slot) => slot.time === input.time)) return { ok: false, error: 'invalid_slot' }
  if (!isSlotAvailable(rules, coversBooked, input.partySize)) return { ok: false, error: 'slot_full' }
  return { ok: true }
}

export const BOOKING_ERROR_COPY: Record<BookingValidationError, string> = {
  invalid_date: 'Please pick a valid date.',
  date_in_past: 'Bookings open from today onwards.',
  too_far_ahead: 'That date is beyond our booking window. Please call us instead.',
  blackout_date: 'We are closed for private events on that date.',
  invalid_slot: 'That time slot is no longer offered. Please pick another.',
  party_too_small: 'Please select at least 1 guest.',
  party_too_large: 'That party size needs our private dining team. Please send an enquiry.',
  slot_full: 'That slot just filled up. Please pick a nearby time.',
}

export function bookingCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  let code = ''
  for (let i = 0; i < 6; i++) code += alphabet[Math.floor(Math.random() * alphabet.length)]
  return `DG-${code}`
}
