import { headers } from 'next/headers'
import { asc, desc, eq } from 'drizzle-orm'
import { PageHeader } from '@/components/ui/brand'
import { QrStudio } from '@/components/dashboard/qr-studio'
import { LinkForm } from '@/components/dashboard/link-form'
import { db } from '@/lib/db'
import { restaurantTables, trackingLinks } from '@/lib/db/schema'
import { requireContext } from '@/lib/auth/context'
import { getThemePreset, resolveBranding } from '@/lib/branding'
import { channelLabel } from '@/lib/services/dashboard'
import { resolveAppUrl } from '@/lib/urls'

export const metadata = { title: 'QR Studio' }
export const dynamic = 'force-dynamic'

export default async function QrPage() {
  const context = await requireContext('links:write')
  const appUrl = resolveAppUrl(await headers())
  const restaurant = context.restaurant
  const branding = resolveBranding(restaurant.branding)
  const theme = getThemePreset(branding.themeId)

  const [links, tables] = await Promise.all([
    db
      .select()
      .from(trackingLinks)
      .where(eq(trackingLinks.restaurantId, restaurant.id))
      .orderBy(desc(trackingLinks.createdAt)),
    db
      .select({ label: restaurantTables.label, zone: restaurantTables.zone, qrCode: restaurantTables.qrCode })
      .from(restaurantTables)
      .where(eq(restaurantTables.restaurantId, restaurant.id))
      .orderBy(asc(restaurantTables.zone), asc(restaurantTables.label)),
  ])

  return (
    <div className="grid gap-6">
      <PageHeader
        eyebrow="QR Studio"
        title="Design custom QR codes for every table & channel"
        description="Embed your restaurant logo or upload a custom mark, style every color, headline, and frame, then download print-ready SVGs, PNGs, or a bulk ZIP — zero storage wasted."
      />
      <QrStudio
        restaurant={{
          slug: restaurant.slug,
          name: restaurant.name,
          logoUrl: restaurant.logoUrl ?? '',
          primaryColor: branding.primaryColor,
          paperColor: theme.paper,
          inkColor: theme.ink,
        }}
        links={links.map((link) => ({
          id: link.id,
          code: link.code,
          label: link.label,
          channelLabel: channelLabel(link.channel),
        }))}
        tables={tables}
        appUrl={appUrl}
      />
      <LinkForm />
    </div>
  )
}
