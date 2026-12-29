import { headers } from 'next/headers'
import { and, count, desc, eq, gte } from 'drizzle-orm'
import { PageHeader } from '@/components/ui/brand'
import { CopyButton } from '@/components/dashboard/copy-button'
import { ActionButton } from '@/components/dashboard/action-button'
import { LinkForm } from '@/components/dashboard/link-form'
import { db } from '@/lib/db'
import { bookings, trackingEvents, trackingLinks } from '@/lib/db/schema'
import { requireContext } from '@/lib/auth/context'
import { getChannelStats } from '@/lib/services/dashboard'
import { deleteTrackingLink } from '@/lib/actions/links'
import { formatDateLabel } from '@/lib/format'
import { resolveAppUrl } from '@/lib/urls'

export const metadata = { title: 'Analytics' }
export const dynamic = 'force-dynamic'

export default async function AnalyticsPage() {
  const context = await requireContext('analytics:read')
  const restaurantId = context.restaurant.id
  const appUrl = resolveAppUrl(await headers())
  const thirtyDaysAgo = new Date(Date.now() - 30 * 86_400_000)

  const [links, channelStats, eventRows, sourceRows] = await Promise.all([
    db
      .select()
      .from(trackingLinks)
      .where(eq(trackingLinks.restaurantId, restaurantId))
      .orderBy(desc(trackingLinks.createdAt)),
    getChannelStats(restaurantId),
    db
      .select({ type: trackingEvents.type, value: count() })
      .from(trackingEvents)
      .where(
        and(
          eq(trackingEvents.restaurantId, restaurantId),
          gte(trackingEvents.createdAt, thirtyDaysAgo),
        ),
      )
      .groupBy(trackingEvents.type),
    db
      .select({ source: bookings.source, value: count() })
      .from(bookings)
      .where(
        and(eq(bookings.restaurantId, restaurantId), gte(bookings.createdAt, thirtyDaysAgo)),
      )
      .groupBy(bookings.source),
  ])

  const totalClicks = links.reduce((sum, link) => sum + link.clicks, 0)
  const totalConversions = links.reduce((sum, link) => sum + link.conversions, 0)
  const conversionRate = totalClicks > 0 ? Math.round((totalConversions / totalClicks) * 1000) / 10 : 0
  const maxClicks = Math.max(1, ...channelStats.map((c) => c.clicks))
  const eventMap = new Map(eventRows.map((r) => [r.type, Number(r.value)]))
  const sourceTotal = Math.max(1, sourceRows.reduce((sum, row) => sum + Number(row.value), 0))

  const eventTiles = [
    { key: 'click', label: 'Link clicks' },
    { key: 'booking', label: 'Tracked bookings' },
    { key: 'enquiry', label: 'Enquiries' },
    { key: 'review_click', label: 'Google review clicks' },
  ] as const

  const sourceLabels: Record<string, string> = {
    website: 'Public page / website',
    whatsapp: 'WhatsApp',
    walk_in: 'Walk-in',
    phone: 'Phone',
    qr: 'QR / print',
  }

  return (
    <div className="grid gap-4">
      <PageHeader
        eyebrow="Attribution"
        title="Which channel fills the room"
        description="Short /go links for your Instagram bio, Google Business Profile, Meta ads and table tents. Every click and converted booking is counted here."
      />

      <div className="grid gap-4 sm:grid-cols-3">
        {[
          { label: 'Tracked clicks · all time', value: totalClicks },
          { label: 'Tracked conversions', value: totalConversions },
          { label: 'Click → booking rate', value: `${conversionRate}%` },
        ].map((tile) => (
          <div key={tile.label} className="dg-card p-5">
            <p className="text-[11px] font-bold uppercase tracking-[0.055em] text-muted">{tile.label}</p>
            <p className="mt-2 font-mono text-[36px] font-bold leading-none tracking-[-0.05em] tabular-nums">{tile.value}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-12">
        <section className="dg-card p-5 lg:col-span-7">
          <h2 className="text-[19px]">Channel performance</h2>
          {channelStats.length === 0 ? (
            <p className="mt-3 rounded-xl border border-line bg-paper px-3.5 py-3 text-[13px] text-muted">
              No channels yet. Create a tracked link below or generate a QR in QR Studio.
            </p>
          ) : (
            <div className="mt-4 grid gap-4">
              {channelStats.map((channel) => (
                <div key={channel.channel}>
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="text-[14px] font-semibold">{channel.label}</span>
                    <span className="text-[13px] text-muted">
                      <strong className="font-bold text-ink">{channel.conversions}</strong> booked ·{' '}
                      {channel.clicks} clicks
                    </span>
                  </div>
                  <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-stone">
                    <div
                      className="h-full rounded-full bg-red"
                      style={{ width: `${Math.max(4, Math.round((channel.clicks / maxClicks) * 100))}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="dg-card p-5 lg:col-span-5">
          <h2 className="text-[19px]">Last 30 days</h2>
          <div className="mt-4 grid grid-cols-2 gap-3">
            {eventTiles.map((tile) => (
              <div key={tile.key} className="rounded-2xl border border-line bg-paper p-4">
                <p className="text-[12px] font-semibold text-muted">{tile.label}</p>
                <p className="mt-1 text-[28px] font-bold leading-none tracking-[-0.05em]">
                  {eventMap.get(tile.key) ?? 0}
                </p>
              </div>
            ))}
          </div>
          <h3 className="mt-5 text-[13px] font-bold uppercase tracking-[0.055em] text-muted">
            Booking sources
          </h3>
          <ul className="mt-2 grid gap-2">
            {sourceRows.length === 0 ? (
              <li className="text-[13px] text-muted">No bookings in this window yet.</li>
            ) : (
              sourceRows.map((row) => (
                <li key={row.source} className="flex items-center gap-3 text-[13px]">
                  <span className="w-[140px] shrink-0 font-semibold">
                    {sourceLabels[row.source] ?? row.source}
                  </span>
                  <span className="h-2 flex-1 overflow-hidden rounded-full bg-paper">
                    <span
                      className="block h-full rounded-full bg-rose"
                      style={{ width: `${Math.max(5, Math.round((Number(row.value) / sourceTotal) * 100))}%` }}
                    />
                  </span>
                  <span className="w-6 text-right font-bold tabular-nums">{Number(row.value)}</span>
                </li>
              ))
            )}
          </ul>
        </section>
      </div>

      <LinkForm />

      <section className="dg-card overflow-hidden">
        <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
          <h2 className="text-[19px]">Tracked links</h2>
          <span className="text-[12px] text-muted">{links.length} total</span>
        </div>
        {links.length === 0 ? (
          <p className="px-5 py-6 text-[13px] text-muted">
            No tracked links yet. Create one above and use it in your Instagram bio or Google profile.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="dg-table">
              <thead>
                <tr>
                  <th>Label</th>
                  <th>Channel</th>
                  <th>Short link</th>
                  <th className="text-right">Clicks</th>
                  <th className="text-right">Bookings</th>
                  <th>Created</th>
                  <th>
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {links.map((link) => {
                  const shortUrl = `${appUrl}/go/${link.code}`
                  return (
                    <tr key={link.id}>
                      <td className="font-semibold">{link.label}</td>
                      <td>
                        <span className="dg-chip border-line bg-paper">
                          {channelStats.find((c) => c.channel === link.channel)?.label ?? link.channel}
                        </span>
                      </td>
                      <td>
                        <div className="flex items-center gap-2">
                          <code className="rounded-lg bg-paper px-2 py-1 text-[12px]">/go/{link.code}</code>
                          <CopyButton value={shortUrl} />
                        </div>
                      </td>
                      <td className="text-right tabular-nums">{link.clicks}</td>
                      <td className="text-right font-bold tabular-nums">{link.conversions}</td>
                      <td className="whitespace-nowrap text-[13px] text-muted">
                        {formatDateLabel(link.createdAt.toISOString().slice(0, 10), { year: true })}
                      </td>
                      <td>
                        <ActionButton
                          action={deleteTrackingLink.bind(null, link.id)}
                          label="Delete"
                          pendingLabel="Deleting…"
                          confirmText={`Delete “${link.label}”? Printed QR codes pointing at it will stop tracking.`}
                          className="rounded-full border border-line px-3 py-1.5 text-[12px] font-semibold text-muted hover:border-red hover:text-red"
                        />
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
