import { brevoConfigured } from '@/lib/email/config'
import { classifyUtilization, computePct, formatCompactNumber } from '../utils'
import type { InfraConfig, PlatformMeasuredStats, ServiceReport } from '../types'

const BREVO_API = 'https://api.brevo.com/v3'

export type BrevoCollectedData = {
  report: ServiceReport
  raw: {
    brevoSentToday: number | null
    brevoSentMonth: number | null
    brevoDeliveredMonth: number | null
    brevoBouncedMonth: number | null
  }
}

export async function collectBrevoService(
  config: InfraConfig,
  platform: PlatformMeasuredStats | null,
): Promise<BrevoCollectedData> {
  const checkedAt = new Date().toISOString()
  const apiKey = process.env.BREVO_API_KEY?.trim() || ''
  const configured = brevoConfigured()

  let apiConnected = false
  let planCredits: number | null = null
  let planType: string | null = null
  let sentToday: number | null = platform?.emailsToday ?? null
  let sentMonth: number | null = platform?.emailsThisMonth ?? null
  let deliveredMonth: number | null = platform?.emailDeliveredMonth ?? null
  let bouncedMonth: number | null = null
  let failedMonth: number | null = platform?.emailFailedMonth ?? null
  let deferredMonth: number | null = null
  let latencyMs: number | null = null
  let error: string | null = null

  if (configured && apiKey) {
    const start = Date.now()
    const now = new Date()
    const todayStr = now.toISOString().slice(0, 10)
    const monthStartStr = `${todayStr.slice(0, 7)}-01`

    try {
      const [acctRes, todayRes, monthRes] = await Promise.all([
        fetch(`${BREVO_API}/account`, {
          headers: { 'api-key': apiKey, accept: 'application/json' },
          signal: AbortSignal.timeout(6_000),
          cache: 'no-store',
        }),
        fetch(`${BREVO_API}/smtp/statistics/aggregatedReport?startDate=${todayStr}&endDate=${todayStr}`, {
          headers: { 'api-key': apiKey, accept: 'application/json' },
          signal: AbortSignal.timeout(6_000),
          cache: 'no-store',
        }),
        fetch(`${BREVO_API}/smtp/statistics/aggregatedReport?startDate=${monthStartStr}&endDate=${todayStr}`, {
          headers: { 'api-key': apiKey, accept: 'application/json' },
          signal: AbortSignal.timeout(6_000),
          cache: 'no-store',
        }),
      ])
      latencyMs = Date.now() - start

      if (acctRes.ok) {
        apiConnected = true
        const acct = (await acctRes.json()) as {
          plan?: Array<{ type?: string; credits?: number }>
        }
        planType = acct.plan?.[0]?.type ?? null
        planCredits = typeof acct.plan?.[0]?.credits === 'number' ? acct.plan[0].credits : null
      } else {
        error = `Brevo account HTTP ${acctRes.status}`
      }

      if (todayRes.ok) {
        const rep = (await todayRes.json()) as { requests?: number }
        if (typeof rep.requests === 'number') sentToday = rep.requests
      }

      if (monthRes.ok) {
        const rep = (await monthRes.json()) as {
          requests?: number
          delivered?: number
          hardBounces?: number
          softBounces?: number
          blocked?: number
          deferred?: number
        }
        if (typeof rep.requests === 'number') sentMonth = rep.requests
        if (typeof rep.delivered === 'number') deliveredMonth = rep.delivered
        if (typeof rep.hardBounces === 'number' || typeof rep.softBounces === 'number') {
          bouncedMonth = Number(rep.hardBounces ?? 0) + Number(rep.softBounces ?? 0)
        }
        if (typeof rep.blocked === 'number') failedMonth = rep.blocked
        if (typeof rep.deferred === 'number') deferredMonth = rep.deferred
      }
    } catch (err) {
      error = (err as Error).message.slice(0, 140)
    }
  }

  const dailyLimit = config.plans.brevoDailyLimit > 0 ? config.plans.brevoDailyLimit : 300
  const dailyPct = computePct(sentToday, dailyLimit)
  const remainingToday = sentToday !== null ? Math.max(0, dailyLimit - sentToday) : null

  const report: ServiceReport = {
    key: 'brevo',
    name: 'Brevo Email',
    category: 'Transactional Email',
    status: !configured
      ? 'unconfigured'
      : error
        ? 'critical'
        : classifyUtilization(dailyPct, config.thresholds),
    configured,
    summary: !configured
      ? 'BREVO_API_KEY not set (dry-run mode)'
      : error
        ? 'Brevo API unreachable'
        : `${formatCompactNumber(sentToday)} / ${dailyLimit} sent today`,
    planLabel: planType ? `Brevo (${planType})` : config.plans.brevoPlan === 'paid' ? 'Brevo Paid' : 'Brevo Free (300/day)',
    sourceNote: configured ? 'Brevo REST API v3 (cached)' : 'Local message_logs count only',
    latencyMs,
    usageBars: [
      {
        label: 'Daily Sending Allowance',
        used: sentToday,
        limit: dailyLimit,
        unit: 'emails',
        pct: dailyPct,
        level: classifyUtilization(dailyPct, config.thresholds),
        source: configured && apiConnected ? 'provider_api_delayed' : sentToday !== null ? 'internal_log' : 'unavailable',
        note: remainingToday !== null ? `${remainingToday} remaining today` : undefined,
      },
    ],
    metrics: [
      { label: 'API Connectivity', value: !configured ? 'Not configured' : apiConnected ? 'Connected' : 'Error', source: configured ? 'live_check' : 'internal_log' },
      { label: 'Sent Today', value: formatCompactNumber(sentToday), source: configured && apiConnected ? 'provider_api_delayed' : 'internal_log' },
      { label: 'Remaining Today', value: remainingToday !== null ? String(remainingToday) : 'Unavailable', source: configured && apiConnected ? 'provider_api_delayed' : 'unavailable' },
      { label: 'Sent This Month (MTD)', value: formatCompactNumber(sentMonth), source: configured && apiConnected ? 'provider_api_delayed' : 'internal_log' },
      { label: 'Delivered (MTD)', value: formatCompactNumber(deliveredMonth), source: configured && apiConnected ? 'provider_api_delayed' : 'internal_log' },
      { label: 'Bounced (Hard + Soft, MTD)', value: formatCompactNumber(bouncedMonth), source: configured && apiConnected ? 'provider_api_delayed' : 'unavailable' },
      { label: 'Blocked / Failed (MTD)', value: formatCompactNumber(failedMonth), source: configured && apiConnected ? 'provider_api_delayed' : 'internal_log' },
      { label: 'Deferred / Credits', value: deferredMonth !== null || planCredits !== null ? `${deferredMonth ?? '—'} deferred · ${planCredits ?? '—'} credits` : 'Unavailable', source: configured && apiConnected ? 'provider_api_delayed' : 'unavailable' },
      { label: 'Live Retry Queue Depth', value: 'Unavailable (not exposed)', source: 'unavailable', note: 'Brevo documents up to 1,000 queued emails past the daily cap without a live depth endpoint.' },
    ],
    limitations: [
      !configured
        ? 'Set BREVO_API_KEY in Worker secrets to enable real sending and live Brevo API statistics.'
        : 'Statistics calls are cached via R2 snapshots to stay well below Brevo API 429 rate limits.',
      'Free tier cap is 300 emails/day with no rollover.',
    ],
    error,
    checkedAt,
  }

  return {
    report,
    raw: {
      brevoSentToday: sentToday,
      brevoSentMonth: sentMonth,
      brevoDeliveredMonth: deliveredMonth,
      brevoBouncedMonth: bouncedMonth,
    },
  }
}
