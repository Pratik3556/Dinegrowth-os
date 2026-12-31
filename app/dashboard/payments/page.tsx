import { PageHeader } from '@/components/ui/brand'
import { PaymentIntegrationsClient } from '@/components/dashboard/payment-integrations'
import { requireContext } from '@/lib/auth/context'
import { readPaymentConfig } from '@/lib/upi'

export const metadata = { title: 'Payment Integrations' }
export const dynamic = 'force-dynamic'

export default async function PaymentsPage() {
  const context = await requireContext('settings:write')
  const config = readPaymentConfig(context.restaurant.branding)

  return (
    <div className="grid gap-4">
      <PageHeader
        eyebrow="Zero-commission UPI"
        title="Payment Integrations"
        description="Connect your existing UPI merchant QR to display live amount-specific payment screens at each table."
      />
      <PaymentIntegrationsClient
        restaurantName={context.restaurant.name}
        initialConfig={config}
      />
    </div>
  )
}
