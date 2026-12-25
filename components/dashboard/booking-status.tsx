import { cn } from '@/lib/utils'

export const BOOKING_STATUSES = ['confirmed', 'seated', 'completed', 'no_show', 'cancelled'] as const
export type BookingStatus = (typeof BOOKING_STATUSES)[number]

export const BOOKING_STATUS_LABEL: Record<BookingStatus, string> = {
  confirmed: 'Confirmed',
  seated: 'Seated',
  completed: 'Completed',
  no_show: 'No-show',
  cancelled: 'Cancelled',
}

export const BOOKING_STATUS_STYLE: Record<BookingStatus, string> = {
  confirmed: 'border-[#e6d6c3] bg-[#fbf7f2] text-[#5e4123]',
  seated: 'border-[#cde0cc] bg-[#f3f8f2] text-[#224d28]',
  completed: 'border-[#d7dde8] bg-[#f5f7fa] text-[#35445c]',
  no_show: 'border-[#e8cdd0] bg-[#fbf3f4] text-[#7a232b]',
  cancelled: 'border-line bg-stone/60 text-muted',
}

const STATUS_DOT: Record<BookingStatus, string> = {
  confirmed: 'bg-[#b37432]',
  seated: 'bg-[#2a7a3b]',
  completed: 'bg-[#5c6f8c]',
  no_show: 'bg-[#9b2c35]',
  cancelled: 'bg-[#9e908a]',
}

export const ENQUIRY_STATUS_LABEL: Record<string, string> = {
  new: 'New',
  contacted: 'Contacted',
  closed: 'Closed',
}

export function BookingStatusPill({ status, className }: { status: BookingStatus; className?: string }) {
  return (
    <span className={cn('dg-chip', BOOKING_STATUS_STYLE[status], className)}>
      <span aria-hidden="true" className={cn('size-1.5 rounded-full', STATUS_DOT[status])} />
      {BOOKING_STATUS_LABEL[status]}
    </span>
  )
}
