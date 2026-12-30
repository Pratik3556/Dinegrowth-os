import { and, eq } from 'drizzle-orm'
import { notFound } from 'next/navigation'
import { db } from '@/lib/db'
import { orderItems, orders } from '@/lib/db/schema'
import { requireContext } from '@/lib/auth/context'
import { formatDateTimeIST, formatInr } from '@/lib/format'

export const dynamic = 'force-dynamic'

export default async function OrderPrintPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const context = await requireContext('orders:read')

  const [order] = await db
    .select()
    .from(orders)
    .where(and(eq(orders.id, id), eq(orders.restaurantId, context.restaurant.id)))
    .limit(1)
  if (!order) notFound()

  const items = await db.select().from(orderItems).where(eq(orderItems.orderId, order.id))

  return (
    <div
      className="dg-keep-light dg-thermal-receipt mx-auto max-w-[320px] rounded-xl border border-neutral-300 bg-white p-5 font-mono text-[11.5px] leading-snug text-black shadow-sm print:max-w-[80mm] print:rounded-none print:border-none print:p-0 print:shadow-none"
      style={{ backgroundColor: '#ffffff', color: '#000000' }}
    >
      <div className="border-b border-dashed border-black pb-3 text-center">
        <p className="text-[15px] font-bold uppercase">{context.restaurant.name}</p>
        <p className="text-[11px]">{[context.restaurant.locality, context.restaurant.city].filter(Boolean).join(', ')}</p>
        {context.restaurant.gstin ? <p className="text-[10px]">GSTIN: {context.restaurant.gstin}</p> : null}
      </div>

      <div className="border-b border-dashed border-black py-2.5 text-[11px]">
        <div className="flex justify-between">
          <span>Order:</span>
          <strong>{order.orderNumber}</strong>
        </div>
        <div className="flex justify-between">
          <span>Table:</span>
          <strong>{order.tableLabel}</strong>
        </div>
        <div className="flex justify-between">
          <span>Time:</span>
          <span>{formatDateTimeIST(order.createdAt)}</span>
        </div>
        {order.guestName ? (
          <div className="flex justify-between">
            <span>Guest:</span>
            <span>{order.guestName}</span>
          </div>
        ) : null}
      </div>

      <table className="my-2.5 w-full text-[11px]">
        <thead>
          <tr className="border-b border-dashed border-black text-left">
            <th className="py-1">Item</th>
            <th className="py-1 text-center">Qty</th>
            <th className="py-1 text-right">Amt</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr key={item.id}>
              <td className="py-1 pr-1">
                {item.nameSnapshot}
                {item.isJain ? ' (Jain)' : ''}
                {item.selectedModifiers?.length ? (
                  <div className="text-[9.5px] text-neutral-600">
                    + {item.selectedModifiers.map((m) => m.option).join(', ')}
                  </div>
                ) : null}
                {item.notes ? <div className="text-[10px]">* {item.notes}</div> : null}
              </td>
              <td className="py-1 text-center">{item.quantity}</td>
              <td className="py-1 text-right">{formatInr(item.priceInrSnapshot * item.quantity)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="border-t border-dashed border-black pt-2 text-[11px]">
        <div className="flex justify-between">
          <span>Subtotal</span>
          <span>{formatInr(order.subtotalInr)}</span>
        </div>
        {order.serviceChargeInr > 0 ? (
          <div className="flex justify-between">
            <span>Service charge</span>
            <span>{formatInr(order.serviceChargeInr)}</span>
          </div>
        ) : null}
        {order.taxInr > 0 ? (
          <div className="flex justify-between">
            <span>GST</span>
            <span>{formatInr(order.taxInr)}</span>
          </div>
        ) : null}
        <div className="mt-1.5 flex justify-between border-t border-dashed border-black pt-1.5 text-[14px] font-bold">
          <span>TOTAL</span>
          <span>{formatInr(order.totalInr)}</span>
        </div>
      </div>

      <p className="mt-4 text-center text-[10px]">Thank you for dining with us!</p>

      <div className="mt-5 text-center print:hidden">
        <button
          type="button"
          onClick={() => window.print()}
          className="rounded-full bg-black px-5 py-2 text-[12px] font-bold text-white"
        >
          Print 80mm KOT / Bill
        </button>
      </div>
    </div>
  )
}
