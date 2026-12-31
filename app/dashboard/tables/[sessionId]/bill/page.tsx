import Link from 'next/link'
import { notFound } from 'next/navigation'
import { TableBillActions } from '@/components/dashboard/table-bill-actions'
import { requireContext } from '@/lib/auth/context'
import { can } from '@/lib/permissions'
import { getTableSessionBill } from '@/lib/services/orders'
import { readPaymentConfig } from '@/lib/upi'
import { formatDateTimeIST, formatInr } from '@/lib/format'

export const metadata = { title: 'Table Bill' }
export const dynamic = 'force-dynamic'

export default async function TableBillPage({
  params,
}: {
  params: Promise<{ sessionId: string }>
}) {
  const { sessionId } = await params
  const context = await requireContext()
  if (!can(context.role, 'orders:read') && !can(context.role, 'bookings:read')) {
    notFound()
  }

  const bill = await getTableSessionBill(context.restaurant.id, sessionId)
  if (!bill) notFound()

  return (
    <div className="mx-auto max-w-[340px] py-4 print:max-w-[80mm] print:py-0">
      <div className="mb-4 print:hidden">
        <Link href="/dashboard/waiter" className="text-[12.5px] font-semibold text-red underline underline-offset-4">
          ← Back to portal
        </Link>
      </div>

      <div
        className="dg-keep-light dg-thermal-receipt rounded-xl border border-neutral-300 bg-white p-5 font-mono text-[11.5px] leading-snug text-black shadow-sm print:rounded-none print:border-none print:p-0 print:shadow-none"
        style={{ backgroundColor: '#ffffff', color: '#000000' }}
      >
        <div className="border-b border-dashed border-black pb-3 text-center">
          {context.restaurant.logoUrl ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={context.restaurant.logoUrl}
              alt={context.restaurant.name}
              className="mx-auto mb-2 size-12 rounded-lg object-cover"
            />
          ) : null}
          <p className="text-[16px] font-bold uppercase">{context.restaurant.name}</p>
          <p className="text-[11px]">{[context.restaurant.locality, context.restaurant.city].filter(Boolean).join(', ')}</p>
          {context.restaurant.phone ? <p className="text-[10.5px]">Ph: {context.restaurant.phone}</p> : null}
          {context.restaurant.gstin ? <p className="text-[10px]">GSTIN: {context.restaurant.gstin}</p> : null}
        </div>

        <div className="border-b border-dashed border-black py-2.5 text-[11px] grid gap-1">
          <div className="flex justify-between">
            <span>Table:</span>
            <strong className="text-[13px]">{bill.session.tableLabel}</strong>
          </div>
          {bill.session.guestName ? (
            <div className="flex justify-between">
              <span>Guest:</span>
              <strong>{bill.session.guestName}</strong>
            </div>
          ) : null}
          {bill.session.guestPhone ? (
            <div className="flex justify-between">
              <span>Phone:</span>
              <span>{bill.session.guestPhone}</span>
            </div>
          ) : null}
          <div className="flex justify-between">
            <span>Opened:</span>
            <span>{formatDateTimeIST(bill.session.openedAt)}</span>
          </div>
          <div className="flex justify-between">
            <span>Status:</span>
            <strong className="uppercase">{bill.session.status.replace('_', ' ')}</strong>
          </div>
          <div className="flex justify-between">
            <span>Orders:</span>
            <span>{bill.orders.map((o) => o.orderNumber).join(', ') || '—'}</span>
          </div>
        </div>

        <table className="my-3 w-full text-[11px]">
          <thead>
            <tr className="border-b border-dashed border-black text-left">
              <th className="py-1">Item</th>
              <th className="py-1 text-center">Qty</th>
              <th className="py-1 text-right">Amt</th>
            </tr>
          </thead>
          <tbody>
            {bill.items.map((item) => (
              <tr key={item.id}>
                <td className="py-1 pr-1">
                  {item.nameSnapshot}
                  {item.isJain ? ' (Jain)' : ''}
                  {item.selectedModifiers?.length ? (
                    <span className="block text-[9.5px] text-neutral-600">
                      {item.selectedModifiers.map((m) => m.option).join(', ')}
                    </span>
                  ) : null}
                </td>
                <td className="py-1 text-center">{item.quantity}</td>
                <td className="py-1 text-right">{formatInr(item.priceInrSnapshot * item.quantity)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="border-t border-dashed border-black pt-2 text-[11.5px] grid gap-1">
          <div className="flex justify-between">
            <span>Subtotal</span>
            <span>{formatInr(bill.subtotalInr)}</span>
          </div>
          {bill.serviceChargeInr > 0 ? (
            <div className="flex justify-between">
              <span>Service charge</span>
              <span>{formatInr(bill.serviceChargeInr)}</span>
            </div>
          ) : null}
          {bill.taxInr > 0 ? (
            <div className="flex justify-between">
              <span>GST</span>
              <span>{formatInr(bill.taxInr)}</span>
            </div>
          ) : null}
          {bill.discountInr > 0 ? (
            <div className="flex justify-between text-[#1f6a32]">
              <span>Discount{bill.discountLabel ? ` (${bill.discountLabel})` : ''}</span>
              <span>−{formatInr(bill.discountInr)}</span>
            </div>
          ) : null}
          {bill.tipInr > 0 ? (
            <div className="flex justify-between">
              <span>Tip / Gratuity</span>
              <span>+{formatInr(bill.tipInr)}</span>
            </div>
          ) : null}
          <div className="mt-1.5 flex justify-between border-t border-dashed border-black pt-2 text-[15px] font-bold">
            <span>TOTAL PAYABLE</span>
            <span>{formatInr(bill.totalInr)}</span>
          </div>
          {bill.splitCount > 1 ? (
            <div className="flex justify-between text-[11px] font-semibold">
              <span>Split ({bill.splitCount} guests)</span>
              <span>{formatInr(bill.perPersonInr)} / each</span>
            </div>
          ) : null}
        </div>

        <p className="mt-4 text-center text-[10.5px]">Thank you for dining with us!</p>

        <TableBillActions
          sessionId={bill.session.id}
          tableLabel={bill.session.tableLabel}
          alreadyClosed={bill.session.status === 'closed'}
          canMarkPaid={bill.canMarkPaid}
          incompleteCount={bill.incompleteCount}
          rawTotalInr={bill.rawTotalInr}
          initialDiscountInr={bill.discountInr}
          initialDiscountLabel={bill.discountLabel ?? ''}
          initialTipInr={bill.tipInr}
          initialSplitCount={bill.splitCount}
          paymentEnabled={readPaymentConfig(context.restaurant.branding).enabled}
        />
      </div>
    </div>
  )
}
