import Link from 'next/link'
import { PageHeader } from '@/components/ui/brand'
import { OrderExceptionsView } from '@/components/dashboard/order-exceptions-view'
import { requireContext } from '@/lib/auth/context'
import {
  listOrderExceptionsAndHistory,
  type ExceptionFilter,
} from '@/lib/services/order-lifecycle'

export const metadata = { title: 'Order History & Exceptions' }
export const dynamic = 'force-dynamic'

const VALID_FILTERS = new Set<ExceptionFilter>(['all', 'exceptions', 'cancellations', 'edits', 'paid'])

export default async function OrderExceptionsPage({
  searchParams,
}: {
  searchParams: Promise<{ filter?: string }>
}) {
  const [{ filter }, context] = await Promise.all([
    searchParams,
    requireContext('orders:exceptions'),
  ])

  const activeFilter: ExceptionFilter =
    filter && VALID_FILTERS.has(filter as ExceptionFilter)
      ? (filter as ExceptionFilter)
      : 'exceptions'

  const data = await listOrderExceptionsAndHistory(context.restaurant.id, activeFilter)

  return (
    <div className="grid gap-4">
      <PageHeader
        eyebrow="Audit Trail"
        title="Order History & Exceptions"
        description="Track every cancellation, void, item edit, stock restoration, waste mark, and paid-bill adjustment."
        actions={
          <Link href="/dashboard/waiter" className="dg-btn dg-btn-outline dg-btn-sm">
            Waiter Portal
          </Link>
        }
      />
      <OrderExceptionsView
        initialFilter={activeFilter}
        events={data.events}
        closedSessions={data.closedSessions}
        summary={data.summary}
      />
    </div>
  )
}
