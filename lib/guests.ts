import { addDaysToDateString, dateStringDiffDays, isValidDateString, istDateString } from '@/lib/format'

export const GUEST_TAGS = ['Regular', 'Weekend', 'Family', 'VIP', 'Corporate', 'Jain'] as const

export type GuestSegmentKey = 'all' | 'regulars' | 'lapsed' | 'birthdays' | 'high_party' | 'opted_in'

/**
 * Days until the next occurrence of a birthday/anniversary (0 = today, up to 366).
 * Works across the year boundary; returns null for missing/invalid dates.
 */
export function daysUntilAnnual(dateStr: string | null | undefined, today = istDateString()): number | null {
  if (!dateStr || !isValidDateString(dateStr)) return null
  const [, month, day] = dateStr.split('-')
  const year = Number(today.slice(0, 4))
  let next = `${year}-${month}-${day}`
  if (!isValidDateString(next)) return null
  if (dateStringDiffDays(today, next) < 0) next = `${year + 1}-${month}-${day}`
  return dateStringDiffDays(today, next)
}

export function isBirthdayThisWeek(dateStr: string | null | undefined, today = istDateString()): boolean {
  const days = daysUntilAnnual(dateStr, today)
  return days !== null && days < 7
}

export function isLapsed(lastVisitAt: Date | string | null | undefined, now = new Date(), days = 30): boolean {
  if (!lastVisitAt) return false
  const date = typeof lastVisitAt === 'string' ? new Date(lastVisitAt) : lastVisitAt
  return now.getTime() - date.getTime() >= days * 86_400_000
}

export type SegmentGuest = {
  id: string
  visitCount: number
  lastVisitAt: Date | null
  birthday: string | null
  marketingOptIn: boolean
  highParty?: boolean
  phone: string
}

export function matchesSegment(
  guest: SegmentGuest,
  segment: GuestSegmentKey,
  now = new Date(),
  today = istDateString(now),
): boolean {
  switch (segment) {
    case 'regulars':
      return guest.visitCount >= 2
    case 'lapsed':
      return isLapsed(guest.lastVisitAt, now, 30)
    case 'birthdays':
      return isBirthdayThisWeek(guest.birthday, today)
    case 'high_party':
      return Boolean(guest.highParty)
    case 'opted_in':
      return guest.marketingOptIn
    default:
      return true
  }
}

/** Next 7 days as ISO dates, used by segment copy. */
export function weekDates(today = istDateString()): string[] {
  return Array.from({ length: 7 }, (_, i) => addDaysToDateString(today, i))
}
