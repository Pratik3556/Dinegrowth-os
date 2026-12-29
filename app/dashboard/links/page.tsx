import { headers } from 'next/headers'
import Link from 'next/link'
import { asc, desc, eq } from 'drizzle-orm'
import { ExternalLink, QrCode } from 'lucide-react'
import { PageHeader } from '@/components/ui/brand'
import { CopyButton } from '@/components/dashboard/copy-button'
import { db } from '@/lib/db'
import { restaurantTables, trackingLinks } from '@/lib/db/schema'
import { requireContext } from '@/lib/auth/context'
import { can, NAV_ITEMS } from '@/lib/permissions'
import { resolveOrderConfig } from '@/lib/branding'
import { resolveAppUrl } from '@/lib/urls'

export const metadata = { title: 'Links' }
export const dynamic = 'force-dynamic'

export default async function LinksPage() {
  const context = await requireContext('links:read')
  const { restaurant, role } = context
  const appUrl = resolveAppUrl(await headers())
  const orderConfig = resolveOrderConfig(restaurant.orderConfig)

  const [tables, tracked] = await Promise.all([
    db
      .select({
        id: restaurantTables.id,
        label: restaurantTables.label,
        zone: restaurantTables.zone,
        qrCode: restaurantTables.qrCode,
        isActive: restaurantTables.isActive,
      })
      .from(restaurantTables)
      .where(eq(restaurantTables.restaurantId, restaurant.id))
      .orderBy(asc(restaurantTables.zone), asc(restaurantTables.label)),
    db
      .select({
        id: trackingLinks.id,
        code: trackingLinks.code,
        label: trackingLinks.label,
        channel: trackingLinks.channel,
        clicks: trackingLinks.clicks,
      })
      .from(trackingLinks)
      .where(eq(trackingLinks.restaurantId, restaurant.id))
      .orderBy(desc(trackingLinks.clicks)),
  ])

  const publicLinks = [
    {
      label: 'Dine-in QR ordering page',
      description: 'PIN-gated dining menu with cover/logo hero, cart, order tracking & bill request.',
      url: `${appUrl}/r/${restaurant.slug}/dine`,
    },
    {
      label: 'Public menu & website',
      description: 'Share on Instagram bio, Google Business Profile, and WhatsApp.',
      url: `${appUrl}/r/${restaurant.slug}`,
    },
    ...(orderConfig.enableTableBookings
      ? [
          {
            label: 'Direct table booking page',
            description: 'Opens the booking flow straight away.',
            url: `${appUrl}/r/${restaurant.slug}?book=1`,
          },
        ]
      : []),
    {
      label: 'Guest feedback & review page',
      description: '4–5 star ratings route to Google Reviews; 1–3 stay private.',
      url: `${appUrl}/r/${restaurant.slug}/review`,
    },
  ]

  const portalLinks = NAV_ITEMS.filter((item) => {
    if (!can(role, item.capability)) return false
    if (item.href === '/dashboard/links') return false
    if (item.featureFlag === 'bookings' && !orderConfig.enableTableBookings) return false
    if (item.featureFlag === 'waiter' && (!orderConfig.enableDineInOrdering || !orderConfig.enableWaiterPortal)) return false
    if (item.featureFlag === 'kitchen' && (!orderConfig.enableDineInOrdering || !orderConfig.enableKitchenPortal)) return false
    if (item.featureFlag === 'vouchers' && !orderConfig.enableVouchers) return false
    return true
  }).map((item) => ({
    label: item.label,
    group: item.group,
    href: item.href,
    url: `${appUrl}${item.href}`,
  }))

  const activeTables = tables.filter((t) => t.isActive)

  return (
    <div className="grid gap-4">
      <PageHeader
        eyebrow="Directory"
        title="All restaurant & portal links"
        description="Every public URL, staff portal, table dine-in QR link, and tracked campaign link in one place — copy or open without asking anyone."
        actions={
          can(role, 'links:write') ? (
            <Link href="/dashboard/qr" className="dg-btn dg-btn-primary dg-btn-sm">
              <QrCode className="size-4" aria-hidden="true" />
              Open QR Studio
            </Link>
          ) : undefined
        }
      />

      {/* Public Guest Links */}
      <section className="dg-card overflow-hidden">
        <div className="border-b border-line px-5 py-4">
          <h2 className="text-[17px] font-semibold">Guest-facing links</h2>
          <p className="mt-0.5 text-[12.5px] text-muted">Public URLs you can share directly with diners.</p>
        </div>
        <ul className="divide-y divide-[#efeae3]">
          {publicLinks.map((item) => (
            <li key={item.url} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="text-[14px] font-semibold text-ink">{item.label}</p>
                <p className="text-[12px] text-muted">{item.description}</p>
                <code className="mt-1 block truncate text-[12px] text-red">{item.url}</code>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <CopyButton value={item.url} label="Copy" />
                <a
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="dg-btn dg-btn-outline dg-btn-sm"
                >
                  Open
                  <ExternalLink className="size-3.5" aria-hidden="true" />
                </a>
              </div>
            </li>
          ))}
        </ul>
      </section>

      {/* Staff Portals accessible to this role */}
      <section className="dg-card overflow-hidden">
        <div className="border-b border-line px-5 py-4">
          <h2 className="text-[17px] font-semibold">Staff portal links</h2>
          <p className="mt-0.5 text-[12.5px] text-muted">
            Bookmark these on your floor tablets, host desk, or kitchen screen.
          </p>
        </div>
        <div className="grid gap-3 p-5 sm:grid-cols-2 lg:grid-cols-3">
          {portalLinks.map((item) => (
            <div key={item.href} className="flex flex-col justify-between gap-3 rounded-xl border border-line bg-paper/60 p-4">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[14px] font-semibold text-ink">{item.label}</p>
                  <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-muted">
                    {item.group}
                  </span>
                </div>
                <code className="mt-1 block truncate text-[11.5px] text-muted">{item.href}</code>
              </div>
              <div className="flex items-center gap-2">
                <CopyButton value={item.url} label="Copy" />
                <Link href={item.href} className="dg-btn dg-btn-outline dg-btn-sm">
                  Open
                </Link>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Table QR Dine-In Links */}
      <section className="dg-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-4">
          <div>
            <h2 className="text-[17px] font-semibold">Table dine-in QR links ({activeTables.length})</h2>
            <p className="mt-0.5 text-[12.5px] text-muted">
              Unique table URLs protected by the rotating 4-digit Table PIN.
            </p>
          </div>
          {can(role, 'links:write') ? (
            <Link href="/dashboard/qr" className="text-[12.5px] font-semibold text-red underline underline-offset-4">
              Generate bulk QRs
            </Link>
          ) : null}
        </div>
        {activeTables.length === 0 ? (
          <p className="px-5 py-7 text-center text-[13px] text-muted">
            No table QR codes generated yet. Owners &amp; managers can generate them in QR Studio → Bulk Table QR Generator.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="dg-table">
              <thead>
                <tr>
                  <th>Table</th>
                  <th>Zone</th>
                  <th>Unique URL</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {activeTables.map((t) => {
                  const tableUrl = `${appUrl}/r/${restaurant.slug}/dine-${t.qrCode}`
                  return (
                    <tr key={t.id}>
                      <td className="font-mono text-[13.5px] font-semibold">{t.label}</td>
                      <td className="text-muted">{t.zone}</td>
                      <td>
                        <code className="text-[12px] text-ink">{tableUrl}</code>
                      </td>
                      <td>
                        <div className="flex justify-end gap-2">
                          <CopyButton value={tableUrl} label="Copy" />
                          <a
                            href={tableUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="dg-btn dg-btn-outline dg-btn-sm"
                          >
                            Open
                          </a>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Tracked Marketing Links */}
      {tracked.length > 0 && can(role, 'links:write') ? (
        <section className="dg-card overflow-hidden">
          <div className="border-b border-line px-5 py-4">
            <h2 className="text-[17px] font-semibold">Tracked short links ({tracked.length})</h2>
            <p className="mt-0.5 text-[12.5px] text-muted">Short links that measure clicks and conversions in Analytics.</p>
          </div>
          <div className="overflow-x-auto">
            <table className="dg-table">
              <thead>
                <tr>
                  <th>Label</th>
                  <th>Channel</th>
                  <th>Short URL</th>
                  <th>Clicks</th>
                  <th className="text-right">Copy</th>
                </tr>
              </thead>
              <tbody>
                {tracked.map((l) => {
                  const shortUrl = `${appUrl}/go/${l.code}`
                  return (
                    <tr key={l.id}>
                      <td className="font-semibold text-ink">{l.label}</td>
                      <td className="capitalize text-muted">{l.channel.replace(/_/g, ' ')}</td>
                      <td>
                        <code className="text-[12px]">{shortUrl}</code>
                      </td>
                      <td className="font-mono tabular-nums">{l.clicks}</td>
                      <td className="text-right">
                        <CopyButton value={shortUrl} label="Copy" />
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
    </div>
  )
}
