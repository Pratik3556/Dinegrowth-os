import { redirect } from 'next/navigation'
import { getContext, homePathForRole } from '@/lib/auth/context'
import { getSessionUser } from '@/lib/auth/session'

export const dynamic = 'force-dynamic'

export default async function ContinuePage() {
  const user = await getSessionUser()
  if (!user) redirect('/login')

  const context = await getContext()
  if (!context) redirect('/onboarding')
  redirect(homePathForRole(context.role))
}
