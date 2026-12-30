import { NextResponse } from 'next/server'
import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { getAgencyAdmin, getAgencySettings } from '@/lib/agency/auth'
import { db } from '@/lib/db'
import { agencySettings } from '@/lib/db/schema'
import { planValues } from '@/lib/validation'
import { uiThemeSchema } from '@/lib/ui-theme'

const updateSchema = z.object({
  agencyName: z.string().trim().min(2).max(80),
  supportEmail: z.string().trim().email(),
  primaryColor: z.string().trim().regex(/^#[0-9a-fA-F]{6}$/, 'Use a valid hex color like #800e16'),
  logoUrl: z.string().trim().max(500).nullable().optional(),
  appDomain: z.string().trim().min(3).max(120),
  agencyDomain: z.string().trim().min(3).max(120),
  defaultPlan: z.enum(planValues),
  defaultTrialDays: z.number().int().min(1).max(90),
  legalName: z.string().trim().max(120).nullable().optional(),
  gstin: z.string().trim().max(24).nullable().optional(),
  address: z.string().trim().max(300).nullable().optional(),
  invoicePrefix: z.string().trim().min(2).max(16).optional(),
  uiTheme: uiThemeSchema.optional(),
})

export async function GET() {
  const admin = await getAgencyAdmin()
  if (!admin) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 })
  const settings = await getAgencySettings()
  return NextResponse.json({ ok: true, settings })
}

export async function PATCH(request: Request) {
  const admin = await getAgencyAdmin()
  if (!admin) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 })

  const parsed = updateSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid settings.' },
      { status: 400 },
    )
  }

  await getAgencySettings()
  const [updated] = await db
    .update(agencySettings)
    .set({
      agencyName: parsed.data.agencyName,
      supportEmail: parsed.data.supportEmail,
      primaryColor: parsed.data.primaryColor,
      logoUrl: parsed.data.logoUrl ? parsed.data.logoUrl : null,
      appDomain: parsed.data.appDomain,
      agencyDomain: parsed.data.agencyDomain,
      defaultPlan: parsed.data.defaultPlan,
      defaultTrialDays: parsed.data.defaultTrialDays,
      legalName: parsed.data.legalName || null,
      gstin: parsed.data.gstin || null,
      address: parsed.data.address || null,
      invoicePrefix: parsed.data.invoicePrefix?.toUpperCase() || 'DG-INV',
      ...(parsed.data.uiTheme ? { uiTheme: parsed.data.uiTheme } : {}),
      updatedAt: new Date(),
    })
    .where(eq(agencySettings.id, 'default'))
    .returning()

  return NextResponse.json({ ok: true, settings: updated })
}
