import { PageHeader } from '@/components/ui/brand'
import { FinanceDashboard } from '@/components/dashboard/finance-dashboard'
import { requireContext } from '@/lib/auth/context'
import { getFinanceOverview } from '@/lib/services/finance'

export const metadata = { title: 'Finances' }
export const dynamic = 'force-dynamic'

export default async function FinancePage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string }>
}) {
  const [params, context] = await Promise.all([searchParams, requireContext('finance:read')])
  const range =
    params.range === '7d' || params.range === '90d' || params.range === 'all' ? params.range : '30d'
  const overview = await getFinanceOverview(context.restaurant.id, range)

  return (
    <div className="grid gap-4">
      <PageHeader
        eyebrow="Finances · Owner only"
        title="Revenue, expenses & profit"
        description="Live dine-in sales pull automatically from paid table bills. Track ingredients, salaries, rent, and extra income for real daily profit."
      />
      <FinanceDashboard data={overview} />
    </div>
  )
}
