import { redirect } from 'next/navigation'

export default function AgencyEmailsRedirect() {
  redirect('/agency/settings?tab=emails')
}
