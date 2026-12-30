import { getPrivateJson, putPrivateJson, r2IsConfigured } from '@/lib/storage/r2'
import {
  DEFAULT_INFRA_CONFIG,
  type DailyRollup,
  type FxRateCache,
  type InfraAlertItem,
  type InfraConfig,
  type InfraSnapshot,
  type JobRunRecord,
  type RealtimeTelemetryBucket,
} from './types'

export const INFRA_KEYS = {
  config: 'infra/config.json',
  snapshot: 'infra/snapshot.json',
  rollups: 'infra/rollups.json',
  jobs: 'infra/jobs.json',
  alerts: 'infra/alerts.json',
  realtime: 'infra/realtime.json',
  fx: 'infra/fx.json',
} as const

const MAX_ROLLUP_DAYS = 90
const MAX_JOB_RUNS = 100
const MAX_REALTIME_HOURS = 24 * 30 // 30 days
const MAX_RESOLVED_ALERT_DAYS = 60

export async function getStorageBackend(): Promise<'r2' | 'local' | 'unconfigured'> {
  if (await r2IsConfigured()) return 'r2'
  if (process.env.NODE_ENV !== 'production') return 'local'
  return 'unconfigured'
}

function mergeConfig(partial: Partial<InfraConfig> | null): InfraConfig {
  if (!partial) return structuredClone(DEFAULT_INFRA_CONFIG)
  return {
    plans: { ...DEFAULT_INFRA_CONFIG.plans, ...(partial.plans ?? {}) },
    pricing: { ...DEFAULT_INFRA_CONFIG.pricing, ...(partial.pricing ?? {}) },
    thresholds: { ...DEFAULT_INFRA_CONFIG.thresholds, ...(partial.thresholds ?? {}) },
    manualUsdToInr:
      typeof partial.manualUsdToInr === 'number' && partial.manualUsdToInr > 0
        ? partial.manualUsdToInr
        : null,
    alertRecipients: Array.isArray(partial.alertRecipients)
      ? partial.alertRecipients.filter((e): e is string => typeof e === 'string' && e.includes('@'))
      : [],
    updatedAt: partial.updatedAt ?? null,
  }
}

export async function readInfraConfig(): Promise<InfraConfig> {
  const stored = await getPrivateJson<Partial<InfraConfig>>(INFRA_KEYS.config)
  return mergeConfig(stored)
}

export async function writeInfraConfig(config: InfraConfig): Promise<'r2' | 'local' | 'skipped'> {
  return putPrivateJson(INFRA_KEYS.config, { ...config, updatedAt: new Date().toISOString() })
}

export async function readInfraSnapshot(): Promise<InfraSnapshot | null> {
  return getPrivateJson<InfraSnapshot>(INFRA_KEYS.snapshot)
}

export async function writeInfraSnapshot(snapshot: InfraSnapshot): Promise<'r2' | 'local' | 'skipped'> {
  return putPrivateJson(INFRA_KEYS.snapshot, snapshot)
}

export async function readFxCache(): Promise<FxRateCache | null> {
  return getPrivateJson<FxRateCache>(INFRA_KEYS.fx)
}

export async function writeFxCache(fx: FxRateCache): Promise<'r2' | 'local' | 'skipped'> {
  return putPrivateJson(INFRA_KEYS.fx, fx)
}

export async function readDailyRollups(): Promise<DailyRollup[]> {
  const data = await getPrivateJson<{ items?: DailyRollup[] }>(INFRA_KEYS.rollups)
  return Array.isArray(data?.items) ? data.items : []
}

export async function upsertDailyRollup(entry: DailyRollup): Promise<DailyRollup[]> {
  const existing = await readDailyRollups()
  const filtered = existing.filter((r) => r.day !== entry.day)
  filtered.push(entry)
  filtered.sort((a, b) => a.day.localeCompare(b.day))
  const pruned = filtered.slice(-MAX_ROLLUP_DAYS)
  await putPrivateJson(INFRA_KEYS.rollups, { items: pruned })
  return pruned
}

export async function readJobRuns(): Promise<JobRunRecord[]> {
  const data = await getPrivateJson<{ items?: JobRunRecord[] }>(INFRA_KEYS.jobs)
  return Array.isArray(data?.items) ? data.items : []
}

/** Appends a single job execution record in R2 (0 Neon queries!) and prunes to latest 100. */
export async function appendJobRun(
  run: Omit<JobRunRecord, 'id' | 'ranAt'> & { ranAt?: string },
): Promise<void> {
  try {
    const existing = await readJobRuns()
    const next: JobRunRecord = {
      id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
      jobKey: run.jobKey,
      status: run.status,
      durationMs: Math.max(0, Math.round(run.durationMs)),
      ...(run.summary ? { summary: run.summary } : {}),
      ...(run.error ? { error: run.error.slice(0, 300) } : {}),
      ranAt: run.ranAt ?? new Date().toISOString(),
    }
    const items = [next, ...existing].slice(0, MAX_JOB_RUNS)
    await putPrivateJson(INFRA_KEYS.jobs, { items })
  } catch {
    // Non-fatal logging
  }
}

export async function readInfraAlerts(): Promise<InfraAlertItem[]> {
  const data = await getPrivateJson<{ items?: InfraAlertItem[] }>(INFRA_KEYS.alerts)
  return Array.isArray(data?.items) ? data.items : []
}

export async function writeInfraAlerts(alerts: InfraAlertItem[]): Promise<'r2' | 'local' | 'skipped'> {
  const cutoffMs = Date.now() - MAX_RESOLVED_ALERT_DAYS * 86_400_000
  const pruned = alerts.filter((a) => {
    if (a.status !== 'resolved') return true
    const resolvedAt = a.resolvedAt ? Date.parse(a.resolvedAt) : Date.parse(a.updatedAt)
    return !Number.isFinite(resolvedAt) || resolvedAt >= cutoffMs
  })
  return putPrivateJson(INFRA_KEYS.alerts, { items: pruned.slice(0, 150) })
}

export async function readRealtimeBuckets(): Promise<RealtimeTelemetryBucket[]> {
  const data = await getPrivateJson<{ items?: RealtimeTelemetryBucket[] }>(INFRA_KEYS.realtime)
  return Array.isArray(data?.items) ? data.items : []
}

/** Increments an hourly Realtime exception bucket in R2 (0 Neon queries!). */
export async function recordRealtimeEvent(
  event: 'failed' | 'reconnected' | 'fallback_poll',
): Promise<void> {
  const bucket = new Date().toISOString().slice(0, 13) // YYYY-MM-DDTHH UTC
  const items = await readRealtimeBuckets()
  const idx = items.findIndex((i) => i.bucket === bucket)
  if (idx >= 0) {
    const row = items[idx]!
    if (event === 'failed') row.failed += 1
    else if (event === 'reconnected') row.reconnected += 1
    else row.fallbackPolls += 1
  } else {
    items.push({
      bucket,
      failed: event === 'failed' ? 1 : 0,
      reconnected: event === 'reconnected' ? 1 : 0,
      fallbackPolls: event === 'fallback_poll' ? 1 : 0,
    })
  }
  items.sort((a, b) => a.bucket.localeCompare(b.bucket))
  await putPrivateJson(INFRA_KEYS.realtime, { items: items.slice(-MAX_REALTIME_HOURS) })
}
