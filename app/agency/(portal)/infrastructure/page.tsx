import type { Metadata } from 'next'
import { InfrastructureDashboard } from '@/components/agency/infrastructure-dashboard'
import { getAgencySettings, requireAgencyAdmin } from '@/lib/agency/auth'
import { getInfraDashboardPayload } from '@/lib/agency/infrastructure/collector'

export const metadata: Metadata = {
  title: 'Infrastructure Health',
}

export const dynamic = 'force-dynamic'

export default async function AgencyInfrastructurePage() {
  const [, settings, data] = await Promise.all([
    requireAgencyAdmin(),
    getAgencySettings(),
    getInfraDashboardPayload(),
  ])

  return <InfrastructureDashboard initialData={data} primaryColor={settings.primaryColor} />
}
