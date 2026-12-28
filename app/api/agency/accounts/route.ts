import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getAgencyAdmin } from '@/lib/agency/auth'
import { createClientSubAccount, listAgencySubAccounts } from '@/lib/agency/service'
import { planValues } from '@/lib/validation'

const createAccountSchema = z.object({
  name: z.string().trim().min(2, 'Enter restaurant name').max(100),
  slug: z.string().trim().max(48).optional(),
  city: z.string().trim().min(2, 'Enter city').max(60),
  locality: z.string().trim().max(80).optional(),
  cuisine: z.string().trim().min(2, 'Enter cuisine').max(80),
  format: z.string().trim().max(80).optional(),
  phone: z.string().trim().min(10, 'Enter a 10-digit phone number').max(20),
  ownerName: z.string().trim().min(2, 'Enter owner name').max(80),
  ownerEmail: z.string().trim().email('Enter a valid owner email'),
  plan: z.enum(planValues).default('digital_setup'),
  accountStatus: z.enum(['active', 'trial']).default('trial'),
  amountInr: z.number().finite().min(0).max(500_000).optional(),
  agencyNotes: z.string().trim().max(1500).optional(),
  sendWelcomeEmail: z.boolean().default(true),
})

export async function GET() {
  const admin = await getAgencyAdmin()
  if (!admin) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 })
  const data = await listAgencySubAccounts()
  return NextResponse.json({ ok: true, ...data })
}

export async function POST(request: Request) {
  const admin = await getAgencyAdmin()
  if (!admin) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 })

  const parsed = createAccountSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid sub-account details.' },
      { status: 400 },
    )
  }

  const result = await createClientSubAccount(parsed.data)
  if (!result.ok) {
    return NextResponse.json({ ok: false, error: result.error }, { status: 400 })
  }

  return NextResponse.json(result, { status: 201 })
}
