import { asc, desc, eq } from 'drizzle-orm'
import { PageHeader } from '@/components/ui/brand'
import { RulesManager } from '@/components/dashboard/rules-manager'
import { db } from '@/lib/db'
import { messageLogs, whatsappRules } from '@/lib/db/schema'
import { requireContext } from '@/lib/auth/context'
import { can } from '@/lib/permissions'
import { hasFeature } from '@/lib/plan-features'
import { brevoConfigured } from '@/lib/email/config'
import { formatDateTimeIST } from '@/lib/format'

export const metadata = { title: 'Automations' }
export const dynamic = 'force-dynamic'

const KIND_LABEL: Record<string, string> = {
  booking_confirmation: 'Booking confirmation',
  booking_notification: 'New booking alert',
  booking_reminder: 'T-2h reminder',
  review_checkin: 'T+2h check-in',
  faq_auto_reply: 'FAQ auto-reply',
  feedback_alert: 'Low-rating alert',
  enquiry_notification: 'Enquiry alert',
  weekly_digest: 'Monday digest',
  test_message: 'Test message',
  team_invite: 'Team invite',
  otp: 'Sign-in code',
}

const STATUS_STYLE: Record<string, string> = {
  sent: 'border-green-line bg-green text-ink',
  dry_run: 'border-peach-line bg-peach text-ink',
  failed: 'border-pink-line bg-pink text-ink',
}

const STATUS_LABEL: Record<string, string> = {
  sent: 'Sent',
  dry_run: 'Queued',
  failed: 'Failed',
}

export default async function AutomationPage() {
  const context = await requireContext('automation:read')
  const { restaurant, role } = context
  const restaurantId = restaurant.id

  const [rules, logs, automationEnabled] = await Promise.all([
    db
      .select()
      .from(whatsappRules)
      .where(eq(whatsappRules.restaurantId, restaurantId))
      .orderBy(asc(whatsappRules.sortOrder)),
    db
      .select()
      .from(messageLogs)
      .where(eq(messageLogs.restaurantId, restaurantId))
      .orderBy(desc(messageLogs.createdAt))
      .limit(40),
    hasFeature(restaurantId, 'automation'),
  ])

  const cronReady = Boolean(process.env.CRON_SECRET)

  const rails = [
    {
      label: 'WhatsApp updates',
      badge: 'Coming soon',
      tone: 'soon' as const,
      detail: 'Automated WhatsApp confirmations & reminders are coming soon. Direct WhatsApp buttons work today.',
    },
    {
      label: 'WhatsApp auto-replies',
      badge: 'Coming soon',
      tone: 'soon' as const,
      detail: 'Keyword-based automated replies will switch on with the WhatsApp launch.',
    },
    {
      label: 'Email alerts',
      badge: brevoConfigured() ? 'Active' : 'Setup pending',
      tone: brevoConfigured() ? ('ok' as const) : ('warn' as const),
      detail: brevoConfigured()
        ? 'Booking confirmations, sign-in codes, alerts, and weekly summaries are active.'
        : 'Email delivery is being set up for your outlet. Contact DineGrowth support if needed.',
    },
    {
      label: 'Automatic reminders',
      badge: cronReady ? 'Active' : 'Setup pending',
      tone: cronReady ? ('ok' as const) : ('warn' as const),
      detail: cronReady
        ? 'Booking reminders and the weekly summary email run automatically on schedule.'
        : 'Scheduled reminders are paused — contact DineGrowth support to enable them.',
    },
  ]

  return (
    <div className="grid gap-4">
      <PageHeader
        eyebrow="Automations"
        title="Follow-ups that run for you"
        description="Booking emails and weekly summaries run automatically. WhatsApp automation is coming soon."
      />

      <p className="rounded-2xl border border-line bg-white px-4 py-3 text-[13px] text-ink">
        <span className="mr-2 rounded-full bg-stone px-2 py-0.5 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-muted">
          Coming soon
        </span>
        Automated WhatsApp reminders &amp; FAQ replies are coming soon. You can still save your FAQ
        drafts below, and direct <strong>WhatsApp</strong> chat buttons on your menu and host
        stand already work today.
      </p>

      <section className="dg-card p-5 sm:p-6">
        <h2 className="text-[22px] leading-tight">Messaging rails</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {rails.map((rail) => (
            <div key={rail.label} className="flex items-start justify-between gap-3 rounded-2xl border border-line bg-paper p-3.5">
              <div>
                <p className="text-[14px] font-semibold">{rail.label}</p>
                <p className="mt-0.5 text-[12px] leading-relaxed text-muted">{rail.detail}</p>
              </div>
              <span
                className={
                  rail.tone === 'ok'
                    ? 'dg-chip shrink-0 border-green-line bg-green'
                    : rail.tone === 'soon'
                      ? 'dg-chip shrink-0 border-line bg-stone text-muted'
                      : 'dg-chip shrink-0 border-peach-line bg-peach'
                }
              >
                {rail.badge}
              </span>
            </div>
          ))}
        </div>
      </section>

      <section className="dg-card p-5 sm:p-6">
        <RulesManager
          rules={rules.map((rule) => ({
            id: rule.id,
            keyword: rule.keyword,
            response: rule.response,
            isActive: rule.isActive,
            hitCount: rule.hitCount,
          }))}
          canWrite={can(role, 'automation:write') && automationEnabled}
        />
      </section>

      <section className="dg-card overflow-hidden">
        <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
          <div>
            <h2 className="text-[22px] leading-tight">Message log</h2>
            <p className="mt-0.5 text-[13px] text-muted">Every confirmation, reminder, reply and alert — with delivery status.</p>
          </div>
          <span className="text-[12px] text-muted">{logs.length} recent</span>
        </div>
        {logs.length === 0 ? (
          <p className="px-5 py-6 text-[13px] text-muted">Nothing sent yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="dg-table">
              <thead>
                <tr>
                  <th>When</th>
                  <th>Channel</th>
                  <th>What</th>
                  <th>To</th>
                  <th>Status</th>
                  <th>Preview</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((log) => (
                  <tr key={log.id}>
                    <td className="whitespace-nowrap text-[13px] text-muted">{formatDateTimeIST(log.createdAt)}</td>
                    <td>
                      <span className="dg-chip border-line bg-paper uppercase">{log.channel}</span>
                    </td>
                    <td className="whitespace-nowrap font-semibold">{KIND_LABEL[log.kind] ?? log.kind.replace(/_/g, ' ')}</td>
                    <td className="whitespace-nowrap text-[13px]">{log.toAddress}</td>
                    <td>
                      <span className={`dg-chip ${STATUS_STYLE[log.status] ?? ''}`}>
                        {STATUS_LABEL[log.status] ?? log.status}
                      </span>
                    </td>
                    <td className="max-w-[300px] truncate text-[13px] text-muted" title={log.error ?? log.bodyPreview ?? ''}>
                      {log.error ?? log.subject ?? log.bodyPreview ?? '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
