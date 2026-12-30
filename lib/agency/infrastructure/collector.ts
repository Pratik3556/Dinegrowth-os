import { istDateString } from '@/lib/format'
import { evaluateAndDispatchAlerts } from './alerts'
import { calculateCapacityOverview } from './capacity'
import { calculateInfrastructureCosts } from './costs'
import { getUsdToInrRate } from './fx'
import { collectBrevoService } from './providers/brevo'
import { collectCloudflareServices } from './providers/cloudflare'
import { collectScheduledJobsService } from './providers/cron-jobs'
import { collectNeonService } from './providers/neon'
import { collectNeonRealtimeService } from './providers/realtime'
import { collectGoogleSheetsService } from './providers/sheets'
import {
  getStorageBackend,
  readDailyRollups,
  readInfraAlerts,
  readInfraConfig,
  readInfraSnapshot,
  readJobRuns,
  readRealtimeBuckets,
  upsertDailyRollup,
  writeInfraSnapshot,
} from './store'
import type { InfraDashboardPayload, InfraSnapshot } from './types'
import { getCooldownRemainingSeconds, worstHealthLevel } from './utils'

/**
 * Passive dashboard loader — ZERO Neon queries!
 * Reads strictly from lightweight JSON snapshots in Cloudflare R2 (or `.data/r2/` in local dev).
 */
export async function getInfraDashboardPayload(): Promise<InfraDashboardPayload> {
  const [storageBackend, config, snapshot, rollups, alerts, jobRuns, realtimeBuckets] =
    await Promise.all([
      getStorageBackend(),
      readInfraConfig(),
      readInfraSnapshot(),
      readDailyRollups(),
      readInfraAlerts(),
      readJobRuns(),
      readRealtimeBuckets(),
    ])

  const cooldownRemainingSeconds = getCooldownRemainingSeconds(
    snapshot?.lastSyncedAt,
    config.thresholds.refreshCooldownSeconds,
  )

  return {
    storageBackend,
    config,
    snapshot,
    rollups,
    alerts,
    jobRuns,
    realtimeBuckets,
    cooldownRemainingSeconds,
    neonWakeSafe: true,
  }
}

/**
 * Runs a full infrastructure snapshot collection and persists results to R2.
 *  - `syncSource: 'manual'`: enforces cooldown unless bypassed (tests only).
 *  - `syncSource: 'cron_piggyback'`: invoked inside existing `/api/cron/reminders` when Neon is ALREADY awake.
 */
export async function collectInfrastructureSnapshot(options: {
  syncSource: 'manual' | 'cron_piggyback'
  includeDbQuery?: boolean
  sendAlertEmails?: boolean
  forceFxRefresh?: boolean
}): Promise<
  | { ok: true; snapshot: InfraSnapshot; cooldownRemainingSeconds: number; emailedAlerts: number }
  | { ok: false; error: string; cooldownRemainingSeconds: number }
> {
  const [config, prevSnapshot, jobRuns, realtimeBuckets, storageBackend] = await Promise.all([
    readInfraConfig(),
    readInfraSnapshot(),
    readJobRuns(),
    readRealtimeBuckets(),
    getStorageBackend(),
  ])

  if (options.syncSource === 'manual') {
    const remaining = getCooldownRemainingSeconds(
      prevSnapshot?.lastSyncedAt,
      config.thresholds.refreshCooldownSeconds,
    )
    if (remaining > 0) {
      return {
        ok: false,
        error: `Please wait ${remaining}s before refreshing again (cooldown protects API quotas and Neon compute).`,
        cooldownRemainingSeconds: remaining,
      }
    }
  }

  const includeDbQuery = options.includeDbQuery ?? true

  // Run Neon + FX + Cloudflare + Sheets + Scheduled Jobs in parallel
  const neonPromise = collectNeonService(config, {
    includeDbQuery,
    previousPlatform: prevSnapshot?.platform ?? null,
  })

  const [neonData, fx, sheetsReport, cronReport] = await Promise.all([
    neonPromise,
    getUsdToInrRate({
      manualOverride: config.manualUsdToInr,
      forceRefresh: options.forceFxRefresh,
    }),
    collectGoogleSheetsService(jobRuns),
    collectScheduledJobsService(config, jobRuns),
  ])

  const selfHealthOk = includeDbQuery
    ? neonData.report.status !== 'critical' || Boolean(neonData.report.latencyMs !== null)
    : true
  const cfData = await collectCloudflareServices(
    config,
    neonData.report.latencyMs,
    selfHealthOk,
  )
  const brevoData = await collectBrevoService(config, neonData.platform)
  const realtimeReport = collectNeonRealtimeService(realtimeBuckets)

  const services = [
    cfData.workersReport,
    neonData.report,
    realtimeReport,
    cfData.r2Report,
    brevoData.report,
    sheetsReport,
    cronReport,
    cfData.zeroTrustReport,
  ]

  const rawUsage: InfraSnapshot['rawUsage'] = {
    workersDailyRequests: cfData.raw.workersDailyRequests,
    workersMonthlyRequests: cfData.raw.workersMonthlyRequests,
    workersMonthlyCpuMs: cfData.raw.workersMonthlyCpuMs,
    workersMonthlyErrors: cfData.raw.workersMonthlyErrors,
    neonStorageBytes: neonData.raw.neonStorageBytes,
    neonCuHoursMonth: neonData.raw.neonCuHoursMonth,
    neonEgressBytesMonth: neonData.raw.neonEgressBytesMonth,
    r2StorageBytes: cfData.raw.r2StorageBytes,
    r2ObjectCount: cfData.raw.r2ObjectCount,
    r2ClassAOpsMonth: cfData.raw.r2ClassAOpsMonth,
    r2ClassBOpsMonth: cfData.raw.r2ClassBOpsMonth,
    brevoSentToday: brevoData.raw.brevoSentToday,
    brevoSentMonth: brevoData.raw.brevoSentMonth,
    brevoDeliveredMonth: brevoData.raw.brevoDeliveredMonth,
    brevoBouncedMonth: brevoData.raw.brevoBouncedMonth,
  }

  const cost = calculateInfrastructureCosts({
    config,
    fx,
    raw: rawUsage,
    platform: neonData.platform,
  })

  // Update today's daily rollup in R2 (90-day retention) before capacity growth calc
  const rollups = await upsertDailyRollup({
    day: istDateString(),
    workersRequests: rawUsage.workersDailyRequests,
    workersErrors: rawUsage.workersMonthlyErrors,
    neonStorageBytes: rawUsage.neonStorageBytes,
    neonCuHours: rawUsage.neonCuHoursMonth,
    r2StorageBytes: rawUsage.r2StorageBytes,
    r2ClassAOps: rawUsage.r2ClassAOpsMonth,
    r2ClassBOps: rawUsage.r2ClassBOpsMonth,
    emailsSent: rawUsage.brevoSentToday,
    emailsFailed: neonData.platform?.emailFailedMonth ?? null,
    activeRestaurants: neonData.platform?.activeRestaurants ?? null,
    dailyOrders: neonData.platform?.ordersToday ?? null,
    estimatedCostUsd: cost.totalMonthlyUsd,
    estimatedCostInr: cost.totalMonthlyInr,
    mrrInr: cost.monthlySubscriptionRevenueInr,
  })

  const capacity = calculateCapacityOverview({
    config,
    platform: neonData.platform,
    raw: rawUsage,
    rollups,
  })

  const summaryCounts = {
    healthy: services.filter((s) => s.status === 'healthy').length,
    warning: services.filter((s) => s.status === 'warning').length,
    critical: services.filter((s) => s.status === 'critical').length,
    unconfigured: services.filter((s) => s.status === 'unconfigured').length,
    unknown: services.filter((s) => s.status === 'unknown').length,
  }

  const snapshot: InfraSnapshot = {
    version: 1,
    storageBackend,
    lastSyncedAt: new Date().toISOString(),
    syncSource: options.syncSource,
    overallStatus: worstHealthLevel(services.filter((s) => s.configured).map((s) => s.status)),
    summaryCounts,
    services,
    platform: neonData.platform,
    cost,
    capacity,
    fx,
    rawUsage,
  }

  await writeInfraSnapshot(snapshot)

  const { emailedCount } = await evaluateAndDispatchAlerts({
    config,
    services,
    sendEmails: options.sendAlertEmails ?? true,
  })

  return {
    ok: true,
    snapshot,
    cooldownRemainingSeconds: config.thresholds.refreshCooldownSeconds,
    emailedAlerts: emailedCount,
  }
}
