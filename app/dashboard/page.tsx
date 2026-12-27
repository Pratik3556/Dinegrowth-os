import Link from 'next/link'
import {
  ArrowUpRight,
  CalendarCheck2,
  Inbox,
  Star,
  Ticket,
  Users,
} from 'lucide-react'
import { PageHeader } from '@/components/ui/brand'
import { TablePinBadge } from '@/components/dashboard/table-pin-badge'
import { BookingStatusPill } from '@/components/dashboard/booking-status'
import { getCurrentTablePin } from '@/lib/table-pin'
import { requireContext } from '@/lib/auth/context'
import { getDashboardMetrics } from '@/lib/services/dashboard'
import { listActiveTableSessions } from '@/lib/services/orders'
import {
  formatDateLabel,
  formatDateTimeIST,
  formatInr,
  formatTimeLabel,
  istDateString,
  istTimeString,
} from '@/lib/format'
import { brevoConfigured } from '@/lib/email/config'
import { zacxIsConfigured } from '@/lib/whatsapp'

export const metadata = { title: 'Home' }
export const dynamic = 'force-dynamic'

function greeting(): string {
  const hour = Number(istTimeString().slice(0, 2))
  if (hour < 12) return 'Good morning'
  if (hour < 17) return 'Good afternoon'
  return 'Good evening'
}

export default async function DashboardHome({
  searchParams,
}: {
  searchParams: Promise<{ denied?: string }>
}) {
  const [{ denied }, context] = await Promise.all([searchParams, requireContext('dashboard:read')])
  const { restaurant, user, role } = context
  const [metrics, activeTables] = await Promise.all([
    getDashboardMetrics(restaurant.id),
    listActiveTableSessions(restaurant.id),
  ])
  const tablePin = getCurrentTablePin(restaurant.id)

  const firstName = user.name?.split(' ')[0] ?? 'there'
  const maxGuestDay = Math.max(1, ...metrics.newGuestsByDay.map((d) => d.value))
  const topChannels = metrics.channelStats.slice(0, 4)
  const maxChannel = Math.max(1, ...topChannels.map((c) => c.clicks || c.conversions))

  const integrations = [
    {
      label: 'Brevo email',
      status: brevoConfigured() ? 'Live' : 'Setup pending',
      tone: brevoConfigured() ? 'ok' : 'warn',
      detail: brevoConfigured() ? 'Booking confirmations & OTP emails live' : 'Add BREVO_API_KEY to send emails',
    },
    {
      label: 'Zacx WhatsApp',
      status: zacxIsConfigured() ? 'Live' : 'Setup pending',
      tone: zacxIsConfigured() ? 'ok' : 'warn',
      detail: zacxIsConfigured()
        ? 'Connected via Zacx Public API v1 (single central number)'
        : 'Add ZACX_API_KEY & ZACX_WABA_NUMBER to send messages',
    },
    {
      label: 'Google review link',
      status: restaurant.googleReviewUrl ? 'Ready' : 'Setup pending',
      tone: restaurant.googleReviewUrl ? 'ok' : 'warn',
      detail: restaurant.googleReviewUrl ? 'Connected to review page' : 'Add link in Settings',
    },
    {
      label: 'Automated crons',
      status: process.env.CRON_SECRET ? 'Ready' : 'Setup pending',
      tone: process.env.CRON_SECRET ? 'ok' : 'warn',
      detail: process.env.CRON_SECRET ? 'Reminders & digest armed' : 'Set CRON_SECRET to enable',
    },
  ]

  return (
    <div className="grid gap-7">
      <PageHeader
        eyebrow={`${formatDateLabel(metrics.today, { year: true })} · ${restaurant.name}`}
        title={`${greeting()}, ${firstName}.`}
        description={
          role === 'owner'
            ? 'Your floor at a glance — tonight’s covers, guest growth, enquiries and top channels.'
            : 'Today’s service across the host stand and guest book.'
        }
        actions={
          <>
            <TablePinBadge pin={tablePin.pin} minutesRemaining={tablePin.minutesRemaining} />
            <Link href="/dashboard/bookings" className="dg-btn dg-btn-primary dg-btn-sm">
              Open host stand
            </Link>
            <Link href="/dashboard/links" className="dg-btn dg-btn-outline dg-btn-sm">
              All links
            </Link>
          </>
        }
      />

      {denied ? (
        <p
          role="alert"
          className="rounded-xl border border-[#e8cdd0] bg-[#fbf3f4] px-4 py-3 text-[13px] font-medium text-ink"
        >
          Your role does not have access to that page. Ask the owner if you need it.
        </p>
      ) : null}

      {/* Minimal 4-card KPI strip */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Link href="/dashboard/bookings" className="dg-card dg-card-lift group flex flex-col justify-between p-5">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-semibold uppercase tracking-[0.09em] text-muted">
              Today&apos;s covers
            </p>
            <CalendarCheck2 className="size-4 text-red/75" strokeWidth={1.75} aria-hidden="true" />
          </div>
          <p className="mt-4 font-mono text-[34px] font-semibold leading-none tracking-[-0.04em] text-ink tabular-nums">
            {metrics.coversToday}
          </p>
          <p className="mt-2.5 flex items-center justify-between text-[12.5px] text-muted">
            <span>
              {metrics.bookingsToday} {metrics.bookingsToday === 1 ? 'booking' : 'bookings'} ·{' '}
              {metrics.tonight.length} left
            </span>
            <ArrowUpRight className="size-3.5 opacity-0 transition-opacity group-hover:opacity-100" aria-hidden="true" />
          </p>
        </Link>

        <Link href="/dashboard/bookings?tab=enquiries" className="dg-card dg-card-lift group flex flex-col justify-between p-5">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-semibold uppercase tracking-[0.09em] text-muted">
              Open enquiries
            </p>
            <Inbox className="size-4 text-muted" strokeWidth={1.75} aria-hidden="true" />
          </div>
          <p className="mt-4 font-mono text-[34px] font-semibold leading-none tracking-[-0.04em] text-ink tabular-nums">
            {metrics.pendingEnquiries}
          </p>
          <p className="mt-2.5 flex items-center justify-between text-[12.5px] text-muted">
            <span>Private dining &amp; catering</span>
            <ArrowUpRight className="size-3.5 opacity-0 transition-opacity group-hover:opacity-100" aria-hidden="true" />
          </p>
        </Link>

        <Link href="/dashboard/guests" className="dg-card dg-card-lift group flex flex-col justify-between p-5">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-semibold uppercase tracking-[0.09em] text-muted">
              New guests · 30d
            </p>
            <Users className="size-4 text-muted" strokeWidth={1.75} aria-hidden="true" />
          </div>
          <p className="mt-4 font-mono text-[34px] font-semibold leading-none tracking-[-0.04em] text-ink tabular-nums">
            {metrics.newGuests30d}
          </p>
          <p className="mt-2.5 flex items-center justify-between text-[12.5px] text-muted">
            <span>+91 phone-first profiles</span>
            <ArrowUpRight className="size-3.5 opacity-0 transition-opacity group-hover:opacity-100" aria-hidden="true" />
          </p>
        </Link>

        <Link href="/dashboard/reviews" className="dg-card dg-card-lift group flex flex-col justify-between p-5">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-semibold uppercase tracking-[0.09em] text-muted">
              Review clicks · 30d
            </p>
            <Star className="size-4 text-muted" strokeWidth={1.75} aria-hidden="true" />
          </div>
          <p className="mt-4 font-mono text-[34px] font-semibold leading-none tracking-[-0.04em] text-ink tabular-nums">
            {metrics.reviewClicks30d}
          </p>
          <p className="mt-2.5 flex items-center justify-between text-[12.5px] text-muted">
            <span>
              {metrics.feedback30d.total > 0
                ? `${metrics.feedback30d.average.toFixed(1)} / 5 avg · ${metrics.feedback30d.total} rated`
                : 'No ratings yet'}
            </span>
            <ArrowUpRight className="size-3.5 opacity-0 transition-opacity group-hover:opacity-100" aria-hidden="true" />
          </p>
        </Link>
      </div>

      {/* Live Reserved Tables & Open Bills */}
      {activeTables.length > 0 ? (
        <section className="dg-card overflow-hidden">
          <div className="flex items-center justify-between border-b border-line px-6 py-4">
            <div>
              <h2 className="text-[16px] font-semibold text-ink">
                Reserved tables &amp; bills ({activeTables.length})
              </h2>
              <p className="text-[12px] text-muted">
                Active dine-in tables. Open any bill to print or mark as paid to free the table.
              </p>
            </div>
            <Link href="/dashboard/waiter" className="text-[12.5px] font-semibold text-red underline underline-offset-4">
              Waiter Portal
            </Link>
          </div>
          <div className="grid gap-3 p-5 sm:grid-cols-2 xl:grid-cols-4">
            {activeTables.map((sess) => {
              const billReq = sess.status === 'bill_requested'
              return (
                <div
                  key={sess.id}
                  className={
                    billReq
                      ? 'rounded-xl border border-[#e0b8bc] bg-[#fbf0f1] p-4'
                      : 'rounded-xl border border-line bg-paper/60 p-4'
                  }
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[14px] font-bold text-ink">Table {sess.tableLabel}</span>
                    <span className={billReq ? 'dg-chip bg-white font-semibold text-red' : 'dg-chip bg-white'}>
                      {billReq ? 'Bill requested' : 'Reserved'}
                    </span>
                  </div>
                  <p className="mt-1.5 truncate text-[12.5px] text-muted">
                    {sess.guestName || 'Guest'}
                    {sess.guestPhone ? ` · ${sess.guestPhone}` : ''}
                  </p>
                  <div className="mt-3 flex items-center justify-between gap-2">
                    <span className="font-mono text-[15px] font-bold text-ink">{formatInr(sess.totalInr)}</span>
                    <Link
                      href={`/dashboard/tables/${sess.id}/bill`}
                      target="_blank"
                      className="dg-btn dg-btn-outline dg-btn-sm bg-white"
                    >
                      Open bill
                    </Link>
                  </div>
                </div>
              )
            })}
          </div>
        </section>
      ) : null}

      {/* Main 12-column grid */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Left column: Tonight's host stand + Guest acquisition chart */}
        <div className="grid gap-5 lg:col-span-7">
          <section className="dg-card overflow-hidden">
            <div className="flex items-center justify-between border-b border-line px-6 py-4">
              <div>
                <h2 className="text-[16px] font-semibold text-ink">Tonight&apos;s host stand</h2>
                <p className="text-[12px] text-muted">
                  {metrics.tonight.length > 0
                    ? `${metrics.tonight.length} ${metrics.tonight.length === 1 ? 'table' : 'tables'} awaiting seating or completion`
                    : 'All reservations handled for today'}
                </p>
              </div>
              <Link href="/dashboard/bookings" className="text-[12.5px] font-semibold text-red hover:underline underline-offset-4">
                View all
              </Link>
            </div>
            {metrics.tonight.length === 0 ? (
              <p className="px-6 py-8 text-center text-[13.5px] text-muted">
                No open tables left today. Share your booking link or QR to fill tomorrow.
              </p>
            ) : (
              <ul className="divide-y divide-[#efeae3]">
                {metrics.tonight.map((booking) => (
                  <li
                    key={booking.id}
                    className="flex items-center gap-4 px-6 py-3.5 transition-colors hover:bg-[#faf8f5]"
                  >
                    <span className="w-[68px] shrink-0 font-mono text-[12.5px] font-medium tabular-nums text-muted">
                      {formatTimeLabel(booking.bookingTime)}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14px] font-semibold text-ink">
                        {booking.guestName}
                      </span>
                      <span className="block truncate text-[12px] text-muted">
                        {booking.partySize} {booking.partySize === 1 ? 'guest' : 'guests'}
                        {booking.occasion ? ` · ${booking.occasion}` : ''}
                        {booking.source !== 'website' ? ` · ${booking.source}` : ''}
                      </span>
                    </span>
                    <BookingStatusPill status={booking.status} />
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="dg-card p-6">
            <div className="flex items-baseline justify-between gap-3">
              <div>
                <h2 className="text-[16px] font-semibold text-ink">Guest growth</h2>
                <p className="text-[12px] text-muted">New profiles captured over the last 14 days</p>
              </div>
              <Link href="/dashboard/guests" className="text-[12.5px] font-semibold text-red hover:underline underline-offset-4">
                Guest book
              </Link>
            </div>
            <div
              className="mt-6 flex h-28 items-end gap-1.5 border-b border-line pb-2"
              role="img"
              aria-label="New guests per day over the last 14 days"
            >
              {metrics.newGuestsByDay.map((day) => {
                const height = Math.max(6, Math.round((day.value / maxGuestDay) * 100))
                return (
                  <div
                    key={day.day}
                    title={`${formatDateLabel(day.day)}: ${day.value} guest${day.value === 1 ? '' : 's'}`}
                    className="group flex h-full flex-1 flex-col justify-end"
                  >
                    <span
                      className={
                        day.value > 0
                          ? 'w-full rounded-t-[4px] bg-red/85 transition-colors duration-150 group-hover:bg-red'
                          : 'w-full rounded-t-[4px] bg-stone transition-colors duration-150 group-hover:bg-line'
                      }
                      style={{ height: `${height}%` }}
                    />
                  </div>
                )
              })}
            </div>
            <div className="mt-2.5 flex items-center justify-between text-[11.5px] text-muted">
              <span>{formatDateLabel(metrics.newGuestsByDay[0]?.day ?? metrics.today)}</span>
              <span>Today</span>
            </div>
          </section>
        </div>

        {/* Right column: Enquiries + Top channels + Vouchers */}
        <div className="grid gap-5 lg:col-span-5">
          <section className="dg-card p-6">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-[16px] font-semibold text-ink">Channel attribution</h2>
              <Link href="/dashboard/analytics" className="text-[12.5px] font-semibold text-red hover:underline underline-offset-4">
                Details
              </Link>
            </div>
            {topChannels.length === 0 ? (
              <p className="mt-4 rounded-xl bg-paper px-4 py-3 text-[13px] text-muted">
                No tracked links clicked yet. Create a link in QR Studio or Analytics.
              </p>
            ) : (
              <div className="mt-5 grid gap-4">
                {topChannels.map((channel, index) => {
                  const pct = Math.max(5, Math.round(((channel.clicks || channel.conversions) / maxChannel) * 100))
                  return (
                    <div key={channel.channel}>
                      <div className="flex items-baseline justify-between gap-2 text-[13px]">
                        <span className="font-medium text-ink">{channel.label}</span>
                        <span className="font-mono text-[12px] text-muted tabular-nums">
                          <strong className="font-semibold text-ink">{channel.conversions}</strong> booked · {channel.clicks} clicks
                        </span>
                      </div>
                      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-stone">
                        <div
                          className={index === 0 ? 'h-full rounded-full bg-red' : 'h-full rounded-full bg-ink/35'}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </section>

          <section className="dg-card p-6">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-[16px] font-semibold text-ink">Pending enquiries</h2>
              <Link href="/dashboard/bookings?tab=enquiries" className="text-[12.5px] font-semibold text-red hover:underline underline-offset-4">
                Open inbox
              </Link>
            </div>
            {metrics.latestEnquiries.length > 0 ? (
              <ul className="mt-4 divide-y divide-[#efeae3]">
                {metrics.latestEnquiries.map((enquiry) => (
                  <li key={enquiry.id} className="flex items-center justify-between gap-3 py-3 first:pt-1 last:pb-0">
                    <span className="min-w-0">
                      <span className="block truncate text-[13.5px] font-semibold text-ink">{enquiry.name}</span>
                      <span className="block truncate text-[12px] text-muted">
                        {enquiry.kind} · {enquiry.partySize ? `${enquiry.partySize} guests` : 'General'}
                      </span>
                    </span>
                    <span className="shrink-0 font-mono text-[11px] text-muted tabular-nums">
                      {formatDateTimeIST(enquiry.createdAt)}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-4 rounded-xl bg-paper px-4 py-3 text-[13px] text-muted">
                All caught up. New private dining requests appear here immediately.
              </p>
            )}
          </section>

          <section className="dg-card flex items-center justify-between gap-4 p-6">
            <div className="flex items-center gap-3.5">
              <span className="flex size-10 items-center justify-center rounded-xl border border-line bg-paper text-red">
                <Ticket className="size-4.5" strokeWidth={1.75} aria-hidden="true" />
              </span>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.09em] text-muted">
                  Vouchers at desk
                </p>
                <p className="mt-0.5 text-[14px] font-semibold text-ink">
                  <span className="font-mono tabular-nums">{metrics.vouchers.active}</span> active ·{' '}
                  <span className="font-mono tabular-nums">{metrics.vouchers.redeemed30d}</span> redeemed
                </p>
              </div>
            </div>
            <Link href="/dashboard/vouchers" className="dg-btn dg-btn-outline dg-btn-sm">
              Redeem
            </Link>
          </section>
        </div>
      </div>

      {/* Bottom strip: Outbound logs & Growth rails */}
      <div className="grid gap-5 lg:grid-cols-12">
        <section className="dg-card overflow-hidden lg:col-span-7">
          <div className="flex items-center justify-between border-b border-line px-6 py-4">
            <h2 className="text-[16px] font-semibold text-ink">Recent messages</h2>
            <Link href="/dashboard/automation" className="text-[12.5px] font-semibold text-red hover:underline underline-offset-4">
              Automation log
            </Link>
          </div>
          {metrics.recentLogs.length === 0 ? (
            <p className="px-6 py-7 text-center text-[13px] text-muted">
              Confirmations, T-2h reminders and check-ins will appear here.
            </p>
          ) : (
            <ul className="divide-y divide-[#efeae3]">
              {metrics.recentLogs.map((log) => (
                <li key={log.id} className="flex items-center gap-3.5 px-6 py-3">
                  <span className="rounded-md border border-line bg-paper px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-muted">
                    {log.channel}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-medium text-ink">
                      {log.subject || log.bodyPreview || log.kind}
                    </span>
                    <span className="block truncate text-[11.5px] text-muted">
                      {log.kind.replace(/_/g, ' ')} → {log.toAddress}
                    </span>
                  </span>
                  <span className="shrink-0 font-mono text-[11px] text-muted tabular-nums">
                    {formatDateTimeIST(log.createdAt)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="dg-card p-6 lg:col-span-5">
          <h2 className="text-[16px] font-semibold text-ink">System status</h2>
          <ul className="mt-4 divide-y divide-[#efeae3]">
            {integrations.map((item) => (
              <li key={item.label} className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                <div className="min-w-0">
                  <p className="text-[13px] font-medium text-ink">{item.label}</p>
                  <p className="truncate text-[11.5px] text-muted">{item.detail}</p>
                </div>
                <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-line bg-paper px-2.5 py-0.5 text-[11px] font-semibold text-ink">
                  <span
                    aria-hidden="true"
                    className={
                      item.tone === 'ok'
                        ? 'size-1.5 rounded-full bg-[#2a7a3b]'
                        : item.tone === 'soon'
                          ? 'size-1.5 rounded-full bg-[#6f605b]'
                          : 'size-1.5 rounded-full bg-[#b37432]'
                    }
                  />
                  {item.status}
                </span>
              </li>
            ))}
          </ul>
          {metrics.feedback30d.low > 0 ? (
            <Link
              href="/dashboard/reviews"
              className="mt-4 block rounded-xl border border-[#e8cdd0] bg-[#fbf3f4] px-3.5 py-2.5 text-[12px] font-medium text-[#7a232b] transition-colors hover:bg-[#f7e7e9]"
            >
              {metrics.feedback30d.low} private low {metrics.feedback30d.low === 1 ? 'rating' : 'ratings'} waiting for follow-up →
            </Link>
          ) : null}
        </section>
      </div>

      <p className="text-[11.5px] text-muted">
        Live data for {istDateString()}. All numbers refresh on visit.
      </p>
    </div>
  )
}
