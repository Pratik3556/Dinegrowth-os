import { AgencyActivityView } from '@/components/agency/activity-view'
import { getAgencyActivityLogs } from '@/lib/agency/insights'

export const dynamic = 'force-dynamic'

export default async function AgencyActivityPage() {
  const data = await getAgencyActivityLogs()
  return <AgencyActivityView data={data} />
}
