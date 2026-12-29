import { headers } from 'next/headers'
import Link from 'next/link'
import { eq } from 'drizzle-orm'
import { PageHeader } from '@/components/ui/brand'
import { CopyButton } from '@/components/dashboard/copy-button'
import { PlanSelector } from '@/components/dashboard/plan-selector'
import { BillingDetailsForm } from '@/components/dashboard/billing-details-form'
import { db } from '@/lib/db'
import { subscriptions } from '@/lib/db/schema'
import { requireContext } from '@/lib/auth/context'
import { PLANS, getPlan, razorpayConfigured } from '@/lib/billing'
import { formatDateLabel, formatInr } from '@/lib/format'
import { resolveAppUrl } from '@/lib/urls'

export const metadata = { title: 'Billing' }
export const dynamic = 'force-dynamic'

const STATUS_LABEL: Record<string, string> = {
  trialing: 'Trial',
  active: 'Active',
  past_due: 'Past due',
  cancelled: 'Cancelled',
}

export default async function BillingPage({
  searchParams,
}: {
  searchParams: Promise<{ checkout?: string }>
}) {
  const [params, context] = await Promise.all([
    searchParams,
    requireContext('billing:manage'),
  ])
  const { restaurant } = context
  const appUrl = resolveAppUrl(await headers())

  const [subscription] = await db
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.restaurantId, restaurant.id))
    .limit(1)

  const plan = getPlan(subscription?.plan ?? 'digital_setup')
  const status = subscription?.status ?? 'trialing'
  const razorpayLive = razorpayConfigured()
  const webhookUrl = `${appUrl}/api/webhooks/razorpay`
  const webhookReady = Boolean(process.env.RAZORPAY_WEBHOOK_SECRET)

  const trialDaysLeft =
    status === 'trialing' && subscription?.currentPeriodEnd
      ? Math.max(0, Math.ceil((subscription.currentPeriodEnd.getTime() - Date.now()) / 86_400_000))
      : null

  return (
    <div className="grid gap-4">
      <PageHeader
        eyebrow="Billing · INR"
        title="Plans, GST invoices & payments"
        description="DineGrowth bills in rupees through Razorpay. Plan features switch on the moment a payment is verified by webhook — never from a browser redirect."
      />

      {params.checkout === 'done' ? (
        <p role="status" className="rounded-2xl border border-green-line bg-green px-4 py-3 text-[13px] font-semibold">
          Thanks — if Razorpay has confirmed your payment, your plan updates here within seconds. Refresh
          this page if it still shows the old plan.
        </p>
      ) : null}

      <section className="relative overflow-hidden rounded-[19px] bg-ink p-6 text-paper sm:p-8">
        <div className="relative z-10 grid gap-6 lg:grid-cols-[1.4fr_1fr] lg:items-end">
          <div>
            <p className="inline-flex items-center gap-2 text-[12px] font-bold uppercase tracking-[0.055em] text-soft">
              <span aria-hidden="true" className="size-2 rounded-full bg-soft" />
              Current plan
            </p>
            <h2 className="mt-3 text-balance text-[36px] leading-[1.02] tracking-[-0.05em] text-white sm:text-[44px]">
              {plan.name}
            </h2>
            <p className="mt-2 max-w-lg text-[14px] text-white/75">{plan.tagline}</p>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-white/15 px-3 py-1 text-[12px] font-bold text-white">
                {STATUS_LABEL[status] ?? status}
              </span>
              {trialDaysLeft !== null ? (
                <span className="rounded-full bg-peach px-3 py-1 text-[12px] font-bold text-ink">
                  {trialDaysLeft === 0 ? 'Trial ends today' : `${trialDaysLeft} trial days left`}
                </span>
              ) : null}
              {subscription?.currentPeriodEnd ? (
                <span className="text-[12px] text-white/60">
                  {status === 'active' ? 'Renews' : 'Trial ends'} {formatDateLabel(subscription.currentPeriodEnd.toISOString().slice(0, 10), { year: true })}
                </span>
              ) : null}
            </div>
          </div>
          <dl className="grid grid-cols-2 gap-3">
            <div className="rounded-2xl border border-white/15 bg-white/10 p-4">
              <dt className="text-[11px] font-bold uppercase tracking-[0.055em] text-soft">Monthly</dt>
              <dd className="mt-1 text-[26px] font-bold leading-none tracking-[-0.04em] text-white">
                {formatInr(plan.priceInr)}
              </dd>
              <dd className="mt-1 text-[12px] text-white/60">+ 18% GST</dd>
            </div>
            <div className="rounded-2xl border border-white/15 bg-white/10 p-4">
              <dt className="text-[11px] font-bold uppercase tracking-[0.055em] text-soft">GSTIN on file</dt>
              <dd className="mt-2 text-[15px] font-bold tracking-[0.04em] text-white">
                {subscription?.gstin || restaurant.gstin || 'Not added'}
              </dd>
              <dd className="mt-1 text-[12px] text-white/60">Printed on invoices</dd>
            </div>
          </dl>
        </div>
        <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-24 size-72 rounded-full border border-white/10" />
      </section>

      <section className="grid gap-4">
        <div>
          <h2 className="text-[24px]">Choose your tier</h2>
          <p className="mt-1 text-[14px] text-muted">
            Trialing outlets unlock every Growth feature for 14 days. Prices exclude 18% GST; cancel anytime
            and export your guest book as CSV.
          </p>
        </div>
        <PlanSelector
          plans={PLANS.map(({ key, name, priceInr, cadence, tagline, features, recommended }) => ({
            key,
            name,
            priceInr,
            cadence,
            tagline,
            features,
            recommended,
          }))}
          currentPlan={plan.key}
          status={status}
          razorpayLive={razorpayLive}
        />
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="dg-card p-5 sm:p-6">
          <h2 className="text-[22px] leading-tight">Invoice details</h2>
          <p className="mt-1 mb-4 text-[13px] text-muted">
            Used on every Razorpay receipt and GST invoice for this outlet.
          </p>
          <BillingDetailsForm
            initial={{
              billingName: subscription?.billingName ?? restaurant.name,
              billingEmail: subscription?.billingEmail ?? restaurant.notificationEmail,
              gstin: subscription?.gstin ?? restaurant.gstin ?? '',
            }}
          />
        </section>

        <section className="dg-card p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-[22px] leading-tight">Razorpay payments</h2>
              <p className="mt-1 text-[13px] text-muted">
                Cards, UPI, netbanking and wallets in INR. Webhook verification keeps plan activation
                server-side.
              </p>
            </div>
            <span
              className={
                razorpayLive && webhookReady
                  ? 'dg-chip shrink-0 border-green-line bg-green'
                  : 'dg-chip shrink-0 border-peach-line bg-peach'
              }
            >
              {razorpayLive && webhookReady ? 'Live' : 'Setup pending'}
            </span>
          </div>

          <ul className="mt-4 grid gap-2 text-[13px]">
            <li className="flex items-center justify-between gap-3 rounded-xl border border-line bg-paper px-3 py-2.5">
              <span className="font-semibold">Razorpay keys</span>
              <span className="text-muted">
                {razorpayLive ? 'RAZORPAY_KEY_ID & secret set' : 'Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET'}
              </span>
            </li>
            <li className="flex items-center justify-between gap-3 rounded-xl border border-line bg-paper px-3 py-2.5">
              <span className="font-semibold">Webhook secret</span>
              <span className="text-muted">
                {webhookReady ? 'RAZORPAY_WEBHOOK_SECRET set' : 'Add RAZORPAY_WEBHOOK_SECRET'}
              </span>
            </li>
          </ul>

          <div className="mt-3 rounded-2xl border border-line bg-paper p-4">
            <p className="text-[13px] font-semibold">Webhook URL</p>
            <p className="mt-1 text-[12px] text-muted">
              In Razorpay → Settings → Webhooks, add this URL and subscribe to <code>payment_link.paid</code>.
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <code className="min-w-0 break-all rounded-lg bg-white px-2 py-1 text-[12px]">{webhookUrl}</code>
              <CopyButton value={webhookUrl} label="Copy URL" />
            </div>
          </div>

          <p className="mt-3 text-[12px] leading-relaxed text-muted">
            Until Razorpay keys are added, choosing a plan saves it as your preferred tier without collecting
            payment — the DineGrowth team raises the invoice manually.{' '}
            <Link href="/dashboard/settings" className="font-semibold text-red underline underline-offset-4">
              Update GSTIN in Settings
            </Link>{' '}
            if you have not already.
          </p>
        </section>
      </div>
    </div>
  )
}
