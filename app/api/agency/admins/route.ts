import { NextResponse } from 'next/server'
import { desc, eq } from 'drizzle-orm'
import { z } from 'zod'
import { getAgencyAdmin, hashPassword } from '@/lib/agency/auth'
import { db } from '@/lib/db'
import { agencyAdmins } from '@/lib/db/schema'

const createAdminSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email(),
  password: z.string().min(10, 'Password must be at least 10 characters').max(128),
  role: z.enum(['super_admin', 'member']).default('member'),
})

const deleteAdminSchema = z.object({
  adminId: z.string().uuid(),
})

export async function GET() {
  const admin = await getAgencyAdmin()
  if (!admin) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 })

  const rows = await db
    .select({
      id: agencyAdmins.id,
      email: agencyAdmins.email,
      name: agencyAdmins.name,
      role: agencyAdmins.role,
      isActive: agencyAdmins.isActive,
      lastLoginAt: agencyAdmins.lastLoginAt,
      createdAt: agencyAdmins.createdAt,
    })
    .from(agencyAdmins)
    .orderBy(desc(agencyAdmins.createdAt))

  return NextResponse.json({ ok: true, admins: rows })
}

export async function POST(request: Request) {
  const admin = await getAgencyAdmin()
  if (!admin) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 })
  if (admin.role !== 'super_admin') {
    return NextResponse.json({ ok: false, error: 'Only Super Admins can add agency members.' }, { status: 403 })
  }

  const parsed = createAdminSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid team member.' },
      { status: 400 },
    )
  }

  const email = parsed.data.email.toLowerCase()
  const [exists] = await db
    .select({ id: agencyAdmins.id })
    .from(agencyAdmins)
    .where(eq(agencyAdmins.email, email))
    .limit(1)
  if (exists) {
    return NextResponse.json({ ok: false, error: 'An agency admin with that email already exists.' }, { status: 409 })
  }

  const passwordHash = await hashPassword(parsed.data.password)
  const [created] = await db
    .insert(agencyAdmins)
    .values({
      name: parsed.data.name,
      email,
      role: parsed.data.role,
      passwordHash,
      isActive: true,
    })
    .returning({
      id: agencyAdmins.id,
      email: agencyAdmins.email,
      name: agencyAdmins.name,
      role: agencyAdmins.role,
      isActive: agencyAdmins.isActive,
      lastLoginAt: agencyAdmins.lastLoginAt,
      createdAt: agencyAdmins.createdAt,
    })

  return NextResponse.json({ ok: true, admin: created }, { status: 201 })
}

export async function DELETE(request: Request) {
  const admin = await getAgencyAdmin()
  if (!admin) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 })
  if (admin.role !== 'super_admin') {
    return NextResponse.json({ ok: false, error: 'Only Super Admins can remove agency members.' }, { status: 403 })
  }

  const parsed = deleteAdminSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: 'Invalid member ID.' }, { status: 400 })
  }
  if (parsed.data.adminId === admin.id) {
    return NextResponse.json({ ok: false, error: 'You cannot remove your own active account.' }, { status: 400 })
  }

  await db.delete(agencyAdmins).where(eq(agencyAdmins.id, parsed.data.adminId))
  return NextResponse.json({ ok: true })
}
