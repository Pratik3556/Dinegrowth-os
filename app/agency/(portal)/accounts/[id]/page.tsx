import { notFound } from 'next/navigation'
import { z } from 'zod'
import { AgencyAccountDetail } from '@/components/agency/account-detail'
import { getAgencySettings, requireAgencyAdmin } from '@/lib/agency/auth'
import { getAgencySubAccountDetail } from '@/lib/agency/service'

export const dynamic = 'force-dynamic'

const uuidSchema = z.string().uuid()

export default async function AgencyAccountDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  if (!uuidSchema.safeParse(id).success) notFound()

  const [admin, settings, account] = await Promise.all([
    requireAgencyAdmin(),
    getAgencySettings(),
    getAgencySubAccountDetail(id),
  ])
  if (!account) notFound()

  return (
    <AgencyAccountDetail
      initialAccount={account}
      primaryColor={settings.primaryColor}
      appDomain={settings.appDomain}
      canDelete={admin.role === 'super_admin'}
    />
  )
}
