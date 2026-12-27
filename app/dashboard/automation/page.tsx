import { headers } from 'next/headers'
import { asc, desc, eq } from 'drizzle-orm'
import { PageHeader } from '@/components/ui/brand'
import { CopyButton } from '@/components/dashboard/copy-button'
import { RulesManager } from '@/components/dashboard/rules-manager'
import { db } from '@/lib/db'
import { messageLogs, whatsappRules } from '@/lib/db/schema'
import { requireContext } from '@/lib/auth/context'
import { can } from '@/lib/permissions'
import { hasFeature } from '@/lib/plan-features'
import { brevoConfigured } from '@/lib/email/config'
import { getZacxWabaDisplay, getZacxWalletBalance, zacxIsConfigured } from '@/lib/whatsapp'
import { formatDateTimeIST, formatInr } from '@/lib/format'
import { resolveAppUrl } from '@/lib/urls'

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
  const appUrl = resolveAppUrl(await headers())
  const zacxWebhookUrl = `${appUrl}/api/webhooks/zacx?slug=${restaurant.slug}`

  const [rules, logs, automationEnabled, wallet] = await Promise.all([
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
    getZacxWalletBalance(),
  ])

  const zacxReady = zacxIsConfigured()
  const wabaDisplay = getZacxWabaDisplay()
  const cronReady = Boolean(process.env.CRON_SECRET)

  const rails = [
    {
      label: 'Zacx WhatsApp API',
      badge: zacxReady ? 'Live' : 'Setup pending',
      tone: zacxReady ? ('ok' as const) : ('warn' as const),
      detail: zacxReady
        ? `Connected via central number ${wabaDisplay ?? ''}. Free-form text works inside active 24h chat windows.`
        : 'Add ZACX_API_KEY and ZACX_WABA_NUMBER in Cloudflare Workers environment variables to send live messages.',
    },
    {
      label: 'Zacx wallet credits',
      badge: wallet ? formatInr(Math.round(wallet.balance)) : zacxReady ? 'Unavailable' : 'Not connected',
      tone: wallet ? ('ok' as const) : ('warn' as const),
      detail: wallet
        ? `Available balance: ${wallet.currency} ${wallet.balance.toFixed(2)} (from api.zacx.io/v1/workspace/wallet_balance).`
        : 'Displays your live Zacx wallet credit balance once ZACX_API_KEY is configured.',
    },
    {
      label: 'Brevo email',
      badge: brevoConfigured() ? 'Live' : 'Setup pending',
      tone: brevoConfigured() ? ('ok' as const) : ('warn' as const),
      detail: brevoConfigured()
        ? 'Transactional email live for confirmations, OTP codes, alerts, and the weekly digest.'
        : 'Add BREVO_API_KEY in environment settings to enable email delivery.',
    },
    {
      label: 'Scheduled crons',
      badge: cronReady ? 'Live' : 'Setup pending',
      tone: cronReady ? ('ok' as const) : ('warn' as const),
      detail: cronReady
        ? 'Hourly reminders and the Monday digest are armed and running on schedule.'
        : 'Set CRON_SECRET to enable scheduled reminder and digest jobs.',
    },
  ]

  return (
    <div className="grid gap-6">
      <PageHeader
        eyebrow="Automations · Zacx"
        title="WhatsApp & email follow-ups"
        description="Powered by Zacx Public API v1 (single central WhatsApp number) and Brevo email. Test free-form messages inside any active 24h window right below."
      />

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
                    : 'dg-chip shrink-0 border-peach-line bg-peach'
                }
              >
                {rail.badge}
              </span>
            </div>
          ))}
        </div>

        <div className="mt-4 grid gap-3 lg:grid-cols-2">
          <div className="rounded-2xl border border-line bg-paper p-4">
            <p className="text-[13px] font-semibold">Connect Zacx Chatbot → DineGrowth FAQ rules</p>
            <p className="mt-1 text-[12px] text-muted">
              In Zacx → <strong>Automations</strong> → Trigger: <em>Message received</em> → Action: <strong>HTTP Request (POST)</strong> to this URL with header <code>Authorization: Bearer $ZACX_WEBHOOK_SECRET</code> (or <code>$CRON_SECRET</code>) and JSON body <code>{`{"from":"{{contact.phone}}","message":"{{message.text}}"}`}</code>.
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <code className="min-w-0 break-all rounded-lg bg-white px-2 py-1 text-[11.5px]">{zacxWebhookUrl}</code>
              <CopyButton value={zacxWebhookUrl} label="Copy URL" />
            </div>
          </div>
          <div className="rounded-2xl border border-line bg-paper p-4">
            <p className="text-[13px] font-semibold">Scheduled jobs</p>
            <ul className="mt-1.5 grid gap-1.5 text-[12px] text-muted">
              <li>
                <code className="rounded bg-white px-1">/api/cron/reminders</code> hourly — T-2h reminders &amp; T+2h review check-ins.
              </li>
              <li>
                <code className="rounded bg-white px-1">/api/cron/digest</code> Monday 9:00 AM IST — owner digest email (live via Brevo).
              </li>
              <li>Both require <code className="rounded bg-white px-1">Authorization: Bearer $CRON_SECRET</code>.</li>
            </ul>
          </div>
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
          canTest={can(role, 'automation:write')}
          defaultTestPhone={restaurant.whatsappNumber}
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
          <p className="px-5 py-6 text-[13px] text-muted">
            Nothing sent yet. Confirm a booking on your public page or send a test message above.
          </p>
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
