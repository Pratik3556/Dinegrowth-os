import { NextResponse } from 'next/server'
import { eq } from 'drizzle-orm'
import { getAgencyAdmin, getAgencySettings } from '@/lib/agency/auth'
import { db } from '@/lib/db'
import { agencySettings } from '@/lib/db/schema'
import { uiThemeSchema } from '@/lib/ui-theme'

export const dynamic = 'force-dynamic'

export async function PATCH(request: Request) {
  const admin = await getAgencyAdmin()
  if (!admin) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 })

  const parsed = uiThemeSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid appearance settings.' },
      { status: 400 },
    )
  }

  await getAgencySettings()
  await db
    .update(agencySettings)
    .set({
      uiTheme: parsed.data,
      updatedAt: new Date(),
    })
    .where(eq(agencySettings.id, 'default'))

  return NextResponse.json({ ok: true, uiTheme: parsed.data })
}
