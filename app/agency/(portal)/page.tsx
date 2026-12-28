import { AgencyAccountsDashboard } from '@/components/agency/accounts-dashboard'
import { getAgencySettings } from '@/lib/agency/auth'
import { listAgencySubAccounts } from '@/lib/agency/service'

export const dynamic = 'force-dynamic'

export default async function AgencyHomePage() {
  const [overview, settings] = await Promise.all([listAgencySubAccounts(), getAgencySettings()])

  return (
    <AgencyAccountsDashboard
      initialData={overview}
      defaultPlan={settings.defaultPlan}
      primaryColor={settings.primaryColor}
      appDomain={settings.appDomain}
    />
  )
}
