import { desc } from 'drizzle-orm'
import { AgencyBroadcastsManager } from '@/components/agency/broadcasts-manager'
import { getAgencySettings } from '@/lib/agency/auth'
import { db } from '@/lib/db'
import { agencyBroadcasts } from '@/lib/db/schema'

export const dynamic = 'force-dynamic'

export default async function AgencyBroadcastsPage() {
  const [rows, settings] = await Promise.all([
    db.select().from(agencyBroadcasts).orderBy(desc(agencyBroadcasts.createdAt)),
    getAgencySettings(),
  ])

  return (
    <AgencyBroadcastsManager
      initialBroadcasts={rows.map((r) => ({
        id: r.id,
        title: r.title,
        message: r.message,
        tone: r.tone,
        target: r.target,
        isActive: r.isActive,
        expiresAt: r.expiresAt ? r.expiresAt.toISOString() : null,
        createdAt: r.createdAt.toISOString(),
      }))}
      primaryColor={settings.primaryColor}
    />
  )
}
