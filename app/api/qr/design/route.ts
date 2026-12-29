import { NextResponse } from 'next/server'
import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '@/lib/db'
import { restaurants } from '@/lib/db/schema'
import { getContext } from '@/lib/auth/context'
import { can } from '@/lib/permissions'
import { resolveBranding } from '@/lib/branding'

export const dynamic = 'force-dynamic'

const hexOpt = z.string().regex(/^#[0-9a-fA-F]{6}$/).optional()

const qrDesignSchema = z.object({
  template: z
    .enum(['table_tent', 'obsidian_luxe', 'modern_split', 'acrylic_minimal', 'takeaway_flyer', 'review_stand'])
    .optional(),
  primaryColor: hexOpt,
  paperColor: hexOpt,
  inkColor: hexOpt,
  qrColor: hexOpt,
  qrColor2: hexOpt,
  qrGradient: z.boolean().optional(),
  eyeColor: hexOpt,
  qrBgColor: hexOpt,
  dotStyle: z.enum(['square', 'rounded', 'dots', 'diamond', 'classy']).optional(),
  eyeStyle: z.enum(['square', 'rounded', 'circle']).optional(),
  errorLevel: z.enum(['M', 'Q', 'H']).optional(),
  logoScale: z.number().finite().min(0.14).max(0.28).optional(),
  scanBrackets: z.boolean().optional(),
  cardShadow: z.boolean().optional(),
  fontStyle: z.enum(['sans', 'serif', 'mono']).optional(),
  frameStyle: z.enum(['card', 'border', 'banner', 'minimal', 'brackets']).optional(),
  showLogo: z.boolean().optional(),
  logoUrl: z.string().max(400).optional(),
  logoShape: z.enum(['rounded', 'circle', 'square']).optional(),
  headline: z.string().max(60).optional(),
  subheadline: z.string().max(90).optional(),
  ctaText: z.string().max(50).optional(),
  footerText: z.string().max(90).optional(),
  wifiName: z.string().max(40).optional(),
  wifiPassword: z.string().max(40).optional(),
  instagramHandle: z.string().max(40).optional(),
  showPhone: z.boolean().optional(),
  showUrl: z.boolean().optional(),
  showTableBadge: z.boolean().optional(),
  showStars: z.boolean().optional(),
})

/** Persists ONLY the lightweight JSON design preferences inside `restaurants.branding.qrDesign` — zero images or SVGs stored. */
export async function PATCH(request: Request) {
  const context = await getContext()
  if (!context) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 })
  if (!can(context.role, 'links:write') && !can(context.role, 'settings:write')) {
    return NextResponse.json({ ok: false, error: 'Forbidden' }, { status: 403 })
  }

  const parsed = qrDesignSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid QR design settings.' },
      { status: 400 },
    )
  }

  // Strip undefined values & keep logoUrl only if it's a short URL (never persist base64 images!)
  const cleanDesign: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(parsed.data)) {
    if (v === undefined) continue
    if (k === 'logoUrl' && typeof v === 'string' && v.startsWith('data:')) continue
    cleanDesign[k] = v
  }

  const currentBranding = resolveBranding(context.restaurant.branding)
  await db
    .update(restaurants)
    .set({
      branding: {
        ...currentBranding,
        qrDesign: cleanDesign,
      },
      updatedAt: new Date(),
    })
    .where(eq(restaurants.id, context.restaurant.id))

  return NextResponse.json({ ok: true, qrDesign: cleanDesign })
}
