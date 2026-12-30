import { sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { messageLogs, orders, restaurants, subscriptions } from '@/lib/db/schema'
import { classifyUtilization, computePct, formatBytes, formatCompactNumber, startOfUtcMonthIso } from '../utils'
import type { InfraConfig, PlatformMeasuredStats, ServiceReport, UsageBar } from '../types'

function getNeonApiConfig() {
  const apiKey = process.env.NEON_API_KEY?.trim() || ''
  const projectId = process.env.NEON_PROJECT_ID?.trim() || ''
  const orgId = process.env.NEON_ORG_ID?.trim() || ''
  const branchId = process.env.NEON_BRANCH_ID?.trim() || ''
  return { apiKey, projectId, orgId, branchId, configured: Boolean(apiKey && projectId) }
}

export type NeonCollectedData = {
  report: ServiceReport
  platform: PlatformMeasuredStats | null
  raw: {
    neonStorageBytes: number | null
    neonCuHoursMonth: number | null
    neonEgressBytesMonth: number | null
  }
}

/**
 * Collects Neon PostgreSQL metrics cleanly:
 *  - Neon REST Consumption History v2 API does NOT wake suspended computes (paid plans only).
 *  - Direct SQL queries run ONLY when `includeDbQuery` is true (manual refresh or cron piggyback
 *    when Neon is ALREADY awake!). Never called on passive page reads!
 */
export async function collectNeonService(
  config: InfraConfig,
  options: { includeDbQuery: boolean; previousPlatform: PlatformMeasuredStats | null },
): Promise<NeonCollectedData> {
  const checkedAt = new Date().toISOString()
  const neon = getNeonApiConfig()
  const now = new Date()
  const monthStartIso = startOfUtcMonthIso(now)

  let cuHoursMonth: number | null = null
  let apiStorageBytes: number | null = null
  let egressBytesMonth: number | null = null
  let apiNote: string | null = null
  let apiError: string | null = null

  // 1) Neon REST API (never wakes suspended computes!)
  if (neon.configured) {
    try {
      const qs = new URLSearchParams({
        from: monthStartIso,
        to: now.toISOString(),
        granularity: 'monthly',
        project_ids: neon.projectId,
        metrics: 'compute_unit_seconds,root_branch_bytes_month,public_network_transfer_bytes',
      })
      if (neon.orgId) qs.set('org_id', neon.orgId)
      const res = await fetch(
        `https://console.neon.tech/api/v2/consumption_history/v2/projects?${qs.toString()}`,
        {
          headers: {
            authorization: `Bearer ${neon.apiKey}`,
            accept: 'application/json',
          },
          signal: AbortSignal.timeout(8_000),
          cache: 'no-store',
        },
      )
      if (res.ok) {
        const json = (await res.json()) as {
          projects?: Array<{
            periods?: Array<{
              consumption?: Array<{
                metrics?: Array<{ metric_name?: string; value?: number }>
              }>
            }>
          }>
        }
        const metricsList =
          json.projects?.[0]?.periods?.flatMap((p) =>
            (p.consumption ?? []).flatMap((c) => c.metrics ?? []),
          ) ?? []

        let cuSeconds = 0
        let hasCu = false
        let storage = 0
        let hasStorage = false
        let egress = 0
        let hasEgress = false
        for (const m of metricsList) {
          const val = Number(m.value ?? 0)
          if (m.metric_name === 'compute_unit_seconds') {
            cuSeconds += val
            hasCu = true
          } else if (m.metric_name === 'root_branch_bytes_month') {
            storage = Math.max(storage, val)
            hasStorage = true
          } else if (m.metric_name === 'public_network_transfer_bytes') {
            egress += val
            hasEgress = true
          }
        }
        if (hasCu) cuHoursMonth = Math.round((cuSeconds / 3600) * 100) / 100
        if (hasStorage) apiStorageBytes = storage
        if (hasEgress) egressBytesMonth = egress
      } else if (res.status === 403 || res.status === 404 || res.status === 422) {
        apiNote = 'Neon Consumption History v2 is only available on paid usage-based plans (Launch/Scale). Free plan shows direct Postgres size & connections only.'
      } else {
        apiError = `Neon API HTTP ${res.status}`
      }
    } catch (err) {
      apiError = (err as Error).message.slice(0, 140)
    }
  }

  // 2) Direct SQL probe (ONLY during manual refresh or cron piggyback when Neon is already awake)
  let latencyMs: number | null = null
  let connected = false
  let platform: PlatformMeasuredStats | null = options.previousPlatform
  let dbError: string | null = null

  if (options.includeDbQuery) {
    const started = Date.now()
    try {
      await db.execute(sql`select 1`)
      latencyMs = Date.now() - started
      connected = true

      const startDay = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()))
      const startMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1))
      const sevenDaysAgo = new Date(now.getTime() - 7 * 86_400_000)
      const thirtyDaysAgo = new Date(now.getTime() - 30 * 86_400_000)

      const [rCounts, mrrRow, ordStats, mailStats, dbSizeRes, connRes] = await Promise.all([
        db
          .select({
            status: restaurants.accountStatus,
            cnt: sql<number>`count(*)::int`,
          })
          .from(restaurants)
          .groupBy(restaurants.accountStatus),
        db
          .select({
            mrr: sql<number>`coalesce(sum(${subscriptions.amountInr}), 0)::int`,
          })
          .from(subscriptions)
          .innerJoin(restaurants, sql`${restaurants.id} = ${subscriptions.restaurantId}`)
          .where(sql`${restaurants.accountStatus} = 'active'`),
        db
          .select({
            today: sql<number>`count(*) filter (where ${orders.createdAt} >= ${startDay})::int`,
            last7d: sql<number>`count(*) filter (where ${orders.createdAt} >= ${sevenDaysAgo})::int`,
            last30d: sql<number>`count(*) filter (where ${orders.createdAt} >= ${thirtyDaysAgo})::int`,
          })
          .from(orders),
        db
          .select({
            today: sql<number>`count(*) filter (where ${messageLogs.channel} = 'email' and ${messageLogs.createdAt} >= ${startDay})::int`,
            month: sql<number>`count(*) filter (where ${messageLogs.channel} = 'email' and ${messageLogs.createdAt} >= ${startMonth})::int`,
            deliveredMonth: sql<number>`count(*) filter (where ${messageLogs.channel} = 'email' and ${messageLogs.status} = 'sent' and ${messageLogs.createdAt} >= ${startMonth})::int`,
            failedMonth: sql<number>`count(*) filter (where ${messageLogs.channel} = 'email' and ${messageLogs.status} = 'failed' and ${messageLogs.createdAt} >= ${startMonth})::int`,
            dryRunMonth: sql<number>`count(*) filter (where ${messageLogs.channel} = 'email' and ${messageLogs.status} = 'dry_run' and ${messageLogs.createdAt} >= ${startMonth})::int`,
          })
          .from(messageLogs),
        db.execute(sql`select pg_database_size(current_database())::bigint as size_bytes`).catch(() => null),
        db
          .execute(
            sql`select
                  count(*) filter (where state = 'active')::int as active_conns,
                  count(*)::int as total_conns,
                  current_setting('max_connections')::int as max_conns
                from pg_stat_activity
                where datname = current_database()`,
          )
          .catch(() => null),
      ])

      const byStatus = new Map(rCounts.map((r) => [r.status, r.cnt]))
      const activeRestaurants = byStatus.get('active') ?? 0
      const trialRestaurants = byStatus.get('trial') ?? 0
      const suspendedRestaurants = byStatus.get('suspended') ?? 0
      const totalRestaurants = activeRestaurants + trialRestaurants + suspendedRestaurants

      const sizeRows = (dbSizeRes as { rows?: Array<{ size_bytes?: string | number }> } | null)?.rows ?? []
      const dbSizeBytes = sizeRows[0]?.size_bytes !== undefined ? Number(sizeRows[0].size_bytes) : null

      const connRows =
        (connRes as { rows?: Array<{ active_conns?: number; total_conns?: number; max_conns?: number }> } | null)?.rows ?? []
      const dbActiveConnections = connRows[0]?.active_conns !== undefined ? Number(connRows[0].active_conns) : null
      const dbTotalConnections = connRows[0]?.total_conns !== undefined ? Number(connRows[0].total_conns) : null
      const dbMaxConnections = connRows[0]?.max_conns !== undefined ? Number(connRows[0].max_conns) : null

      platform = {
        totalRestaurants,
        activeRestaurants,
        trialRestaurants,
        suspendedRestaurants,
        dailyOrders7dAvg: ordStats[0] ? Math.round((ordStats[0].last7d / 7) * 10) / 10 : 0,
        ordersToday: ordStats[0]?.today ?? 0,
        orders30d: ordStats[0]?.last30d ?? 0,
        mrrInr: mrrRow[0]?.mrr ?? 0,
        dbSizeBytes: dbSizeBytes !== null && Number.isFinite(dbSizeBytes) ? dbSizeBytes : null,
        dbActiveConnections,
        dbMaxConnections,
        dbTotalConnections,
        emailsToday: mailStats[0]?.today ?? 0,
        emailsThisMonth: mailStats[0]?.month ?? 0,
        emailDeliveredMonth: mailStats[0]?.deliveredMonth ?? 0,
        emailFailedMonth: mailStats[0]?.failedMonth ?? 0,
        emailDryRunMonth: mailStats[0]?.dryRunMonth ?? 0,
        capturedAt: checkedAt,
      }
    } catch (err) {
      dbError = (err as Error).message.slice(0, 160)
    }
  }

  const effectiveStorageBytes = apiStorageBytes ?? platform?.dbSizeBytes ?? null
  const storageGb = effectiveStorageBytes !== null ? effectiveStorageBytes / 1024 ** 3 : null
  const isFree = config.plans.neonPlan === 'free'
  const storageLimitGb = isFree ? config.pricing.neonFreeStorageGb : null
  const cuLimit = isFree ? config.pricing.neonFreeCuHours : null
  const egressGb = egressBytesMonth !== null ? egressBytesMonth / 1024 ** 3 : null
  const egressLimitGb = isFree
    ? config.pricing.neonFreeEgressGb
    : config.plans.neonPlan === 'launch'
      ? config.pricing.neonLaunchIncludedEgressGb
      : null

  const storagePct = computePct(storageGb, storageLimitGb)
  const cuPct = computePct(cuHoursMonth, cuLimit)
  const egressPct = computePct(egressGb, egressLimitGb)

  const usageBars: UsageBar[] = [
    {
      label: 'Database Storage',
      used: storageGb !== null ? Math.round(storageGb * 1000) / 1000 : null,
      limit: storageLimitGb,
      unit: 'GB',
      pct: storagePct,
      level: classifyUtilization(storagePct, config.thresholds),
      source: apiStorageBytes !== null ? 'provider_api_delayed' : platform?.dbSizeBytes !== null ? 'live_check' : 'unavailable',
    },
    {
      label: 'Monthly Compute (CU-hours)',
      used: cuHoursMonth,
      limit: cuLimit,
      unit: 'CU-hr',
      pct: cuPct,
      level: classifyUtilization(cuPct, config.thresholds),
      source: cuHoursMonth !== null ? 'provider_api_delayed' : 'unavailable',
      note: isFree ? 'Neon API v2 requires paid plan' : undefined,
    },
    {
      label: 'Public Egress (MTD)',
      used: egressGb !== null ? Math.round(egressGb * 1000) / 1000 : null,
      limit: egressLimitGb,
      unit: 'GB',
      pct: egressPct,
      level: classifyUtilization(egressPct, config.thresholds),
      source: egressBytesMonth !== null ? 'provider_api_delayed' : 'unavailable',
    },
  ]

  const pcts = [storagePct, cuPct, egressPct].filter((v): v is number => v !== null)
  const status = dbError
    ? 'critical'
    : pcts.length > 0
      ? classifyUtilization(Math.max(...pcts), config.thresholds)
      : connected || platform
        ? 'healthy'
        : 'unknown'

  const report: ServiceReport = {
    key: 'neon_postgres',
    name: 'Neon PostgreSQL',
    category: 'Primary Database',
    status,
    configured: Boolean(process.env.DATABASE_URL?.trim()) || process.env.NODE_ENV !== 'production',
    summary: dbError
      ? 'Database connectivity failed'
      : effectiveStorageBytes !== null
        ? `${formatBytes(effectiveStorageBytes)} used${latencyMs !== null ? ` · ${latencyMs} ms` : ' (cached snapshot)'}`
        : 'Click Manual Refresh to query Postgres (wake-safe)',
    planLabel:
      config.plans.neonPlan === 'free'
        ? 'Neon Free'
        : config.plans.neonPlan === 'launch'
          ? 'Neon Launch (Usage-based)'
          : 'Neon Scale (Usage-based)',
    sourceNote: options.includeDbQuery
      ? 'Live SQL check + cached stats (only runs on refresh/cron)'
      : 'Cached snapshot (Neon not woken)',
    latencyMs,
    usageBars,
    metrics: [
      { label: 'Connectivity', value: dbError ? 'Error' : connected ? 'Connected' : platform ? 'Last OK (cached)' : 'Not checked yet', source: options.includeDbQuery ? 'live_check' : 'internal_log' },
      { label: 'Query Latency', value: latencyMs !== null ? `${latencyMs} ms` : 'Not queried (wake-safe)', source: options.includeDbQuery ? 'live_check' : 'unavailable' },
      { label: 'Database Size', value: formatBytes(effectiveStorageBytes), source: apiStorageBytes !== null ? 'provider_api_delayed' : platform?.dbSizeBytes !== null ? 'live_check' : 'unavailable' },
      { label: 'Active / Total Connections', value: platform?.dbActiveConnections !== null && platform?.dbActiveConnections !== undefined ? `${platform.dbActiveConnections} active / ${platform.dbTotalConnections ?? '—'} total` : 'Unavailable', source: platform?.dbActiveConnections !== null && platform?.dbActiveConnections !== undefined ? 'live_check' : 'unavailable' },
      { label: 'Max Connections', value: formatCompactNumber(platform?.dbMaxConnections), source: platform?.dbMaxConnections !== null && platform?.dbMaxConnections !== undefined ? 'live_check' : 'unavailable' },
      { label: 'Monthly Compute (CU-hours)', value: cuHoursMonth !== null ? `${cuHoursMonth} CU-hr` : 'Unavailable', source: cuHoursMonth !== null ? 'provider_api_delayed' : 'unavailable' },
      { label: 'Data Transfer (MTD)', value: formatBytes(egressBytesMonth), source: egressBytesMonth !== null ? 'provider_api_delayed' : 'unavailable' },
      { label: 'Branch ID', value: neon.branchId || 'Unavailable', source: 'internal_log' },
    ],
    limitations: [
      'Passive dashboard loads read R2 snapshots ONLY so Neon can stay scaled to zero.',
      apiNote ?? (!neon.configured ? 'Add NEON_API_KEY and NEON_PROJECT_ID to query compute/egress metrics (available on Launch/Scale plans).' : 'Neon consumption metrics are delayed slightly and do not wake suspended computes.'),
    ],
    error: dbError ?? apiError,
    checkedAt,
  }

  return {
    report,
    platform,
    raw: {
      neonStorageBytes: effectiveStorageBytes,
      neonCuHoursMonth: cuHoursMonth,
      neonEgressBytesMonth: egressBytesMonth,
    },
  }
}
