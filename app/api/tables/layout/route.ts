import { NextResponse } from 'next/server'
import { and, eq } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '@/lib/db'
import { restaurantTables } from '@/lib/db/schema'
import { getContext } from '@/lib/auth/context'
import { can } from '@/lib/permissions'
import { bumpOrdersVersion } from '@/lib/services/orders'

export const dynamic = 'force-dynamic'

const layoutSchema = z.object({
  tables: z
    .array(
      z.object({
        id: z.string().uuid(),
        layoutX: z.number().finite().min(40).max(960),
        layoutY: z.number().finite().min(60).max(940),
        shape: z.enum(['square', 'round', 'booth', 'rect']).optional(),
        zone: z.string().trim().min(1).max(40).optional(),
        seats: z.number().int().min(1).max(24).optional(),
      }),
    )
    .min(1)
    .max(200),
})

export async function PATCH(request: Request) {
  const context = await getContext()
  if (!context) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 })
  if (context.role !== 'owner' && !can(context.role, 'settings:write')) {
    return NextResponse.json({ ok: false, error: 'Only owners or managers can edit the floor plan.' }, { status: 403 })
  }

  const parsed = layoutSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid layout payload.' },
      { status: 400 },
    )
  }

  const restaurantId = context.restaurant.id
  await db.transaction(async (tx) => {
    for (const item of parsed.data.tables) {
      await tx
        .update(restaurantTables)
        .set({
          layoutX: Math.round(item.layoutX),
          layoutY: Math.round(item.layoutY),
          ...(item.shape ? { shape: item.shape } : {}),
          ...(item.zone ? { zone: item.zone } : {}),
          ...(item.seats ? { seats: item.seats } : {}),
        })
        .where(and(eq(restaurantTables.id, item.id), eq(restaurantTables.restaurantId, restaurantId)))
    }
  })

  await bumpOrdersVersion(restaurantId)
  return NextResponse.json({ ok: true })
}
