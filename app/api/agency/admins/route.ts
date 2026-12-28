import { NextResponse } from 'next/server'
import { desc } from 'drizzle-orm'
import { getAgencyAdmin } from '@/lib/agency/auth'
import { db } from '@/lib/db'
import { agencyAdmins } from '@/lib/db/schema'

/**
 * Single-account agency mode: read-only listing of the agency owner account.
 * Additional agency accounts cannot be created via the API.
 */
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

export async function POST() {
  return NextResponse.json(
    { ok: false, error: 'Agency portal is locked to a single owner account.' },
    { status: 403 },
  )
}

export async function DELETE() {
  return NextResponse.json(
    { ok: false, error: 'Agency portal is locked to a single owner account.' },
    { status: 403 },
  )
}
