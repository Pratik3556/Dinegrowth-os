'use server'

import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { destroySession, getSessionUser, setActiveOutlet } from '@/lib/auth/session'
import { listMemberships } from '@/lib/auth/context'

export async function signOutAction() {
  await destroySession()
  redirect('/login')
}

export async function switchOutletAction(restaurantId: string) {
  const user = await getSessionUser()
  if (!user) redirect('/login')
  // Only outlets the user is actually a member of can become active.
  const memberships = await listMemberships(user.id)
  if (!memberships.some((m) => m.restaurant.id === restaurantId)) {
    return { ok: false as const, error: 'You do not have access to that outlet.' }
  }
  await setActiveOutlet(restaurantId)
  revalidatePath('/dashboard', 'layout')
  redirect('/auth/continue')
}
