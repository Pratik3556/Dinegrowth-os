import { AgencyAccountsDashboard } from '@/components/agency/accounts-dashboard'
import { getAgencySettings, requireAgencyAdmin } from '@/lib/agency/auth'
import { listAgencySubAccounts } from '@/lib/agency/service'

export const dynamic = 'force-dynamic'

export default async function AgencyHomePage() {
  const [admin, overview, settings] = await Promise.all([
    requireAgencyAdmin(),
    listAgencySubAccounts(),
    getAgencySettings(),
  ])

  return (
    <AgencyAccountsDashboard
      initialData={overview}
      defaultPlan={settings.defaultPlan}
      primaryColor={settings.primaryColor}
      appDomain={settings.appDomain}
      canRestore={admin.role === 'super_admin'}
    />
  )
}
