import type { Metadata } from 'next'
import { AgencyShell } from '@/components/agency/shell'
import { getAgencySettings, requireAgencyAdmin } from '@/lib/agency/auth'

export const metadata: Metadata = {
  title: { default: 'Agency', template: '%s · DineGrowth Agency' },
  robots: { index: false, follow: false },
}

export const dynamic = 'force-dynamic'

export default async function AgencyPortalLayout({ children }: { children: React.ReactNode }) {
  const [admin, settings] = await Promise.all([requireAgencyAdmin(), getAgencySettings()])

  return (
    <AgencyShell
      agencyName={settings.agencyName}
      primaryColor={settings.primaryColor}
      appDomain={settings.appDomain}
      admin={{ name: admin.name, email: admin.email, role: admin.role }}
    >
      {children}
    </AgencyShell>
  )
}
