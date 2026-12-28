import { redirect } from 'next/navigation'

export default function AgencyToolsRedirect() {
  redirect('/agency/settings?tab=tools')
}
