import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { AgencyLoginForm } from '@/components/agency/login-form'
import { getAgencyAdmin, getAgencySettings, hasAnyAgencyAdmin } from '@/lib/agency/auth'

export const metadata: Metadata = {
  title: 'Agency Sign In · DineGrowth',
  robots: { index: false, follow: false },
}

export const dynamic = 'force-dynamic'

export default async function AgencyLoginPage() {
  const existing = await getAgencyAdmin()
  if (existing) redirect('/agency')

  const [needsSetup, settings] = await Promise.all([
    hasAnyAgencyAdmin().then((has) => !has),
    getAgencySettings(),
  ])

  return (
    <AgencyLoginForm
      needsSetup={needsSetup}
      setupKeyRequired={Boolean(process.env.AGENCY_SETUP_KEY?.trim())}
      agencyName={settings.agencyName}
      primaryColor={settings.primaryColor}
      supportEmail={settings.supportEmail}
    />
  )
}
