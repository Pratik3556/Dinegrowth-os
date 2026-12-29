import { NextResponse } from 'next/server'
import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '@/lib/db'
import { restaurants } from '@/lib/db/schema'
import { getContext } from '@/lib/auth/context'
import { can } from '@/lib/permissions'
import { resolveBranding } from '@/lib/branding'

export const dynamic = 'force-dynamic'

const zoneSchema = z.object({
  id: z.string().min(1).max(40),
  name: z.string().trim().min(1).max(40),
  floorMaterial: z.enum(['wood', 'marble', 'terracotta', 'grass', 'deck', 'slate']).default('wood'),
  x: z.number().finite().min(0).max(1000).default(500),
  y: z.number().finite().min(0).max(1000).default(500),
  width: z.number().finite().min(140).max(1000).default(900),
  height: z.number().finite().min(140).max(1000).default(820),
})

const propSchema = z.object({
  id: z.string().min(1).max(40),
  kind: z.enum([
    'tree',
    'fountain',
    'bridge',
    'pond',
    'planter',
    'sofa',
    'bar',
    'stage',
    'pillar',
    'arch',
  ]),
  zone: z.string().trim().min(1).max(40),
  x: z.number().finite().min(40).max(960),
  y: z.number().finite().min(40).max(960),
  rotation: z.number().finite().min(0).max(360).default(0),
  scale: z.number().finite().min(0.6).max(2.2).default(1),
})

const sceneSchema = z.object({
  zones: z.array(zoneSchema).max(20),
  props: z.array(propSchema).max(120),
})

export async function PATCH(request: Request) {
  const context = await getContext()
  if (!context) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 })
  if (context.role !== 'owner' && !can(context.role, 'settings:write')) {
    return NextResponse.json({ ok: false, error: 'Only owners or managers can edit the floor plan.' }, { status: 403 })
  }

  const parsed = sceneSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error.issues[0]?.message ?? 'Could not save floor details.' },
      { status: 400 },
    )
  }

  const current = resolveBranding(context.restaurant.branding)
  await db
    .update(restaurants)
    .set({
      branding: {
        ...current,
        floorScene: parsed.data,
      },
      updatedAt: new Date(),
    })
    .where(eq(restaurants.id, context.restaurant.id))

  return NextResponse.json({ ok: true, floorScene: parsed.data })
}
