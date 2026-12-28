import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { AgencyPinScreen } from '@/components/agency/pin-screen'
import {
  ensureAgencyAdminByEmail,
  getAgencyAdmin,
  getAgencySettings,
} from '@/lib/agency/auth'
import { verifyCfAccessIdentity } from '@/lib/agency/cf-access'

export const metadata: Metadata = {
  title: 'Unlock Agency · DineGrowth',
  robots: { index: false, follow: false },
}

export const dynamic = 'force-dynamic'

export default async function AgencyLoginPage() {
  const identity = await verifyCfAccessIdentity()
  if (!identity.ok) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-paper p-6">
        <div className="max-w-sm rounded-xl border border-line bg-white p-6 text-center">
          <h1 className="text-[18px] font-semibold text-ink">Access restricted</h1>
          <p className="mt-2 text-[13px] text-muted">{identity.reason}</p>
        </div>
      </div>
    )
  }

  const existing = await getAgencyAdmin()
  if (existing) redirect('/agency')

  const [admin, settings] = await Promise.all([
    ensureAgencyAdminByEmail(identity.email),
    getAgencySettings(),
  ])

  return (
    <AgencyPinScreen
      mode={admin.pinHash ? 'unlock' : 'setup'}
      email={identity.email}
      agencyName={settings.agencyName}
      primaryColor={settings.primaryColor}
      devBypass={identity.devBypass}
    />
  )
}
