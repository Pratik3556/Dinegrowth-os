import Link from 'next/link'
import { count, eq } from 'drizzle-orm'
import {
  ArrowUpRight,
  CalendarCheck2,
  Inbox,
  Sparkles,
  Star,
  Ticket,
  Users,
} from 'lucide-react'
import { db } from '@/lib/db'
import { menuItems, restaurantTables } from '@/lib/db/schema'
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
  const [metrics, activeTables, tableCountRows, dishCountRows] = await Promise.all([
    getDashboardMetrics(restaurant.id),
    listActiveTableSessions(restaurant.id),
    db
      .select({ value: count() })
      .from(restaurantTables)
      .where(eq(restaurantTables.restaurantId, restaurant.id)),
    db
      .select({ value: count() })
      .from(menuItems)
      .where(eq(menuItems.restaurantId, restaurant.id)),
  ])
  const tablePin = getCurrentTablePin(restaurant.id)
  const brandingObj = (restaurant.branding as Record<string, unknown>) ?? {}
  const showQuickSetup =
    (role === 'owner' || role === 'manager') &&
    !brandingObj.quickSetupCompletedAt &&
    (Number(tableCountRows[0]?.value ?? 0) === 0 || Number(dishCountRows[0]?.value ?? 0) === 0)

  const firstName = user.name?.split(' ')[0] ?? 'there'
  const maxGuestDay = Math.max(1, ...metrics.newGuestsByDay.map((d) => d.value))
  const topChannels = metrics.channelStats.slice(0, 4)
  const maxChannel = Math.max(1, ...topChannels.map((c) => c.clicks || c.conversions))

  const integrations = [
    {
      label: 'Email alerts',
      status: brevoConfigured() ? 'Active' : 'Setup pending',
      tone: brevoConfigured() ? 'ok' : 'warn',
      detail: brevoConfigured() ? 'Booking confirmations & sign-in codes active' : 'Contact DineGrowth support to enable emails',
    },
    {
      label: 'WhatsApp updates',
      status: 'Coming soon',
      tone: 'soon',
      detail: 'Automated WhatsApp reminders coming soon — direct WhatsApp links work today',
    },
    {
      label: 'Google review link',
      status: restaurant.googleReviewUrl ? 'Ready' : 'Setup pending',
      tone: restaurant.googleReviewUrl ? 'ok' : 'warn',
      detail: restaurant.googleReviewUrl ? 'Connected to review page' : 'Add link in Settings',
    },
    {
      label: 'Auto reminders',
      status: process.env.CRON_SECRET ? 'Active' : 'Setup pending',
      tone: process.env.CRON_SECRET ? 'ok' : 'warn',
      detail: process.env.CRON_SECRET ? 'Visit reminders & weekly summary active' : 'Contact DineGrowth support to enable',
    },
  ]

  return (
    <div className="grid gap-4">
      <PageHeader
        eyebrow={formatDateLabel(metrics.today, { year: true })}
        title={`${greeting()}, ${firstName}`}
        description={
          role === 'owner'
            ? 'Live floor status, tonight’s covers, enquiries, and guest growth.'
            : 'Today’s service across the host stand and guest book.'
        }
        actions={
          <>
            <TablePinBadge pin={tablePin.pin} minutesRemaining={tablePin.minutesRemaining} />
            {role === 'owner' || role === 'manager' ? (
              <Link href="/dashboard/floor" className="dg-btn dg-btn-primary dg-btn-sm">
                Floor Command
              </Link>
            ) : null}
            <Link href="/dashboard/bookings" className="dg-btn dg-btn-outline dg-btn-sm">
              Host stand
            </Link>
            <Link href="/dashboard/staff" className="dg-btn dg-btn-outline dg-btn-sm">
              My Staff
            </Link>
          </>
        }
      />

      {denied ? (
        <p
          role="alert"
          className="text-[12.5px] font-medium text-red"
        >
          Your role does not have access to that page. Ask the owner if you need it.
        </p>
      ) : null}

      {showQuickSetup ? (
        <section className="flex flex-col gap-3 rounded-xl border border-line bg-white px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5 sm:items-center">
            <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-paper text-red">
              <Sparkles className="size-4" aria-hidden="true" />
            </div>
            <div>
              <p className="text-[13.5px] font-semibold text-ink">
                Finish setting up {restaurant.name} in one go
              </p>
              <p className="text-[12px] text-muted">
                Add your tables, menu, team invites, UPI ID, and booking hours from a single Quick Setup screen.
              </p>
            </div>
          </div>
          <Link href="/dashboard/quick-setup" className="dg-btn dg-btn-primary dg-btn-sm shrink-0">
            Start Quick Setup
          </Link>
        </section>
      ) : null}

      {/* Compact single-bar KPI strip */}
      <div className="grid grid-cols-2 divide-y divide-line overflow-hidden rounded-xl border border-line bg-white lg:grid-cols-4 lg:divide-x lg:divide-y-0">
        <Link href="/dashboard/bookings" className="group flex flex-col justify-between px-4 py-3 transition-colors hover:bg-paper/50">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-muted">Today&apos;s covers</span>
            <CalendarCheck2 className="size-3.5 text-red/75" strokeWidth={1.8} aria-hidden="true" />
          </div>
          <div className="mt-1.5 flex items-baseline justify-between gap-2">
            <span className="text-[24px] font-semibold leading-none text-ink tabular-nums">
              {metrics.coversToday}
            </span>
            <span className="text-[11px] text-muted">
              {metrics.bookingsToday} booked · {metrics.tonight.length} left
            </span>
          </div>
        </Link>

        <Link href="/dashboard/bookings?tab=enquiries" className="group flex flex-col justify-between px-4 py-3 transition-colors hover:bg-paper/50">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-muted">Open enquiries</span>
            <Inbox className="size-3.5 text-muted" strokeWidth={1.8} aria-hidden="true" />
          </div>
          <div className="mt-1.5 flex items-baseline justify-between gap-2">
            <span className="text-[24px] font-semibold leading-none text-ink tabular-nums">
              {metrics.pendingEnquiries}
            </span>
            <span className="inline-flex items-center gap-0.5 text-[11px] text-muted">
              Events <ArrowUpRight className="size-3 opacity-0 transition-opacity group-hover:opacity-100" />
            </span>
          </div>
        </Link>

        <Link href="/dashboard/guests" className="group flex flex-col justify-between px-4 py-3 transition-colors hover:bg-paper/50">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-muted">New guests · 30d</span>
            <Users className="size-3.5 text-muted" strokeWidth={1.8} aria-hidden="true" />
          </div>
          <div className="mt-1.5 flex items-baseline justify-between gap-2">
            <span className="text-[24px] font-semibold leading-none text-ink tabular-nums">
              {metrics.newGuests30d}
            </span>
            <span className="text-[11px] text-muted">+91 profiles</span>
          </div>
        </Link>

        <Link href="/dashboard/reviews" className="group flex flex-col justify-between px-4 py-3 transition-colors hover:bg-paper/50">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-muted">Review clicks · 30d</span>
            <Star className="size-3.5 text-muted" strokeWidth={1.8} aria-hidden="true" />
          </div>
          <div className="mt-1.5 flex items-baseline justify-between gap-2">
            <span className="font-mono text-[24px] font-semibold leading-none text-ink tabular-nums">
              {metrics.reviewClicks30d}
            </span>
            <span className="text-[11px] text-muted">
              {metrics.feedback30d.total > 0
                ? `${metrics.feedback30d.average.toFixed(1)}/5 avg`
                : 'No ratings'}
            </span>
          </div>
        </Link>
      </div>

      {/* Live Reserved Tables & Open Bills */}
      {activeTables.length > 0 ? (
        <section className="overflow-hidden rounded-xl border border-line bg-white">
          <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
            <h2 className="text-[13.5px] font-semibold text-ink">
              Active tables &amp; open bills ({activeTables.length})
            </h2>
            <div className="flex items-center gap-3 text-[12px]">
              <Link href="/dashboard/floor" className="font-semibold text-ink hover:underline underline-offset-4">
                Spatial Map
              </Link>
              <Link href="/dashboard/waiter" className="font-semibold text-red hover:underline underline-offset-4">
                Waiter Portal
              </Link>
            </div>
          </div>
          <div className="grid gap-2.5 p-3 sm:grid-cols-2 xl:grid-cols-4">
            {activeTables.map((sess) => {
              const billReq = sess.status === 'bill_requested'
              return (
                <div
                  key={sess.id}
                  className={
                    billReq
                      ? 'flex items-center justify-between gap-2 rounded-lg border border-[#e0b8bc] bg-[#fbf0f1] px-3 py-2.5'
                      : 'flex items-center justify-between gap-2 rounded-lg border border-line bg-paper/60 px-3 py-2.5'
                  }
                >
                  <div className="min-w-0">
                    <p className="flex items-center gap-1.5 font-mono text-[13px] font-bold text-ink">
                      T{sess.tableLabel.replace(/^t/i, '')}
                      {billReq ? (
                        <span className="rounded bg-white px-1.5 py-0.5 font-sans text-[10px] font-semibold text-red">
                          Bill
                        </span>
                      ) : null}
                    </p>
                    <p className="truncate text-[11px] text-muted">{sess.guestName || 'Guest'}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="font-mono text-[13px] font-bold text-ink">{formatInr(sess.totalInr)}</span>
                    <Link
                      href={`/dashboard/tables/${sess.id}/bill`}
                      target="_blank"
                      className="rounded-md border border-line bg-white px-2 py-1 text-[11px] font-semibold text-ink hover:border-ink/40"
                    >
                      Bill
                    </Link>
                  </div>
                </div>
              )
            })}
          </div>
        </section>
      ) : null}

      {/* Main 12-column structured grid */}
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="grid gap-4 lg:col-span-7">
          <section className="overflow-hidden rounded-xl border border-line bg-white">
            <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
              <div>
                <h2 className="text-[13.5px] font-semibold text-ink">Tonight&apos;s host stand</h2>
              </div>
              <Link href="/dashboard/bookings" className="text-[12px] font-semibold text-red hover:underline underline-offset-4">
                View all ({metrics.tonight.length})
              </Link>
            </div>
            {metrics.tonight.length === 0 ? (
              <p className="px-4 py-6 text-center text-[12.5px] text-muted">
                No open tables left today.
              </p>
            ) : (
              <ul className="divide-y divide-[#efeae3]">
                {metrics.tonight.map((booking) => (
                  <li
                    key={booking.id}
                    className="flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-[#faf8f5]"
                  >
                    <span className="w-[62px] shrink-0 font-mono text-[12px] font-medium tabular-nums text-muted">
                      {formatTimeLabel(booking.bookingTime)}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-semibold text-ink">
                        {booking.guestName}
                      </span>
                      <span className="block truncate text-[11.5px] text-muted">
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

          <section className="rounded-xl border border-line bg-white p-4">
            <div className="flex items-baseline justify-between gap-3">
              <div>
                <h2 className="text-[13.5px] font-semibold text-ink">Guest growth (14d)</h2>
              </div>
              <Link href="/dashboard/guests" className="text-[12px] font-semibold text-red hover:underline underline-offset-4">
                Guest book
              </Link>
            </div>
            <div
              className="mt-4 flex h-24 items-end gap-1.5 border-b border-line pb-1.5"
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
                          ? 'w-full rounded-t-[3px] bg-red/85 transition-colors duration-150 group-hover:bg-red'
                          : 'w-full rounded-t-[3px] bg-stone transition-colors duration-150 group-hover:bg-line'
                      }
                      style={{ height: `${height}%` }}
                    />
                  </div>
                )
              })}
            </div>
            <div className="mt-2 flex items-center justify-between text-[11px] text-muted">
              <span>{formatDateLabel(metrics.newGuestsByDay[0]?.day ?? metrics.today)}</span>
              <span>Today</span>
            </div>
          </section>
        </div>

        <div className="grid gap-4 lg:col-span-5">
          <section className="rounded-xl border border-line bg-white p-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-[13.5px] font-semibold text-ink">Channel attribution</h2>
              <Link href="/dashboard/analytics" className="text-[12px] font-semibold text-red hover:underline underline-offset-4">
                Details
              </Link>
            </div>
            {topChannels.length === 0 ? (
              <p className="mt-3 rounded-lg bg-paper px-3 py-2 text-[12px] text-muted">
                No tracked links clicked yet.
              </p>
            ) : (
              <div className="mt-3.5 grid gap-3">
                {topChannels.map((channel, index) => {
                  const pct = Math.max(5, Math.round(((channel.clicks || channel.conversions) / maxChannel) * 100))
                  return (
                    <div key={channel.channel}>
                      <div className="flex items-baseline justify-between gap-2 text-[12.5px]">
                        <span className="font-medium text-ink">{channel.label}</span>
                        <span className="font-mono text-[11.5px] text-muted tabular-nums">
                          <strong className="font-semibold text-ink">{channel.conversions}</strong> booked · {channel.clicks} clicks
                        </span>
                      </div>
                      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-stone">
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

          <section className="rounded-xl border border-line bg-white p-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-[13.5px] font-semibold text-ink">Pending enquiries</h2>
              <Link href="/dashboard/bookings?tab=enquiries" className="text-[12px] font-semibold text-red hover:underline underline-offset-4">
                Inbox
              </Link>
            </div>
            {metrics.latestEnquiries.length > 0 ? (
              <ul className="mt-3 divide-y divide-[#efeae3]">
                {metrics.latestEnquiries.map((enquiry) => (
                  <li key={enquiry.id} className="flex items-center justify-between gap-3 py-2 first:pt-0 last:pb-0">
                    <span className="min-w-0">
                      <span className="block truncate text-[12.5px] font-semibold text-ink">{enquiry.name}</span>
                      <span className="block truncate text-[11px] text-muted">
                        {enquiry.kind} · {enquiry.partySize ? `${enquiry.partySize} guests` : 'General'}
                      </span>
                    </span>
                    <span className="shrink-0 font-mono text-[10.5px] text-muted tabular-nums">
                      {formatDateTimeIST(enquiry.createdAt)}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 rounded-lg bg-paper px-3 py-2 text-[12px] text-muted">
                All caught up.
              </p>
            )}
          </section>

          <section className="flex items-center justify-between gap-3 rounded-xl border border-line bg-white px-4 py-3">
            <div className="flex items-center gap-3">
              <span className="flex size-8 items-center justify-center rounded-lg border border-line bg-paper text-red">
                <Ticket className="size-4" strokeWidth={1.75} aria-hidden="true" />
              </span>
              <div>
                <p className="text-[11px] font-medium text-muted">Vouchers</p>
                <p className="text-[13px] font-semibold text-ink">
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

      {/* Bottom strip */}
      <div className="grid gap-4 lg:grid-cols-12">
        <section className="overflow-hidden rounded-xl border border-line bg-white lg:col-span-7">
          <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
            <h2 className="text-[13.5px] font-semibold text-ink">Recent messages</h2>
            <Link href="/dashboard/automation" className="text-[12px] font-semibold text-red hover:underline underline-offset-4">
              Automation log
            </Link>
          </div>
          {metrics.recentLogs.length === 0 ? (
            <p className="px-4 py-5 text-center text-[12.5px] text-muted">
              Confirmations, reminders, and check-ins will appear here.
            </p>
          ) : (
            <ul className="divide-y divide-[#efeae3]">
              {metrics.recentLogs.map((log) => (
                <li key={log.id} className="flex items-center gap-3 px-4 py-2.5">
                  <span className="rounded border border-line bg-paper px-1.5 py-0.5 font-mono text-[9.5px] font-semibold uppercase text-muted">
                    {log.channel}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[12.5px] font-medium text-ink">
                      {log.subject || log.bodyPreview || log.kind}
                    </span>
                    <span className="block truncate text-[11px] text-muted">
                      {log.kind.replace(/_/g, ' ')} → {log.toAddress}
                    </span>
                  </span>
                  <span className="shrink-0 font-mono text-[10.5px] text-muted tabular-nums">
                    {formatDateTimeIST(log.createdAt)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-xl border border-line bg-white p-4 lg:col-span-5">
          <h2 className="text-[13.5px] font-semibold text-ink">System status</h2>
          <ul className="mt-3 divide-y divide-[#efeae3]">
            {integrations.map((item) => (
              <li key={item.label} className="flex items-center justify-between gap-3 py-2 first:pt-0 last:pb-0">
                <div className="min-w-0">
                  <p className="text-[12.5px] font-medium text-ink">{item.label}</p>
                  <p className="truncate text-[11px] text-muted">{item.detail}</p>
                </div>
                <span className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-line bg-paper px-2 py-0.5 text-[10.5px] font-semibold text-ink">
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
              className="mt-3 block rounded-lg border border-[#e8cdd0] bg-[#fbf3f4] px-3 py-2 text-[11.5px] font-medium text-[#7a232b] transition-colors hover:bg-[#f7e7e9]"
            >
              {metrics.feedback30d.low} private low {metrics.feedback30d.low === 1 ? 'rating' : 'ratings'} waiting for follow-up →
            </Link>
          ) : null}
        </section>
      </div>

      <p className="text-[11px] text-muted">
        Live data · {istDateString()}
      </p>
    </div>
  )
}
