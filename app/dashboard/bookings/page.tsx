import Link from 'next/link'
import { headers } from 'next/headers'
import { and, asc, desc, eq } from 'drizzle-orm'
import { BookOpen, Phone } from 'lucide-react'
import { PageHeader } from '@/components/ui/brand'
import { WhatsAppIcon } from '@/components/ui/whatsapp-icon'
import { DatePicker } from '@/components/ui/date-picker'
import { TablePinBadge } from '@/components/dashboard/table-pin-badge'
import { ShiftBreakBar } from '@/components/dashboard/shift-break-bar'
import { getCurrentTablePin } from '@/lib/table-pin'
import { listActiveTableSessions } from '@/lib/services/orders'
import { formatInr } from '@/lib/format'
import { getMyActiveShift } from '@/lib/services/shifts'
import { ActionButton } from '@/components/dashboard/action-button'
import { CopyButton } from '@/components/dashboard/copy-button'
import { BookingRulesForm } from '@/components/dashboard/booking-rules-form'
import { BookingStatusPill, ENQUIRY_STATUS_LABEL } from '@/components/dashboard/booking-status'
import { db } from '@/lib/db'
import { bookings, enquiries, orders } from '@/lib/db/schema'
import { requireContext } from '@/lib/auth/context'
import { can } from '@/lib/permissions'
import { updateBookingStatus, updateEnquiryStatus } from '@/lib/actions/bookings'
import { DEFAULT_SLOT_RULES, getBookingSettingsRow, toSlotRules } from '@/lib/services/public'
import {
  addDaysToDateString,
  formatDateLabel,
  formatDateTimeIST,
  formatTimeLabel,
  isValidDateString,
  istDateString,
} from '@/lib/format'
import { formatPhoneDisplay } from '@/lib/phone'
import { resolveAppUrl, publicSiteUrl } from '@/lib/urls'

export const metadata = { title: 'Host stand' }
export const dynamic = 'force-dynamic'

const SOURCE_LABEL: Record<string, string> = {
  website: 'Website',
  whatsapp: 'WhatsApp',
  walk_in: 'Walk-in',
  phone: 'Phone',
  qr: 'QR / print',
}

const ENQUIRY_STYLE: Record<string, string> = {
  new: 'border-[#e6d6c3] bg-[#fbf7f2] text-[#5e4123]',
  contacted: 'border-[#d7dde8] bg-[#f5f7fa] text-[#35445c]',
  closed: 'border-line bg-stone/60 text-muted',
}

type Transition = {
  status: 'confirmed' | 'seated' | 'completed' | 'no_show' | 'cancelled'
  label: string
  variant: 'primary' | 'outline' | 'ghost'
}

const TRANSITIONS: Record<string, Transition[]> = {
  confirmed: [
    { status: 'seated', label: 'Seat guests', variant: 'primary' },
    { status: 'no_show', label: 'No-show', variant: 'outline' },
    { status: 'cancelled', label: 'Cancel', variant: 'ghost' },
  ],
  seated: [
    { status: 'completed', label: 'Complete visit', variant: 'primary' },
    { status: 'cancelled', label: 'Cancel', variant: 'ghost' },
  ],
  no_show: [{ status: 'confirmed', label: 'Undo no-show', variant: 'ghost' }],
  cancelled: [{ status: 'confirmed', label: 'Restore booking', variant: 'ghost' }],
  completed: [],
}

export default async function BookingsPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string; tab?: string }>
}) {
  const [params, context] = await Promise.all([
    searchParams,
    requireContext('bookings:read'),
  ])
  const { restaurant, role } = context
  const restaurantId = restaurant.id
  const today = istDateString()
  const date = params.date && isValidDateString(params.date) ? params.date : today
  const tab = params.tab === 'enquiries' ? 'enquiries' : 'bookings'
  const canWrite = can(role, 'bookings:write')
  const canEditRules = can(role, 'settings:write')

  const [dayBookings, enquiryRows, settingsRow, appUrl, myShift, activeTables, hostAssignedOrders] = await Promise.all([
    db
      .select()
      .from(bookings)
      .where(and(eq(bookings.restaurantId, restaurantId), eq(bookings.bookingDate, date)))
      .orderBy(asc(bookings.bookingTime), asc(bookings.createdAt)),
    db
      .select()
      .from(enquiries)
      .where(eq(enquiries.restaurantId, restaurantId))
      .orderBy(desc(enquiries.createdAt))
      .limit(60),
    getBookingSettingsRow(restaurantId),
    headers().then((h) => resolveAppUrl(h)),
    getMyActiveShift(restaurantId, context.user.id),
    listActiveTableSessions(restaurantId),
    db
      .select({
        id: orders.id,
        orderNumber: orders.orderNumber,
        tableLabel: orders.tableLabel,
        status: orders.status,
      })
      .from(orders)
      .where(and(eq(orders.restaurantId, restaurantId), eq(orders.assignedToUserId, context.user.id)))
      .orderBy(desc(orders.createdAt))
      .limit(10),
  ])
  const hostPendingTasks = hostAssignedOrders.filter(
    (o) => o.status === 'pending_verification' || o.status === 'ready',
  )

  const rules = settingsRow ? toSlotRules(settingsRow) : DEFAULT_SLOT_RULES
  const newEnquiries = enquiryRows.filter((row) => row.status === 'new').length
  const counts = {
    covers: dayBookings
      .filter((b) => ['confirmed', 'seated', 'completed'].includes(b.status))
      .reduce((sum, b) => sum + b.partySize, 0),
    confirmed: dayBookings.filter((b) => b.status === 'confirmed').length,
    seated: dayBookings.filter((b) => b.status === 'seated').length,
    completed: dayBookings.filter((b) => b.status === 'completed').length,
    no_show: dayBookings.filter((b) => b.status === 'no_show').length,
  }

  const prevDate = addDaysToDateString(date, -1)
  const nextDate = addDaysToDateString(date, 1)
  const bookingLink = `${publicSiteUrl(appUrl, restaurant.slug)}?book=1`
  const tablePin = getCurrentTablePin(restaurant.id)
  const waDigits = restaurant.whatsappNumber.replace(/\D/g, '')

  return (
    <div className="grid gap-4">
      <PageHeader
        title={date === today ? 'Tonight’s book' : `Service on ${formatDateLabel(date)}`}
        description="Seat guests, close visits, and log no-shows across the evening."
        actions={
          <>
            <ShiftBreakBar initialShift={myShift} roleLabel="Host" compact />
            <TablePinBadge pin={tablePin.pin} minutesRemaining={tablePin.minutesRemaining} />
            <Link href="/dashboard/manual?role=host" className="dg-btn dg-btn-outline dg-btn-sm">
              <BookOpen className="size-3.5" aria-hidden="true" />
              Guide
            </Link>
            <Link href={`/dashboard/bookings?tab=enquiries`} className="dg-btn dg-btn-outline dg-btn-sm">
              Enquiries {newEnquiries > 0 ? `(${newEnquiries})` : ''}
            </Link>
          </>
        }
      />

      {hostPendingTasks.length > 0 ? (
        <section className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#e6d6c3] bg-[#fbf7f2] px-3.5 py-2.5">
          <p className="text-[12.5px] font-semibold text-[#7a4b1f]">
            Floor assist needed ({hostPendingTasks.length}) — waiters are busy
          </p>
          <div className="flex flex-wrap gap-1.5">
            {hostPendingTasks.map((t) => (
              <span
                key={t.id}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#e6d6c3] bg-white px-2.5 py-1 text-[11.5px] font-medium text-ink tabular-nums"
              >
                Table {t.tableLabel} · {t.orderNumber} ({t.status === 'ready' ? 'Ready' : 'Verify'})
              </span>
            ))}
          </div>
        </section>
      ) : null}

      {activeTables.some((t) => t.status === 'bill_requested') ? (
        <section className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#e8cdd0] bg-[#fbf3f4] px-3.5 py-2.5">
          <p className="text-[12.5px] font-semibold text-[#7a1620]">
            Bill requested — open to print or mark paid
          </p>
          <div className="flex flex-wrap gap-1.5">
            {activeTables
              .filter((t) => t.status === 'bill_requested')
              .map((t) => (
                <Link
                  key={t.id}
                  href={`/dashboard/tables/${t.id}/bill`}
                  target="_blank"
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#e0b8bc] bg-white px-2.5 py-1 text-[11.5px] font-semibold text-ink tabular-nums hover:border-red"
                >
                  Table {t.tableLabel} · {formatInr(t.totalInr)} → Bill
                </Link>
              ))}
          </div>
        </section>
      ) : null}

      <section className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-white px-3.5 py-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={`/dashboard/bookings?date=${prevDate}&tab=${tab}`}
            className="dg-btn dg-btn-outline dg-btn-sm"
            aria-label={`Previous day, ${formatDateLabel(prevDate)}`}
          >
            ← {formatDateLabel(prevDate)}
          </Link>
          <form method="get" className="flex items-center gap-2">
            <input type="hidden" name="tab" value={tab} />
            <label htmlFor="host-date" className="sr-only">
              Choose service date
            </label>
            <DatePicker
              id="host-date"
              name="date"
              defaultValue={date}
              compact
              clearable={false}
              submitOnSelect
              className="w-[155px]"
            />
          </form>
          <Link
            href={`/dashboard/bookings?date=${nextDate}&tab=${tab}`}
            className="dg-btn dg-btn-outline dg-btn-sm"
            aria-label={`Next day, ${formatDateLabel(nextDate)}`}
          >
            {formatDateLabel(nextDate)} →
          </Link>
          {date !== today ? (
            <Link href={`/dashboard/bookings?tab=${tab}`} className="text-[13px] font-bold text-red underline underline-offset-4">
              Back to today
            </Link>
          ) : null}
        </div>
        <div className="flex items-center gap-2">
          <span className="hidden text-[12px] text-muted sm:inline">Book link</span>
          <CopyButton value={bookingLink} label="Copy booking link" />
        </div>
      </section>

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Host stand views">
        <Link
          role="tab"
          aria-selected={tab === 'bookings'}
          href={`/dashboard/bookings?date=${date}&tab=bookings`}
          className={
            tab === 'bookings'
              ? 'rounded-full border border-ink bg-ink px-4 py-2 text-[13px] font-semibold text-paper'
              : 'rounded-full border border-line bg-white px-4 py-2 text-[13px] font-semibold hover:border-rose'
          }
        >
          Bookings · {dayBookings.length}
        </Link>
        <Link
          role="tab"
          aria-selected={tab === 'enquiries'}
          href={`/dashboard/bookings?date=${date}&tab=enquiries`}
          className={
            tab === 'enquiries'
              ? 'rounded-full border border-ink bg-ink px-4 py-2 text-[13px] font-semibold text-paper'
              : 'rounded-full border border-line bg-white px-4 py-2 text-[13px] font-semibold hover:border-rose'
          }
        >
          Private dining &amp; catering {newEnquiries > 0 ? `· ${newEnquiries} new` : ''}
        </Link>
      </div>

      {tab === 'bookings' ? (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            {[
              { label: 'Covers', value: counts.covers },
              { label: 'Confirmed', value: counts.confirmed },
              { label: 'Seated', value: counts.seated },
              { label: 'Completed', value: counts.completed },
              { label: 'No-shows', value: counts.no_show },
            ].map((tile) => (
              <div key={tile.label} className="dg-card p-4">
                <p className="text-[11px] font-bold uppercase tracking-[0.055em] text-muted">{tile.label}</p>
                <p className="mt-1.5 text-[30px] font-bold leading-none tracking-[-0.05em]">{tile.value}</p>
              </div>
            ))}
          </div>

          {dayBookings.length === 0 ? (
            <div className="dg-card p-8 text-center">
              <h2 className="text-[24px]">No bookings for {formatDateLabel(date)}</h2>
              <p className="mx-auto mt-2 max-w-md text-[14px] text-muted">
                Share your booking link or table QR to fill the room. Guests can book a table in under a
                minute.
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                <CopyButton value={bookingLink} label="Copy booking link" className="dg-btn dg-btn-primary dg-btn-sm" />
                <Link href="/dashboard/qr" className="dg-btn dg-btn-outline dg-btn-sm">
                  Open QR Studio
                </Link>
              </div>
            </div>
          ) : (
            <ul className="grid gap-3">
              {dayBookings.map((booking) => {
                const transitions = canWrite ? TRANSITIONS[booking.status] ?? [] : []
                const waMessage = `Hi ${booking.guestName}, this is ${restaurant.name} about your table for ${booking.partySize} today at ${formatTimeLabel(booking.bookingTime)} (ref ${booking.code}).`
                return (
                  <li key={booking.id} className="dg-card p-4 sm:p-5">
                    <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
                      <div className="flex w-[92px] shrink-0 flex-col">
                        <span className="text-[24px] font-bold leading-none tracking-[-0.04em] tabular-nums">
                          {formatTimeLabel(booking.bookingTime)}
                        </span>
                        <span className="mt-1 text-[12px] font-semibold text-muted">
                          {booking.partySize} {booking.partySize === 1 ? 'guest' : 'guests'}
                        </span>
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
                          <h2 className="text-[18px] leading-tight">{booking.guestName}</h2>
                          <BookingStatusPill status={booking.status} />
                          <span className="dg-chip border-line bg-paper">{SOURCE_LABEL[booking.source] ?? booking.source}</span>
                          {booking.occasion ? (
                            <span className="dg-chip border-pink-line bg-pink">{booking.occasion}</span>
                          ) : null}
                          {booking.remindedAt ? (
                            <span className="dg-chip border-green-line bg-green">Reminder sent</span>
                          ) : null}
                          {booking.followUpSentAt ? (
                            <span className="dg-chip border-green-line bg-green">Check-in sent</span>
                          ) : null}
                        </div>
                        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[13px]">
                          <a href={`tel:${booking.guestPhone}`} className="inline-flex items-center gap-1.5 font-semibold hover:text-red">
                            <Phone className="size-3.5" aria-hidden="true" />
                            {formatPhoneDisplay(booking.guestPhone)}
                          </a>
                          <a
                            href={`https://wa.me/${booking.guestPhone.replace(/\D/g, '')}?text=${encodeURIComponent(waMessage)}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 font-semibold hover:text-red"
                          >
                            <WhatsAppIcon className="size-3.5" />
                            WhatsApp guest
                          </a>
                          <span className="text-muted">Ref {booking.code}</span>
                          {booking.guestEmail ? <span className="truncate text-muted">{booking.guestEmail}</span> : null}
                        </div>
                        {booking.notes ? (
                          <p className="mt-2 rounded-xl border border-peach-line bg-peach px-3 py-2 text-[13px]">
                            <strong className="font-semibold">Note:</strong> {booking.notes}
                          </p>
                        ) : null}
                      </div>

                      {transitions.length > 0 ? (
                        <div className="flex flex-wrap gap-2 lg:justify-end">
                          {transitions.map((transition) => (
                            <ActionButton
                              key={transition.status}
                              action={updateBookingStatus.bind(null, booking.id, transition.status)}
                              label={transition.label}
                              pendingLabel="Updating…"
                              ariaLabel={`${transition.label} for ${booking.guestName}`}
                              className={
                                transition.variant === 'primary'
                                  ? 'dg-btn dg-btn-primary dg-btn-sm'
                                  : transition.variant === 'outline'
                                    ? 'dg-btn dg-btn-outline dg-btn-sm'
                                    : 'rounded-full border border-line px-3 py-1.5 text-[12px] font-semibold text-muted hover:border-ink hover:text-ink'
                              }
                            />
                          ))}
                        </div>
                      ) : null}
                    </div>
                  </li>
                )
              })}
            </ul>
          )}

          {canEditRules ? (
            <section className="dg-card p-5 sm:p-6">
              <h2 className="text-[24px]">Booking rules &amp; capacity</h2>
              <p className="mt-1 max-w-2xl text-[14px] text-muted">
                These rules power the 3-step booking form on your public page. Covers already held in a
                slot are counted before a new party can take it.
              </p>
              <div className="mt-5">
                <BookingRulesForm
                  initial={{
                    slotIntervalMinutes: rules.slotIntervalMinutes,
                    maxCoversPerSlot: rules.maxCoversPerSlot,
                    minPartySize: rules.minPartySize,
                    maxPartySize: rules.maxPartySize,
                    advanceDays: rules.advanceDays,
                    serviceWindows: rules.serviceWindows,
                    blackoutDates: rules.blackoutDates,
                  }}
                />
              </div>
            </section>
          ) : null}
        </>
      ) : (
        <section className="grid gap-3">
          {enquiryRows.length === 0 ? (
            <div className="dg-card p-8 text-center">
              <h2 className="text-[24px]">No enquiries yet</h2>
              <p className="mx-auto mt-2 max-w-md text-[14px] text-muted">
                Private dining, catering and large-party requests from your public page land here with
                phone, date and guest count.
              </p>
            </div>
          ) : (
            enquiryRows.map((enquiry) => {
              const waReply = `Hi ${enquiry.name}, this is ${restaurant.name} about your ${enquiry.kind.toLowerCase()} enquiry${enquiry.preferredDate ? ` for ${formatDateLabel(enquiry.preferredDate)}` : ''}.`
              const actions: Array<{ status: 'new' | 'contacted' | 'closed'; label: string; primary?: boolean }> =
                enquiry.status === 'new'
                  ? [
                      { status: 'contacted', label: 'Mark contacted', primary: true },
                      { status: 'closed', label: 'Close' },
                    ]
                  : enquiry.status === 'contacted'
                    ? [
                        { status: 'closed', label: 'Close enquiry', primary: true },
                        { status: 'new', label: 'Move back to new' },
                      ]
                    : [{ status: 'new', label: 'Reopen' }]

              return (
                <article key={enquiry.id} className="dg-card p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-[19px] leading-tight">{enquiry.name}</h2>
                        <span className={`dg-chip ${ENQUIRY_STYLE[enquiry.status] ?? ''}`}>
                          {ENQUIRY_STATUS_LABEL[enquiry.status] ?? enquiry.status}
                        </span>
                        <span className="dg-chip border-line bg-paper">{enquiry.kind}</span>
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px]">
                        <a href={`tel:${enquiry.phone}`} className="inline-flex items-center gap-1.5 font-semibold hover:text-red">
                          <Phone className="size-3.5" aria-hidden="true" /> {formatPhoneDisplay(enquiry.phone)}
                        </a>
                        {enquiry.email ? <span className="text-muted">{enquiry.email}</span> : null}
                        {enquiry.preferredDate ? (
                          <span className="text-muted">Preferred: {formatDateLabel(enquiry.preferredDate, { year: true })}</span>
                        ) : null}
                        {enquiry.partySize ? <span className="text-muted">{enquiry.partySize} guests</span> : null}
                        <span className="text-muted">via {enquiry.source ?? 'website'}</span>
                        <span className="text-muted">{formatDateTimeIST(enquiry.createdAt)}</span>
                      </div>
                    </div>
                    {canWrite ? (
                      <div className="flex flex-wrap gap-2">
                        {actions.map((action) => (
                          <ActionButton
                            key={action.status}
                            action={updateEnquiryStatus.bind(null, enquiry.id, action.status)}
                            label={action.label}
                            pendingLabel="Updating…"
                            ariaLabel={`${action.label} — ${enquiry.name}`}
                            className={action.primary ? 'dg-btn dg-btn-primary dg-btn-sm' : 'dg-btn dg-btn-outline dg-btn-sm'}
                          />
                        ))}
                      </div>
                    ) : null}
                  </div>
                  <p className="mt-3 rounded-xl border border-line bg-paper px-3.5 py-3 text-[14px] leading-relaxed">
                    {enquiry.message}
                  </p>
                  <div className="mt-3">
                    <a
                      href={`https://wa.me/${enquiry.phone.replace(/\D/g, '')}?text=${encodeURIComponent(waReply)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="dg-btn dg-btn-soft dg-btn-sm"
                    >
                      <WhatsAppIcon className="size-3.5" /> Reply on WhatsApp
                    </a>
                  </div>
                </article>
              )
            })
          )}
        </section>
      )}
    </div>
  )
}
