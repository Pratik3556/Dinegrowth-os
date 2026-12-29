import { headers } from 'next/headers'
import Link from 'next/link'
import { and, desc, eq, gte, inArray, isNull, sql } from 'drizzle-orm'
import { PageHeader } from '@/components/ui/brand'
import { ActionButton } from '@/components/dashboard/action-button'
import { CopyButton } from '@/components/dashboard/copy-button'
import { db } from '@/lib/db'
import { bookings, feedbackResponses, guests } from '@/lib/db/schema'
import { requireContext } from '@/lib/auth/context'
import { can } from '@/lib/permissions'
import { hasFeature } from '@/lib/plan-features'
import { sendReviewCheckin } from '@/lib/actions/reviews'
import { addDaysToDateString, formatDateLabel, formatDateTimeIST, formatTimeLabel, istDateString } from '@/lib/format'
import { formatPhoneDisplay } from '@/lib/phone'
import { resolveAppUrl } from '@/lib/urls'

export const metadata = { title: 'Review booster' }
export const dynamic = 'force-dynamic'

function Stars({ rating }: { rating: number }) {
  return (
    <span className="inline-flex items-center gap-0.5" role="img" aria-label={`${rating} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((star) => (
        <svg key={star} viewBox="0 0 24 24" className={star <= rating ? 'size-4 fill-red text-red' : 'size-4 fill-none text-line'} aria-hidden="true">
          <path d="M12 2.6l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.5 6.1 20.6l1.2-6.5L2.5 9.5l6.6-.9L12 2.6z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
        </svg>
      ))}
    </span>
  )
}

export default async function ReviewsPage() {
  const context = await requireContext('reviews:read')
  const { restaurant, role } = context
  const restaurantId = restaurant.id
  const appUrl = resolveAppUrl(await headers())
  const today = istDateString()
  const threeDaysAgo = addDaysToDateString(today, -3)

  const [feedbackRows, checkinCandidates, reviewsEnabled, clickCount] = await Promise.all([
    db
      .select({
        feedback: feedbackResponses,
        guestName: guests.name,
        guestPhone: guests.phone,
      })
      .from(feedbackResponses)
      .leftJoin(guests, eq(guests.id, feedbackResponses.guestId))
      .where(eq(feedbackResponses.restaurantId, restaurantId))
      .orderBy(desc(feedbackResponses.createdAt))
      .limit(100),
    db
      .select({ booking: bookings, guest: guests })
      .from(bookings)
      .leftJoin(guests, eq(guests.id, bookings.guestId))
      .where(
        and(
          eq(bookings.restaurantId, restaurantId),
          inArray(bookings.status, ['completed', 'seated']),
          isNull(bookings.followUpSentAt),
          gte(bookings.bookingDate, threeDaysAgo),
        ),
      )
      .orderBy(desc(bookings.bookingDate), desc(bookings.bookingTime))
      .limit(6),
    hasFeature(restaurantId, 'reviews'),
    db
      .select({ value: sql<number>`count(*)::int` })
      .from(feedbackResponses)
      .where(and(eq(feedbackResponses.restaurantId, restaurantId), sql`${feedbackResponses.googleClickAt} is not null`)),
  ])

  const total = feedbackRows.length
  const average = total > 0 ? feedbackRows.reduce((sum, row) => sum + row.feedback.rating, 0) / total : 0
  const distribution = [5, 4, 3, 2, 1].map((rating) => ({
    rating,
    count: feedbackRows.filter((row) => row.feedback.rating === rating).length,
  }))
  const maxCount = Math.max(1, ...distribution.map((d) => d.count))
  const lowCount = feedbackRows.filter((row) => row.feedback.rating <= 3).length
  const googleClicks = Number(clickCount[0]?.value ?? 0)
  const reviewPageUrl = `${appUrl}/r/${restaurant.slug}/review`
  const canSend = can(role, 'reviews:write')

  return (
    <div className="grid gap-4">
      <PageHeader
        eyebrow="Google review booster"
        title="Turn happy plates into Google reviews"
        description="Two hours after a visit, guests get a one-tap check-in. 4–5★ opens the Google Maps review button; 1–3★ opens a private comment box that emails you immediately — so problems get fixed quietly before they go public."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <CopyButton value={reviewPageUrl} label="Copy review link" />
            <Link href="/dashboard/qr" className="dg-btn dg-btn-primary dg-btn-sm">
              Print review stand QR
            </Link>
          </div>
        }
      />

      {!reviewsEnabled ? (
        <p className="rounded-2xl border border-peach-line bg-peach px-4 py-3 text-[13px]">
          The review booster is part of Growth partnership.{' '}
          <Link href="/dashboard/billing" className="font-semibold text-red underline underline-offset-4">
            Upgrade in Billing
          </Link>{' '}
          to send check-ins.
        </p>
      ) : null}

      {!restaurant.googleReviewUrl ? (
        <p className="rounded-2xl border border-pink-line bg-pink px-4 py-3 text-[13px]">
          4–5★ guests currently reach a thank-you screen, but no Google button appears until you add your{' '}
          <strong className="font-semibold">Google review link</strong>.{' '}
          <Link href="/dashboard/settings" className="font-semibold text-red underline underline-offset-4">
            Add it in Settings
          </Link>
          .
        </p>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-12">
        <section className="dg-card bg-pink p-5 lg:col-span-4" style={{ borderColor: 'var(--pink-line)' }}>
          <p className="text-[11px] font-bold uppercase tracking-[0.055em] text-muted">Average guest rating</p>
          <p className="mt-2 flex items-end gap-2">
            <span className="text-[54px] font-bold leading-none tracking-[-0.055em]">
              {total > 0 ? average.toFixed(1) : '—'}
            </span>
            <span className="pb-2 text-[14px] text-muted">/ 5</span>
          </p>
          <div className="mt-2">
            {total > 0 ? <Stars rating={Math.round(average)} /> : null}
            <p className="mt-1 text-[13px] text-muted">
              {total} {total === 1 ? 'rating' : 'ratings'} collected
            </p>
          </div>
          <div className="mt-5 grid gap-2">
            {distribution.map((row) => (
              <div key={row.rating} className="flex items-center gap-2 text-[12px]">
                <span className="w-8 font-semibold">{row.rating}★</span>
                <span className="h-2 flex-1 overflow-hidden rounded-full bg-white/70">
                  <span
                    className="block h-full rounded-full bg-red"
                    style={{ width: `${Math.max(row.count > 0 ? 6 : 0, Math.round((row.count / maxCount) * 100))}%` }}
                  />
                </span>
                <span className="w-5 text-right font-bold tabular-nums">{row.count}</span>
              </div>
            ))}
          </div>
        </section>

        <div className="grid gap-4 lg:col-span-8">
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="dg-card p-5">
              <p className="text-[11px] font-bold uppercase tracking-[0.055em] text-muted">Google review clicks</p>
              <p className="mt-2 text-[38px] font-bold leading-none tracking-[-0.05em]">{googleClicks}</p>
              <p className="mt-1 text-[12px] text-muted">All-time taps on your Google button</p>
            </div>
            <div className="dg-card bg-green p-5" style={{ borderColor: 'var(--green-line)' }}>
              <p className="text-[11px] font-bold uppercase tracking-[0.055em] text-muted">High ratings (4–5★)</p>
              <p className="mt-2 text-[38px] font-bold leading-none tracking-[-0.05em]">
                {feedbackRows.filter((row) => row.feedback.rating >= 4).length}
              </p>
              <p className="mt-1 text-[12px] text-muted">Sent toward Google Maps</p>
            </div>
            <div className="dg-card p-5">
              <p className="text-[11px] font-bold uppercase tracking-[0.055em] text-muted">Routed privately (1–3★)</p>
              <p className="mt-2 text-[38px] font-bold leading-none tracking-[-0.05em]">{lowCount}</p>
              <p className="mt-1 text-[12px] text-muted">No public review link shown</p>
            </div>
          </div>

          <section className="dg-card p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-[19px]">Ready for a check-in</h2>
                <p className="mt-0.5 text-[13px] text-muted">
                  Recent visits without a follow-up. The hourly cron sends T+2h automatically — these are
                  waiting or sent by hand.
                </p>
              </div>
              <span className="dg-chip border-peach-line bg-peach">T+2h job</span>
            </div>
            {checkinCandidates.length === 0 ? (
              <p className="mt-4 rounded-xl border border-line bg-paper px-3.5 py-3 text-[13px] text-muted">
                Nothing waiting. Completed visits from the host stand appear here for three days.
              </p>
            ) : (
              <ul className="mt-3 divide-y divide-line">
                {checkinCandidates.map(({ booking, guest }) => {
                  const channel = guest?.marketingOptIn
                    ? 'WhatsApp'
                    : booking.guestEmail
                      ? 'Email'
                      : 'No consented channel'
                  return (
                    <li key={booking.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0">
                        <p className="text-[14px] font-semibold">
                          {booking.guestName}{' '}
                          <span className="font-normal text-muted">
                            · {booking.partySize} guests · {formatDateLabel(booking.bookingDate)} at{' '}
                            {formatTimeLabel(booking.bookingTime)}
                          </span>
                        </p>
                        <p className="text-[12px] text-muted">
                          Ref {booking.code} · via {channel}
                        </p>
                      </div>
                      {canSend && reviewsEnabled ? (
                        <ActionButton
                          action={sendReviewCheckin.bind(null, booking.id)}
                          label="Send check-in"
                          pendingLabel="Sending…"
                          ariaLabel={`Send review check-in to ${booking.guestName}`}
                          className="dg-btn dg-btn-primary dg-btn-sm"
                        />
                      ) : null}
                    </li>
                  )
                })}
              </ul>
            )}
          </section>
        </div>
      </div>

      <section className="dg-card overflow-hidden">
        <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
          <h2 className="text-[19px]">Guest feedback</h2>
          <span className="text-[12px] text-muted">{feedbackRows.length} responses</span>
        </div>
        {feedbackRows.length === 0 ? (
          <p className="px-5 py-6 text-[13px] text-muted">
            No ratings yet. Share your review page link on WhatsApp after meals or print a counter review
            stand in QR Studio.
          </p>
        ) : (
          <ul className="divide-y divide-line">
            {feedbackRows.map(({ feedback, guestName, guestPhone }) => (
              <li
                key={feedback.id}
                className={
                  feedback.rating <= 3
                    ? 'flex flex-col gap-3 border-l-0 bg-pink/40 px-5 py-4 sm:flex-row sm:items-start sm:justify-between'
                    : 'flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-start sm:justify-between'
                }
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Stars rating={feedback.rating} />
                    <span className="text-[13px] font-semibold">
                      {guestName || 'Anonymous guest'}
                    </span>
                    {guestPhone ? (
                      <span className="text-[12px] text-muted">{formatPhoneDisplay(guestPhone)}</span>
                    ) : null}
                    <span className="dg-chip border-line bg-paper capitalize">{feedback.channel}</span>
                    {feedback.rating >= 4 && feedback.googleClickAt ? (
                      <span className="dg-chip border-green-line bg-green">Google click</span>
                    ) : null}
                    {feedback.rating <= 3 ? (
                      feedback.alertedManager ? (
                        <span className="dg-chip border-green-line bg-green">Manager alerted</span>
                      ) : (
                        <span className="dg-chip border-peach-line bg-peach">Awaiting callback</span>
                      )
                    ) : null}
                  </div>
                  {feedback.comment ? (
                    <p className="mt-2 max-w-3xl text-[14px] leading-relaxed">{feedback.comment}</p>
                  ) : (
                    <p className="mt-2 text-[13px] text-muted">No comment left.</p>
                  )}
                </div>
                <span className="shrink-0 text-[12px] text-muted">{formatDateTimeIST(feedback.createdAt)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-[19px] border border-line bg-white p-5 sm:p-6">
        <h2 className="text-[19px]">How the booster works</h2>
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          {[
            {
              step: '1',
              title: 'One-tap check-in',
              body: 'Guests receive “How was your visit?” 2 hours after seating on WhatsApp, or by email when they have not opted in to WhatsApp.',
            },
            {
              step: '2',
              title: '4–5★ → Google Maps',
              body: 'They see a “Share on Google Maps” button that opens your googleReviewUrl. Every tap is recorded as a review click.',
            },
            {
              step: '3',
              title: '1–3★ → private',
              body: 'They see a private comment box. No Google link is offered; your notification email gets the rating and comment instantly for a callback.',
            },
          ].map((item) => (
            <div key={item.step} className="rounded-2xl border border-line bg-paper p-4">
              <span className="flex size-8 items-center justify-center rounded-full bg-red text-[13px] font-bold text-white">
                {item.step}
              </span>
              <h3 className="mt-3 text-[16px] leading-tight">{item.title}</h3>
              <p className="mt-1.5 text-[13px] leading-relaxed text-muted">{item.body}</p>
            </div>
          ))}
        </div>
        <p className="mt-4 text-[12px] leading-relaxed text-muted">
          No incentives are offered for reviews, and low ratings are never blocked from reaching Google —
          the guest simply isn&apos;t nudged there. Review page link:{' '}
          <code className="rounded bg-paper px-1.5 py-0.5">{reviewPageUrl}</code>
        </p>
      </section>
    </div>
  )
}
