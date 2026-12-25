import { desc, eq } from 'drizzle-orm'
import { PageHeader } from '@/components/ui/brand'
import { VoucherCreator, VoucherDesk } from '@/components/dashboard/voucher-desk'
import { ActionButton } from '@/components/dashboard/action-button'
import { db } from '@/lib/db'
import { guests, vouchers } from '@/lib/db/schema'
import { requireContext } from '@/lib/auth/context'
import { can } from '@/lib/permissions'
import { hasFeature } from '@/lib/plan-features'
import { voidVoucher } from '@/lib/actions/vouchers'
import { formatDateLabel, formatDateTimeIST } from '@/lib/format'
import { formatPhoneDisplay } from '@/lib/phone'
import { VOUCHER_STATE_LABEL } from '@/lib/vouchers'

export const metadata = { title: 'Vouchers' }
export const dynamic = 'force-dynamic'

const STATUS_STYLE: Record<string, string> = {
  active: 'border-green-line bg-green text-ink',
  redeemed: 'border-blue bg-blue text-ink',
  expired: 'border-line bg-paper text-muted',
  void: 'border-line bg-paper text-muted',
}

export default async function VouchersPage() {
  const context = await requireContext('vouchers:read')
  const restaurantId = context.restaurant.id
  const canManage = context.role !== 'host' && can(context.role, 'vouchers:write')

  const [voucherRows, guestRows, vouchersEnabled] = await Promise.all([
    db
      .select({
        voucher: vouchers,
        guestName: guests.name,
        guestPhone: guests.phone,
      })
      .from(vouchers)
      .leftJoin(guests, eq(guests.id, vouchers.guestId))
      .where(eq(vouchers.restaurantId, restaurantId))
      .orderBy(desc(vouchers.createdAt))
      .limit(200),
    db
      .select({ id: guests.id, name: guests.name, phone: guests.phone })
      .from(guests)
      .where(eq(guests.restaurantId, restaurantId))
      .orderBy(desc(guests.lastVisitAt))
      .limit(100),
    hasFeature(restaurantId, 'vouchers'),
  ])

  const now = new Date()
  const activeCount = voucherRows.filter(
    (row) =>
      row.voucher.status === 'active' && (!row.voucher.expiresAt || row.voucher.expiresAt > now),
  ).length
  const redeemedCount = voucherRows.filter((row) => row.voucher.status === 'redeemed').length

  return (
    <div className="grid gap-6">
      <PageHeader
        eyebrow="Vouchers"
        title="Bring them back with a code, not a discount war"
        description="Issue single-use DG-492K style codes for weekday desserts, welcome-back drinks or birthday perks. The host desk verifies and redeems each code in one tap — no POS work."
        actions={
          <div className="flex gap-2">
            <span className="dg-chip border-green-line bg-green">{activeCount} active</span>
            <span className="dg-chip border-blue bg-blue">{redeemedCount} redeemed</span>
          </div>
        }
      />

      {!vouchersEnabled ? (
        <p className="rounded-2xl border border-peach-line bg-peach px-4 py-3 text-[13px]">
          Vouchers are part of the Growth partnership plan. You can still redeem any existing codes —
          upgrade in Billing to issue new ones.
        </p>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-2">
        <VoucherDesk canManage={can(context.role, 'vouchers:write')} />
        {canManage ? (
          <VoucherCreator
            guestOptions={guestRows.map((guest) => ({
              value: guest.id,
              label: `${guest.name || 'Unnamed guest'} · ${guest.phone.slice(-4)}`,
            }))}
          />
        ) : (
          <section className="dg-card p-5 sm:p-6">
            <p className="eyebrow mb-3">Managers only</p>
            <h2 className="text-[24px] leading-tight">Issuing vouchers</h2>
            <p className="mt-2 text-[14px] leading-relaxed text-muted">
              Hosts can verify and redeem codes at the door. Owners and managers issue and void them
              from here.
            </p>
          </section>
        )}
      </div>

      <section className="dg-card overflow-hidden">
        <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
          <h2 className="text-[19px]">All vouchers</h2>
          <span className="text-[12px] text-muted">{voucherRows.length} total</span>
        </div>
        {voucherRows.length === 0 ? (
          <p className="px-5 py-6 text-[13px] text-muted">
            No vouchers yet. Create one above for a regular who had a long wait, or a guest whose birthday
            is this week.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="dg-table">
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Offer</th>
                  <th>Guest</th>
                  <th>Status</th>
                  <th>Expires</th>
                  <th>Redeemed</th>
                  <th>
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {voucherRows.map(({ voucher, guestName, guestPhone }) => {
                  const expired = voucher.status === 'active' && voucher.expiresAt && voucher.expiresAt < now
                  const state = expired ? 'expired' : voucher.status
                  return (
                    <tr key={voucher.id}>
                      <td className="whitespace-nowrap font-mono text-[13px] font-bold">{voucher.code}</td>
                      <td>
                        <span className="block font-semibold">{voucher.title}</span>
                        {voucher.description ? (
                          <span className="block text-[12px] text-muted">{voucher.description}</span>
                        ) : null}
                      </td>
                      <td>
                        {guestName || guestPhone ? (
                          <>
                            <span className="block text-[13px] font-semibold">{guestName || 'Guest'}</span>
                            {guestPhone ? (
                              <span className="block text-[12px] text-muted">{formatPhoneDisplay(guestPhone)}</span>
                            ) : null}
                          </>
                        ) : (
                          <span className="text-[13px] text-muted">Any guest</span>
                        )}
                      </td>
                      <td>
                        <span className={`dg-chip ${STATUS_STYLE[state] ?? ''}`}>
                          {VOUCHER_STATE_LABEL[state as keyof typeof VOUCHER_STATE_LABEL] ?? state}
                        </span>
                      </td>
                      <td className="whitespace-nowrap text-[13px] text-muted">
                        {voucher.expiresAt ? formatDateLabel(voucher.expiresAt.toISOString().slice(0, 10), { year: true }) : 'No expiry'}
                      </td>
                      <td className="whitespace-nowrap text-[13px] text-muted">
                        {voucher.redeemedAt ? formatDateTimeIST(voucher.redeemedAt) : '—'}
                      </td>
                      <td>
                        {canManage && voucher.status === 'active' ? (
                          <ActionButton
                            action={voidVoucher.bind(null, voucher.id)}
                            label="Void"
                            pendingLabel="…"
                            confirmText={`Void ${voucher.code}? The guest will no longer be able to redeem it.`}
                            className="rounded-full border border-line px-3 py-1.5 text-[12px] font-semibold text-muted hover:border-red hover:text-red"
                          />
                        ) : null}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
