import { headers } from 'next/headers'
import { desc, eq } from 'drizzle-orm'
import { PageHeader } from '@/components/ui/brand'
import { QrStudio } from '@/components/dashboard/qr-studio'
import { LinkForm } from '@/components/dashboard/link-form'
import { db } from '@/lib/db'
import { trackingLinks } from '@/lib/db/schema'
import { requireContext } from '@/lib/auth/context'
import { channelLabel } from '@/lib/services/dashboard'
import { resolveAppUrl } from '@/lib/urls'

export const metadata = { title: 'QR Studio' }
export const dynamic = 'force-dynamic'

export default async function QrPage() {
  const context = await requireContext('links:write')
  const appUrl = resolveAppUrl(await headers())

  const links = await db
    .select()
    .from(trackingLinks)
    .where(eq(trackingLinks.restaurantId, context.restaurant.id))
    .orderBy(desc(trackingLinks.createdAt))

  return (
    <div className="grid gap-6">
      <PageHeader
        eyebrow="QR Studio"
        title="Print-ready QR codes in your colours"
        description="Table tents, takeaway flyers and counter review stands — each generated as a crisp SVG with a tracked QR baked in. Print them, and every scan shows up in Analytics."
      />
      <QrStudio
        links={links.map((link) => ({
          id: link.id,
          code: link.code,
          label: link.label,
          channelLabel: channelLabel(link.channel),
        }))}
        appUrl={appUrl}
      />
      <LinkForm />
    </div>
  )
}
