import { getAgencySettings } from '@/lib/agency/auth'
import { sendEmail } from '@/lib/email/brevo'
import { infrastructureAlertEmail } from '@/lib/email/templates'
import { readInfraAlerts, writeInfraAlerts } from './store'
import type { InfraAlertItem, InfraConfig, ServiceReport } from './types'

/**
 * Evaluates service health reports and persists active/resolved alerts in R2.
 * Sends Brevo emails ONLY when a service reaches Warning (>=70%) or Critical (>=90%)
 * (or experiences an outage / failure), respecting cooldown deduplication.
 */
export async function evaluateAndDispatchAlerts(input: {
  config: InfraConfig
  services: ServiceReport[]
  sendEmails: boolean
}): Promise<{ alerts: InfraAlertItem[]; emailedCount: number }> {
  const existing = await readInfraAlerts()
  const now = new Date()
  const nowIso = now.toISOString()
  const cooldownMs = Math.max(1, input.config.thresholds.alertEmailCooldownHours) * 3_600_000

  const byKey = new Map(existing.map((a) => [a.dedupeKey, { ...a }]))
  const activeKeys = new Set<string>()
  const toEmail: InfraAlertItem[] = []

  for (const svc of input.services) {
    // 1) Threshold-based usage alerts (Warning 70-89% / Critical >=90%)
    for (const bar of svc.usageBars) {
      if (bar.pct === null || (bar.level !== 'warning' && bar.level !== 'critical')) continue
      const dedupeKey = `${svc.key}:usage:${bar.label.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`
      activeKeys.add(dedupeKey)

      const severity: 'warning' | 'critical' = bar.level
      const title = `${svc.name}: ${bar.label} at ${bar.pct}%`
      const message = `${bar.label} is using ${bar.used ?? '—'} / ${bar.limit ?? '—'} ${bar.unit} (${bar.pct}%). Threshold: ${severity === 'critical' ? `>=${input.config.thresholds.criticalPct}%` : `${input.config.thresholds.warningPct}-${input.config.thresholds.criticalPct - 1}%`}.`

      const prev = byKey.get(dedupeKey)
      if (!prev) {
        const created: InfraAlertItem = {
          id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
          dedupeKey,
          service: svc.key,
          severity,
          title,
          message,
          metricPct: Math.round(bar.pct),
          status: 'active',
          createdAt: nowIso,
          updatedAt: nowIso,
          lastEmailedAt: null,
          resolvedAt: null,
        }
        byKey.set(dedupeKey, created)
        toEmail.push(created)
      } else {
        const escalated = prev.severity === 'warning' && severity === 'critical'
        const reopened = prev.status === 'resolved'
        prev.severity = severity
        prev.title = title
        prev.message = message
        prev.metricPct = Math.round(bar.pct)
        prev.updatedAt = nowIso
        if (reopened) {
          prev.status = 'active'
          prev.resolvedAt = null
        }
        const lastEmailMs = prev.lastEmailedAt ? Date.parse(prev.lastEmailedAt) : 0
        if (escalated || reopened || now.getTime() - lastEmailMs >= cooldownMs) {
          toEmail.push(prev)
        }
      }
    }

    // 2) Service outage / critical status alert (only when not purely from a usage bar)
    if (svc.configured && svc.status === 'critical') {
      const hasCriticalBar = svc.usageBars.some((b) => b.level === 'critical')
      if (!hasCriticalBar) {
        const dedupeKey = `${svc.key}:outage`
        activeKeys.add(dedupeKey)
        const title = `${svc.name}: Critical issue detected`
        const message = svc.error ? `${svc.summary} (${svc.error})` : svc.summary
        const prev = byKey.get(dedupeKey)
        if (!prev) {
          const created: InfraAlertItem = {
            id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
            dedupeKey,
            service: svc.key,
            severity: 'critical',
            title,
            message,
            metricPct: null,
            status: 'active',
            createdAt: nowIso,
            updatedAt: nowIso,
            lastEmailedAt: null,
            resolvedAt: null,
          }
          byKey.set(dedupeKey, created)
          toEmail.push(created)
        } else {
          const reopened = prev.status === 'resolved'
          prev.title = title
          prev.message = message
          prev.updatedAt = nowIso
          if (reopened) {
            prev.status = 'active'
            prev.resolvedAt = null
          }
          const lastEmailMs = prev.lastEmailedAt ? Date.parse(prev.lastEmailedAt) : 0
          if (reopened || now.getTime() - lastEmailMs >= cooldownMs) {
            toEmail.push(prev)
          }
        }
      }
    }
  }

  // Resolve alerts whose underlying condition cleared
  for (const [key, item] of byKey.entries()) {
    if (!activeKeys.has(key) && item.status !== 'resolved') {
      item.status = 'resolved'
      item.resolvedAt = nowIso
      item.updatedAt = nowIso
    }
  }

  let emailedCount = 0
  if (input.sendEmails && toEmail.length > 0 && process.env.BREVO_API_KEY?.trim()) {
    const settings = await getAgencySettings().catch(() => null)
    const recipients =
      input.config.alertRecipients.length > 0
        ? input.config.alertRecipients
        : settings?.supportEmail
          ? [settings.supportEmail]
          : []

    if (recipients.length > 0) {
      const tpl = infrastructureAlertEmail({
        agencyName: settings?.agencyName ?? 'DineGrowth Agency',
        agencyUrl: `https://${settings?.agencyDomain ?? 'agency.dinegrowth.in'}/agency/infrastructure`,
        alerts: toEmail.map((a) => ({
          severity: a.severity,
          title: a.title,
          message: a.message,
        })),
      })
      for (const recipient of recipients.slice(0, 3)) {
        const res = await sendEmail({
          to: recipient,
          subject: tpl.subject,
          html: tpl.html,
          kind: 'infra_alert',
        }).catch(() => ({ status: 'failed' as const }))
        if (res.status === 'sent') {
          emailedCount += 1
        }
      }
      if (emailedCount > 0) {
        for (const a of toEmail) {
          a.lastEmailedAt = nowIso
        }
      }
    }
  }

  const nextAlerts = Array.from(byKey.values()).sort((a, b) => {
    const order = { active: 0, acknowledged: 1, resolved: 2 }
    const diff = order[a.status] - order[b.status]
    if (diff !== 0) return diff
    return b.updatedAt.localeCompare(a.updatedAt)
  })

  await writeInfraAlerts(nextAlerts)
  return { alerts: nextAlerts, emailedCount }
}
