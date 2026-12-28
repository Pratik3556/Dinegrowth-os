import { EmailTemplatesViewer } from '@/components/agency/email-templates-viewer'
import { getAgencySettings, requireAgencyAdmin } from '@/lib/agency/auth'
import { getCodebaseEmailCatalog } from '@/lib/agency/email-catalog'

export const dynamic = 'force-dynamic'

export default async function AgencyEmailsPage() {
  const [admin, settings] = await Promise.all([requireAgencyAdmin(), getAgencySettings()])
  const templates = getCodebaseEmailCatalog()

  return (
    <EmailTemplatesViewer
      templates={templates}
      defaultRecipient={admin.email}
      primaryColor={settings.primaryColor}
    />
  )
}
