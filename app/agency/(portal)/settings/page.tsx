import { desc } from 'drizzle-orm'
import { AgencySettingsManager } from '@/components/agency/settings-manager'
import { getAgencySettings, requireAgencyAdmin } from '@/lib/agency/auth'
import { getCfAccessConfig } from '@/lib/agency/cf-access'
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
        pinHash: agencyAdmins.pinHash,
        pinUpdatedAt: agencyAdmins.pinUpdatedAt,
        lastLoginAt: agencyAdmins.lastLoginAt,
      })
      .from(agencyAdmins)
      .orderBy(desc(agencyAdmins.createdAt)),
  ])

  const { allowedEmails, teamDomain } = getCfAccessConfig()
  const adminMap = new Map(allAdmins.map((a) => [a.email.toLowerCase(), a]))
  const authorizedRows = allowedEmails.map((email) => {
    const row = adminMap.get(email)
    return {
      email,
      name: row?.name ?? email,
      hasPin: Boolean(row?.pinHash),
      pinUpdatedAt: row?.pinUpdatedAt ? row.pinUpdatedAt.toISOString() : null,
      lastLoginAt: row?.lastLoginAt ? row.lastLoginAt.toISOString() : null,
      isCurrent: email === admin.email.toLowerCase(),
    }
  })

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
      authorizedEmails={authorizedRows}
      currentEmail={admin.email}
      teamDomain={teamDomain}
    />
  )
}
