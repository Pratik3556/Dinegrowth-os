import { getAgencySettings } from '@/lib/agency/auth'
import { sendEmailWithAttachment } from '@/lib/email/brevo'
import { formatDateTimeIST, istDateString } from '@/lib/format'
import { collectInfrastructureSnapshot } from './collector'
import { buildInfrastructureReportPdf, uint8ToBase64 } from './pdf-report'
import { readDailyRollups, readInfraAlerts, readInfraConfig, readJobRuns } from './store'

/**
 * Fetches the LATEST live infrastructure metrics, builds a crisp executive PDF in memory,
 * sends it via Brevo to Alert Email Recipients, and discards the PDF immediately.
 *
 * ZERO PDF bytes or PDF metadata are stored in PostgreSQL or Cloudflare R2.
 */
export async function generateAndSendDailyInfraReport(options: {
  syncSource: 'manual' | 'cron_piggyback'
  overrideRecipients?: string[]
}): Promise<
  | { ok: true; recipients: string[]; fileName: string; sizeBytes: number; messageId?: string }
  | { ok: false; error: string }
> {
  const [config, settings] = await Promise.all([
    readInfraConfig(),
    getAgencySettings().catch(() => null),
  ])

  const recipients = (
    options.overrideRecipients && options.overrideRecipients.length > 0
      ? options.overrideRecipients
      : config.alertRecipients.length > 0
        ? config.alertRecipients
        : settings?.supportEmail
          ? [settings.supportEmail]
          : []
  )
    .map((e) => e.trim())
    .filter((e) => e.includes('@'))

  if (recipients.length === 0) {
    return { ok: false, error: 'No Alert Email Recipients configured. Add one in Plans & Thresholds.' }
  }

  // Always fetch fresh live metrics immediately before generating the PDF.
  // Use `cron_piggyback` semantics internally when generating an explicit report so cooldown won't block it.
  const collected = await collectInfrastructureSnapshot({
    syncSource: options.syncSource === 'manual' ? 'cron_piggyback' : 'cron_piggyback',
    includeDbQuery: true,
    sendAlertEmails: false, // PDF report itself summarizes all active alerts cleanly
    forceFxRefresh: true,
  })
  if (!collected.ok) {
    return { ok: false, error: collected.error }
  }

  const [alerts, jobRuns, rollups] = await Promise.all([
    readInfraAlerts(),
    readJobRuns(),
    readDailyRollups(),
  ])

  const now = new Date()
  const dayKey = istDateString(now)
  const pdfBytes = buildInfrastructureReportPdf({
    agencyName: settings?.agencyName ?? 'DineGrowth OS',
    agencyDomain: settings?.agencyDomain ?? 'agency.dinegrowth.in',
    config,
    snapshot: collected.snapshot,
    alerts,
    jobRuns,
    rollups,
    generatedAt: now,
  })

  const fileName = `DineGrowth-Infrastructure-Report-${dayKey}.pdf`
  const activeAlertCount = alerts.filter((a) => a.status !== 'resolved').length
  const statusWord = collected.snapshot.overallStatus.toUpperCase()
  const totalInr =
    collected.snapshot.cost.totalMonthlyInr !== null
      ? `INR ${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(collected.snapshot.cost.totalMonthlyInr)}`
      : 'Unavailable'
  const totalUsd =
    collected.snapshot.cost.totalMonthlyUsd !== null
      ? `USD ${collected.snapshot.cost.totalMonthlyUsd.toFixed(2)}`
      : 'Unavailable'

  // Plain, crisp operational email body (no emojis, no fluff)
  const html = `<!doctype html>
<html lang="en-IN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f8f6f2;font-family:Arial,Helvetica,sans-serif;color:#241514;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f8f6f2;padding:24px 14px;">
<tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border:1px solid #e5ddd5;border-radius:12px;overflow:hidden;">
<tr><td style="padding:20px 24px;border-bottom:2px solid #800e16;">
  <table role="presentation" cellpadding="0" cellspacing="0"><tr>
    <td style="padding-right:10px;vertical-align:middle;"><img src="https://dinegrowth.in/logo.webp" alt="DineGrowth" width="28" height="28" style="display:block;border-radius:4px;" /></td>
    <td style="vertical-align:middle;">
      <div style="font-size:15px;font-weight:700;color:#241514;">DineGrowth OS</div>
      <div style="font-size:11px;color:#6b5e59;">Daily Infrastructure Health Report | ${dayKey}</div>
    </td>
  </tr></table>
</td></tr>
<tr><td style="padding:22px 24px;">
  <p style="margin:0 0 14px;font-size:13.5px;line-height:1.55;color:#241514;">
    Attached is the detailed PDF infrastructure report generated at <strong>${formatDateTimeIST(now)} IST</strong> from live provider and platform checks.
  </p>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e5ddd5;border-radius:8px;overflow:hidden;margin:0 0 16px;font-size:12.5px;">
    <tr style="background:#f8f6f2;">
      <td style="padding:9px 12px;color:#6b5e59;width:45%;">Overall Status</td>
      <td style="padding:9px 12px;font-weight:700;color:#241514;">${statusWord}</td>
    </tr>
    <tr>
      <td style="padding:9px 12px;border-top:1px solid #e5ddd5;color:#6b5e59;">Services (OK / Warn / Crit / Off)</td>
      <td style="padding:9px 12px;border-top:1px solid #e5ddd5;font-weight:600;color:#241514;">${collected.snapshot.summaryCounts.healthy} / ${collected.snapshot.summaryCounts.warning} / ${collected.snapshot.summaryCounts.critical} / ${collected.snapshot.summaryCounts.unconfigured}</td>
    </tr>
    <tr style="background:#f8f6f2;">
      <td style="padding:9px 12px;border-top:1px solid #e5ddd5;color:#6b5e59;">Active Alerts</td>
      <td style="padding:9px 12px;border-top:1px solid #e5ddd5;font-weight:600;color:#241514;">${activeAlertCount}</td>
    </tr>
    <tr>
      <td style="padding:9px 12px;border-top:1px solid #e5ddd5;color:#6b5e59;">Estimated Monthly Cost</td>
      <td style="padding:9px 12px;border-top:1px solid #e5ddd5;font-weight:600;color:#241514;">${totalInr} (${totalUsd})</td>
    </tr>
  </table>
  <p style="margin:0 0 16px;font-size:12px;line-height:1.5;color:#6b5e59;">
    Attachment: <strong>${fileName}</strong>. This PDF is generated in memory and is not stored in your database or R2 bucket.
  </p>
  <a href="https://${settings?.agencyDomain ?? 'agency.dinegrowth.in'}/agency/infrastructure" style="display:inline-block;padding:10px 18px;border-radius:6px;background:#800e16;color:#ffffff;font-size:12.5px;font-weight:700;text-decoration:none;">Open Infrastructure Health</a>
</td></tr>
<tr><td style="padding:12px 24px;border-top:1px solid #e5ddd5;background:#f8f6f2;font-size:11px;color:#6b5e59;">
  DineGrowth OS | Automated Daily Operations Report | Recipients configured in Agency Infrastructure Settings.
</td></tr>
</table>
</td></tr></table>
</body></html>`

  const sendResult = await sendEmailWithAttachment({
    to: recipients.slice(0, 5),
    subject: `DineGrowth Infrastructure Report - ${dayKey} [${statusWord}]`,
    html,
    attachments: [{ name: fileName, contentBase64: uint8ToBase64(pdfBytes) }],
    skipLog: true, // Do NOT store PDF or PDF email log rows in Postgres
  })

  if (sendResult.status !== 'sent') {
    return { ok: false, error: sendResult.error ?? 'Failed to deliver PDF report via Brevo.' }
  }

  return {
    ok: true,
    recipients,
    fileName,
    sizeBytes: pdfBytes.length,
    messageId: sendResult.messageId,
  }
}
