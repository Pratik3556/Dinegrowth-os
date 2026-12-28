import { desc } from 'drizzle-orm'
import { AgencySettingsManager } from '@/components/agency/settings-manager'
import { getAgencySettings, requireAgencyAdmin } from '@/lib/agency/auth'
import { db } from '@/lib/db'
import { agencyAdmins } from '@/lib/db/schema'

export const dynamic = 'force-dynamic'

export default async function AgencySettingsPage() {
  const [admin, settings, allAdmins] = await Promise.all([
    requireAgencyAdmin(),
    getAgencySettings(),
    db
      .select({
        id: agencyAdmins.id,
        email: agencyAdmins.email,
        name: agencyAdmins.name,
        role: agencyAdmins.role,
        isActive: agencyAdmins.isActive,
        lastLoginAt: agencyAdmins.lastLoginAt,
        createdAt: agencyAdmins.createdAt,
      })
      .from(agencyAdmins)
      .orderBy(desc(agencyAdmins.createdAt)),
  ])

  return (
    <AgencySettingsManager
      initialSettings={{
        id: settings.id,
        agencyName: settings.agencyName,
        supportEmail: settings.supportEmail,
        primaryColor: settings.primaryColor,
        logoUrl: settings.logoUrl,
        appDomain: settings.appDomain,
        agencyDomain: settings.agencyDomain,
        defaultPlan: settings.defaultPlan,
        defaultTrialDays: settings.defaultTrialDays,
      }}
      initialAdmins={allAdmins.map((a) => ({
        ...a,
        lastLoginAt: a.lastLoginAt ? a.lastLoginAt.toISOString() : null,
        createdAt: a.createdAt.toISOString(),
      }))}
      currentAdminId={admin.id}
      isSuperAdmin={admin.role === 'super_admin'}
    />
  )
}
