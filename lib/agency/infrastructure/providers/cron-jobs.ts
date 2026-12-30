import { formatDateTimeIST } from '@/lib/format'
import type { InfraConfig, JobRunRecord, MetricEntry, ServiceReport } from '../types'

const CRON_JOB_API = 'https://api.cron-job.org'

type ExternalCronJob = {
  jobId: number
  title?: string
  url?: string
  enabled?: boolean
  lastStatus?: number
  lastDuration?: number
  lastExecution?: number
  nextExecution?: number
}

export async function collectScheduledJobsService(
  config: InfraConfig,
  jobRuns: JobRunRecord[],
): Promise<ServiceReport> {
  const checkedAt = new Date().toISOString()
  const apiKey = process.env.CRON_JOB_ORG_API_KEY?.trim() || ''
  const cronSecretSet = Boolean(process.env.CRON_SECRET?.trim())

  let externalJobs: ExternalCronJob[] = []
  let extError: string | null = null
  let latencyMs: number | null = null

  if (apiKey) {
    const start = Date.now()
    try {
      const res = await fetch(`${CRON_JOB_API}/jobs`, {
        headers: {
          authorization: `Bearer ${apiKey}`,
          accept: 'application/json',
        },
        signal: AbortSignal.timeout(6_000),
        cache: 'no-store',
      })
      latencyMs = Date.now() - start
      if (res.ok) {
        const json = (await res.json()) as { jobs?: ExternalCronJob[] }
        externalJobs = Array.isArray(json.jobs) ? json.jobs : []
      } else {
        extError = `cron-job.org HTTP ${res.status}`
      }
    } catch (err) {
      extError = (err as Error).message.slice(0, 140)
    }
  }

  const reminderRuns = jobRuns.filter((r) => r.jobKey === 'cron_reminders')
  const digestRuns = jobRuns.filter((r) => r.jobKey === 'cron_digest')
  const failedRuns = jobRuns.filter((r) => r.status === 'failed')
  const lastReminder = reminderRuns[0]
  const lastDigest = digestRuns[0]
  const lastFailure = failedRuns[0]

  const extFailed = externalJobs.filter((j) => j.enabled && j.lastStatus !== undefined && j.lastStatus !== 1 && j.lastStatus !== 0)
  const status = !cronSecretSet
    ? 'warning'
    : extFailed.length > 0 || (lastReminder && lastReminder.status === 'failed') || (lastDigest && lastDigest.status === 'failed')
      ? 'critical'
      : extError
        ? 'warning'
        : 'healthy'

  const metrics: MetricEntry[] = [
    { label: 'CRON_SECRET Protection', value: cronSecretSet ? 'Configured' : 'Missing', source: 'live_check' as const },
    { label: 'Reminders Job (Hourly)', value: lastReminder ? `${lastReminder.status.toUpperCase()} · ${formatDateTimeIST(lastReminder.ranAt)} (${lastReminder.durationMs} ms)` : 'No run recorded yet', source: 'internal_log' as const },
    { label: 'Weekly Digest (Mon 9AM IST)', value: lastDigest ? `${lastDigest.status.toUpperCase()} · ${formatDateTimeIST(lastDigest.ranAt)} (${lastDigest.durationMs} ms)` : 'No run recorded yet', source: 'internal_log' as const },
    { label: 'Failed Runs (last 100)', value: String(failedRuns.length), source: 'internal_log' as const },
    { label: 'Last Failure Detail', value: lastFailure ? `${lastFailure.jobKey}: ${lastFailure.error ?? 'Unknown error'}` : 'None', source: 'internal_log' as const },
  ]

  for (const job of externalJobs.slice(0, 4)) {
    const label = `cron-job.org: ${job.title || job.url || `#${job.jobId}`}`
    const lastRun = job.lastExecution ? formatDateTimeIST(new Date(job.lastExecution * 1000)) : 'Never'
    const nextRun = job.nextExecution ? formatDateTimeIST(new Date(job.nextExecution * 1000)) : '—'
    const state = !job.enabled ? 'Paused' : job.lastStatus === 1 ? 'OK' : job.lastStatus === 0 ? 'Unknown' : `Status ${job.lastStatus}`
    metrics.push({
      label,
      value: `${state} · Last ${lastRun} · Next ${nextRun}`,
      source: 'provider_api_delayed' as const,
    })
  }

  return {
    key: 'scheduled_jobs',
    name: 'Scheduled Jobs',
    category: 'Cron & Automation',
    status,
    configured: cronSecretSet || externalJobs.length > 0,
    summary: apiKey && externalJobs.length > 0
      ? `${externalJobs.length} cron-job.org job${externalJobs.length === 1 ? '' : 's'} · ${failedRuns.length} internal failures`
      : lastReminder
        ? `Last reminders run: ${lastReminder.status.toUpperCase()} · ${failedRuns.length} failures`
        : cronSecretSet
          ? 'Protected · Waiting for next scheduled run'
          : 'CRON_SECRET missing',
    planLabel: config.plans.cronJobPlan === 'sustaining' ? 'cron-job.org Sustaining' : 'cron-job.org Free + CF Triggers',
    sourceNote: apiKey ? 'cron-job.org REST API + R2 execution log' : 'R2 execution log (local cron hooks)',
    latencyMs,
    usageBars: [],
    metrics,
    limitations: [
      !apiKey
        ? 'Add CRON_JOB_ORG_API_KEY (Free: 100 API calls/day) to display external job schedules and next execution times.'
        : 'cron-job.org Free tier allows 100 API calls/day; snapshots are cached in R2.',
      'wrangler.jsonc declares cron triggers, while OpenNext serves HTTP routes triggered externally unless a scheduled() wrapper is added.',
    ],
    error: extError,
    checkedAt,
  }
}
