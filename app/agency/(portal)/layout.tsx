import type { Metadata } from 'next'
import { AgencyShell } from '@/components/agency/shell'
import { getAgencySettings, requireAgencyAdmin } from '@/lib/agency/auth'
import { listSwitcherAccounts } from '@/lib/agency/switcher'
import { resolveUiTheme } from '@/lib/ui-theme'

export const metadata: Metadata = {
  title: { default: 'Agency', template: '%s · DineGrowth Agency' },
  robots: { index: false, follow: false },
}

export const dynamic = 'force-dynamic'

export default async function AgencyPortalLayout({ children }: { children: React.ReactNode }) {
  const [admin, settings, accounts] = await Promise.all([
    requireAgencyAdmin(),
    getAgencySettings(),
    listSwitcherAccounts(),
  ])

  return (
    <AgencyShell
      agencyName={settings.agencyName}
      primaryColor={settings.primaryColor}
      appDomain={settings.appDomain}
      accounts={accounts}
      initialUiTheme={resolveUiTheme(settings.uiTheme, settings.primaryColor)}
      admin={{ name: admin.name, email: admin.email, role: admin.role }}
    >
      {children}
    </AgencyShell>
  )
}
