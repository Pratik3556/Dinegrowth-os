import { NextResponse } from 'next/server'
import { eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { restaurants } from '@/lib/db/schema'
import { getContext } from '@/lib/auth/context'
import { can } from '@/lib/permissions'
import { resolveBranding } from '@/lib/branding'
import { uiThemeSchema } from '@/lib/ui-theme'

export const dynamic = 'force-dynamic'

export async function PATCH(request: Request) {
  const context = await getContext()
  if (!context) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 })
  if (!can(context.role, 'settings:write')) {
    return NextResponse.json(
      { ok: false, error: 'Only owners or managers can update outlet appearance.' },
      { status: 403 },
    )
  }

  const parsed = uiThemeSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid appearance settings.' },
      { status: 400 },
    )
  }

  const currentBranding = resolveBranding(context.restaurant.branding)
  await db
    .update(restaurants)
    .set({
      branding: {
        ...currentBranding,
        uiTheme: parsed.data,
      },
      updatedAt: new Date(),
    })
    .where(eq(restaurants.id, context.restaurant.id))

  return NextResponse.json({ ok: true, uiTheme: parsed.data })
}
