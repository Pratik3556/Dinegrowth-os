import { NextResponse } from 'next/server'
import { desc, eq } from 'drizzle-orm'
import { z } from 'zod'
import { getAgencyAdmin } from '@/lib/agency/auth'
import { db } from '@/lib/db'
import { agencyBroadcasts } from '@/lib/db/schema'

const createSchema = z.object({
  title: z.string().trim().min(2).max(80),
  message: z.string().trim().min(4).max(280),
  tone: z.enum(['info', 'success', 'warning']).default('info'),
  target: z.enum(['all', 'active', 'trial']).default('all'),
  expiresAt: z.string().nullable().optional(),
})

const patchSchema = z.object({
  id: z.string().uuid(),
  isActive: z.boolean(),
})

const deleteSchema = z.object({
  id: z.string().uuid(),
})

export async function GET() {
  const admin = await getAgencyAdmin()
  if (!admin) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 })

  const rows = await db
    .select()
    .from(agencyBroadcasts)
    .orderBy(desc(agencyBroadcasts.createdAt))
  return NextResponse.json({ ok: true, broadcasts: rows })
}

export async function POST(request: Request) {
  const admin = await getAgencyAdmin()
  if (!admin) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 })

  const parsed = createSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid broadcast.' },
      { status: 400 },
    )
  }

  const expiresDate = parsed.data.expiresAt ? new Date(parsed.data.expiresAt) : null
  const [created] = await db
    .insert(agencyBroadcasts)
    .values({
      title: parsed.data.title,
      message: parsed.data.message,
      tone: parsed.data.tone,
      target: parsed.data.target,
      isActive: true,
      expiresAt: expiresDate && !Number.isNaN(expiresDate.getTime()) ? expiresDate : null,
    })
    .returning()

  return NextResponse.json({ ok: true, broadcast: created }, { status: 201 })
}

export async function PATCH(request: Request) {
  const admin = await getAgencyAdmin()
  if (!admin) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 })

  const parsed = patchSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: 'Invalid request.' }, { status: 400 })
  }

  const [updated] = await db
    .update(agencyBroadcasts)
    .set({ isActive: parsed.data.isActive })
    .where(eq(agencyBroadcasts.id, parsed.data.id))
    .returning()

  return NextResponse.json({ ok: true, broadcast: updated })
}

export async function DELETE(request: Request) {
  const admin = await getAgencyAdmin()
  if (!admin) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 })

  const parsed = deleteSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: 'Invalid request.' }, { status: 400 })
  }

  await db.delete(agencyBroadcasts).where(eq(agencyBroadcasts.id, parsed.data.id))
  return NextResponse.json({ ok: true })
}
