import { AgencyAnalyticsDashboard } from '@/components/agency/analytics-dashboard'
import { getAgencySettings } from '@/lib/agency/auth'
import { getRichAgencyAnalytics } from '@/lib/agency/analytics'

export const dynamic = 'force-dynamic'

export default async function AgencyAnalyticsPage() {
  const [data, settings] = await Promise.all([
    getRichAgencyAnalytics('30d'),
    getAgencySettings(),
  ])
  return <AgencyAnalyticsDashboard initialData={data} primaryColor={settings.primaryColor} />
}
