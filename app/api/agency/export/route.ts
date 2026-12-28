import { NextResponse } from 'next/server'
import { getAgencyAdmin } from '@/lib/agency/auth'
import { listAgencySubAccounts } from '@/lib/agency/service'

function csvEscape(value: string | number | null | undefined): string {
  const str = String(value ?? '')
  return /[",\n\r]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str
}

export async function GET() {
  const admin = await getAgencyAdmin()
  if (!admin) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 })

  const { accounts } = await listAgencySubAccounts()
  const headers = [
    'Name',
    'Slug',
    'City',
    'Locality',
    'Cuisine',
    'Owner Name',
    'Owner Email',
    'OTP Verified',
    'Plan',
    'Status',
    'Monthly Fee (INR)',
    'Orders 30d',
    'Revenue 30d (INR)',
    'Guests',
    'Staff',
    'Tables',
    'Created At',
  ]

  const rows = accounts.map((a) =>
    [
      a.name,
      a.slug,
      a.city,
      a.locality ?? '',
      a.cuisine,
      a.owner?.name ?? '',
      a.owner?.email ?? '',
      a.owner?.emailVerifiedAt ? 'Yes' : 'No',
      a.subscription.planName,
      a.accountStatus,
      a.subscription.amountInr,
      a.stats.orders30d,
      a.stats.revenue30dInr,
      a.stats.guestsCount,
      a.stats.staffCount,
      a.stats.tablesCount,
      a.createdAt.slice(0, 10),
    ]
      .map(csvEscape)
      .join(','),
  )

  const csv = [headers.join(','), ...rows].join('\n')
  return new NextResponse(csv, {
    status: 200,
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="dinegrowth-sub-accounts-${new Date().toISOString().slice(0, 10)}.csv"`,
      'cache-control': 'no-store',
    },
  })
}
