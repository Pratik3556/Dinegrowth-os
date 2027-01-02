import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getAgencyAdmin } from '@/lib/agency/auth'
import {
  WIPE_SCOPE_KEYS,
  deleteAgencySubAccount,
  getAgencySubAccountDetail,
  updateAgencySubAccount,
  wipeAgencySubAccountData,
} from '@/lib/agency/service'
import { planValues } from '@/lib/validation'

const orderConfigPatchSchema = z
  .object({
    enableTableBookings: z.boolean().optional(),
    enableDineInOrdering: z.boolean().optional(),
    enableWaiterPortal: z.boolean().optional(),
    enableKitchenPortal: z.boolean().optional(),
    enableVouchers: z.boolean().optional(),
    enablePrivateDining: z.boolean().optional(),
    enableFloorMap: z.boolean().optional(),
    enable3dFloorMap: z.boolean().optional(),
    enableQrStudio: z.boolean().optional(),
    enableReviews: z.boolean().optional(),
    enableFinance: z.boolean().optional(),
    enablePayments: z.boolean().optional(),
    enableStaffPortal: z.boolean().optional(),
    enableLinks: z.boolean().optional(),
    enableAutomation: z.boolean().optional(),
    enableAnalytics: z.boolean().optional(),
  })
  .optional()

const patchSchema = z.object({
  accountStatus: z.enum(['active', 'trial', 'suspended']).optional(),
  agencyNotes: z.string().max(2000).nullable().optional(),
  plan: z.enum(planValues).optional(),
  amountInr: z.number().finite().min(0).max(500_000).optional(),
  currentPeriodEnd: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  orderConfig: orderConfigPatchSchema,
})

const deleteSchema = z.object({
  confirmSlug: z.string().trim().min(1),
  mode: z.enum(['wipe_data', 'delete_account']).optional().default('delete_account'),
  scopes: z.array(z.enum(WIPE_SCOPE_KEYS)).min(1).optional(),
})

const uuidSchema = z.string().uuid()

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const admin = await getAgencyAdmin()
  if (!admin) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 })

  const { id } = await context.params
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json({ ok: false, error: 'Invalid account ID.' }, { status: 400 })
  }

  const detail = await getAgencySubAccountDetail(id)
  if (!detail) return NextResponse.json({ ok: false, error: 'Not found.' }, { status: 404 })
  return NextResponse.json({ ok: true, account: detail })
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const admin = await getAgencyAdmin()
  if (!admin) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 })

  const { id } = await context.params
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json({ ok: false, error: 'Invalid account ID.' }, { status: 400 })
  }

  const parsed = patchSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid update payload.' },
      { status: 400 },
    )
  }

  const result = await updateAgencySubAccount(id, parsed.data)
  if (!result.ok) {
    return NextResponse.json({ ok: false, error: result.error }, { status: 404 })
  }
  const account = await getAgencySubAccountDetail(id)
  return NextResponse.json({ ok: true, account })
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const admin = await getAgencyAdmin()
  if (!admin) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 })
  if (admin.role !== 'super_admin') {
    return NextResponse.json(
      { ok: false, error: 'Only a Super Admin can permanently delete sub-accounts.' },
      { status: 403 },
    )
  }

  const { id } = await context.params
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json({ ok: false, error: 'Invalid account ID.' }, { status: 400 })
  }

  const parsed = deleteSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error.issues[0]?.message ?? 'Type the outlet slug to confirm.' },
      { status: 400 },
    )
  }

  if (parsed.data.mode === 'wipe_data') {
    const result = await wipeAgencySubAccountData(id, parsed.data.confirmSlug, parsed.data.scopes)
    if (!result.ok) {
      return NextResponse.json({ ok: false, error: result.error }, { status: 400 })
    }
    return NextResponse.json({
      ok: true,
      mode: parsed.data.mode,
      deletedFiles: result.deletedFiles,
      deletedStaffCount: result.deletedStaffCount,
      deletedUsersCount: result.deletedUsersCount,
      clearedScopes: result.clearedScopes,
    })
  }

  const result = await deleteAgencySubAccount(id, parsed.data.confirmSlug)
  if (!result.ok) {
    return NextResponse.json({ ok: false, error: result.error }, { status: 400 })
  }
  return NextResponse.json({
    ok: true,
    mode: parsed.data.mode,
    deletedFiles: result.deletedFiles,
    deletedUsersCount: result.deletedUsersCount,
  })
}
