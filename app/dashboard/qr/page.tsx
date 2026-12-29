import { headers } from 'next/headers'
import { asc, desc, eq } from 'drizzle-orm'
import { PageHeader } from '@/components/ui/brand'
import { QrStudio } from '@/components/dashboard/qr-studio'
import { db } from '@/lib/db'
import { restaurantTables, trackingLinks } from '@/lib/db/schema'
import { requireContext } from '@/lib/auth/context'
import { getThemePreset, resolveBranding } from '@/lib/branding'
import { channelLabel } from '@/lib/services/dashboard'
import { formatPhoneDisplay } from '@/lib/phone'
import { resolveAppUrl } from '@/lib/urls'
import type { QrDesignOptions } from '@/lib/qr-svg'

export const metadata = { title: 'QR Studio' }
export const dynamic = 'force-dynamic'

export default async function QrPage({
  searchParams,
}: {
  searchParams: Promise<{ table?: string; tab?: string }>
}) {
  const [params, context] = await Promise.all([searchParams, requireContext('links:write')])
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
      .select({
        id: restaurantTables.id,
        label: restaurantTables.label,
        zone: restaurantTables.zone,
        seats: restaurantTables.seats,
        qrCode: restaurantTables.qrCode,
      })
      .from(restaurantTables)
      .where(eq(restaurantTables.restaurantId, restaurant.id))
      .orderBy(asc(restaurantTables.zone), asc(restaurantTables.label)),
  ])

  return (
    <div className="grid gap-4">
      <PageHeader
        title="QR Studio & Tables"
        description="Create tables, preview live QR codes, customize print-ready posters, and export bulk ZIPs."
      />
      <QrStudio
        restaurant={{
          slug: restaurant.slug,
          name: restaurant.name,
          place: [restaurant.locality, restaurant.city].filter(Boolean).join(', '),
          phone: formatPhoneDisplay(restaurant.phone),
          logoUrl: restaurant.logoUrl ?? '',
          primaryColor: branding.primaryColor,
          paperColor: theme.paper,
          inkColor: theme.ink,
          mutedColor: theme.muted,
          lineColor: theme.line,
        }}
        initialSavedDesign={(branding.qrDesign ?? null) as QrDesignOptions | null}
        links={links.map((link) => ({
          id: link.id,
          code: link.code,
          label: link.label,
          channelLabel: channelLabel(link.channel),
        }))}
        initialTables={tables}
        appUrl={appUrl}
        initialSelectedTableCode={params.table ?? undefined}
        initialTab={params.table ? 'designer' : params.tab === 'bulk' ? 'bulk' : undefined}
      />
    </div>
  )
}
