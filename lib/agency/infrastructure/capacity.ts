import { computePct, formatBytes, formatCompactNumber, round2 } from './utils'
import type {
  CapacityBottleneck,
  CapacityMetricRow,
  CapacitySummary,
  DailyRollup,
  InfraConfig,
  InfraSnapshot,
  PlatformMeasuredStats,
  ServiceKey,
} from './types'

/**
 * Computes capacity & scalability metrics STRICTLY from measured data.
 * Never invents fake usage values or fake headroom when measurements are absent!
 */
export function calculateCapacityOverview(input: {
  config: InfraConfig
  platform: PlatformMeasuredStats | null
  raw: InfraSnapshot['rawUsage']
  rollups: DailyRollup[]
}): CapacitySummary {
  const { config, platform, raw, rollups } = input
  const active = platform?.activeRestaurants ?? null
  const total = platform?.totalRestaurants ?? null
  const trial = platform?.trialRestaurants ?? null

  // DB growth rate measured strictly from real rollup history (>= 2 days with neonStorageBytes)
  const dbPoints = rollups.filter(
    (r): r is DailyRollup & { neonStorageBytes: number } =>
      typeof r.neonStorageBytes === 'number' && Number.isFinite(r.neonStorageBytes),
  )
  let dbGrowthMbPerDay: number | null = null
  if (dbPoints.length >= 2) {
    const first = dbPoints[0]!
    const last = dbPoints[dbPoints.length - 1]!
    const daySpan =
      (Date.parse(`${last.day}T00:00:00Z`) - Date.parse(`${first.day}T00:00:00Z`)) / 86_400_000
    if (daySpan >= 1) {
      const deltaMb = (last.neonStorageBytes - first.neonStorageBytes) / (1024 * 1024)
      dbGrowthMbPerDay = Math.round((deltaMb / daySpan) * 100) / 100
    }
  }

  const reqPerActiveRestaurantPerDay =
    raw.workersDailyRequests !== null && active !== null && active > 0
      ? round2(raw.workersDailyRequests / active)
      : null

  const effectiveEmailsMonth = raw.brevoSentMonth ?? platform?.emailsThisMonth ?? null
  const avgEmailsPerRestaurantPerMonth =
    effectiveEmailsMonth !== null && active !== null && active > 0
      ? round2(effectiveEmailsMonth / active)
      : null

  const avgMediaMbPerRestaurant =
    raw.r2StorageBytes !== null && active !== null && active > 0
      ? round2(raw.r2StorageBytes / (1024 * 1024) / active)
      : null

  // Candidate bottlenecks — ONLY evaluated when both usage AND limit are genuinely measured!
  const bottlenecks: CapacityBottleneck[] = []

  // 1) Cloudflare Workers daily requests (Free tier)
  if (config.plans.workersPlan === 'free' && raw.workersDailyRequests !== null) {
    const limit = config.pricing.workersFreeDailyRequests
    const pct = computePct(raw.workersDailyRequests, limit)
    if (pct !== null) {
      const remaining = Math.max(0, limit - raw.workersDailyRequests)
      const extraRestaurants =
        reqPerActiveRestaurantPerDay && reqPerActiveRestaurantPerDay > 0
          ? Math.floor(remaining / reqPerActiveRestaurantPerDay)
          : null
      bottlenecks.push({
        service: 'cloudflare_workers',
        label: 'Cloudflare Workers Daily Requests',
        utilizationPct: pct,
        estimatedAdditionalRestaurants: extraRestaurants,
        upgradeAction: 'Upgrade to Workers Paid ($5/mo for 10M req/mo)',
      })
    }
  }

  // 2) Neon Storage (Free tier)
  if (config.plans.neonPlan === 'free' && raw.neonStorageBytes !== null) {
    const limitBytes = config.pricing.neonFreeStorageGb * 1024 ** 3
    const pct = computePct(raw.neonStorageBytes, limitBytes)
    if (pct !== null) {
      const remainingBytes = Math.max(0, limitBytes - raw.neonStorageBytes)
      const bytesPerRestaurant = active && active > 0 ? raw.neonStorageBytes / active : null
      const extraRestaurants =
        bytesPerRestaurant && bytesPerRestaurant > 0
          ? Math.floor(remainingBytes / bytesPerRestaurant)
          : null
      bottlenecks.push({
        service: 'neon_postgres',
        label: 'Neon PostgreSQL Storage',
        utilizationPct: pct,
        estimatedAdditionalRestaurants: extraRestaurants,
        upgradeAction: 'Upgrade to Neon Launch (usage-based, ~$0.35/GB-mo)',
      })
    }
  }

  // 3) Neon Compute (Free tier, if Neon API returned CU-hours)
  if (config.plans.neonPlan === 'free' && raw.neonCuHoursMonth !== null) {
    const limit = config.pricing.neonFreeCuHours
    const pct = computePct(raw.neonCuHoursMonth, limit)
    if (pct !== null) {
      const remaining = Math.max(0, limit - raw.neonCuHoursMonth)
      const cuPerRestaurant = active && active > 0 ? raw.neonCuHoursMonth / active : null
      bottlenecks.push({
        service: 'neon_postgres',
        label: 'Neon Monthly Compute (CU-hours)',
        utilizationPct: pct,
        estimatedAdditionalRestaurants:
          cuPerRestaurant && cuPerRestaurant > 0 ? Math.floor(remaining / cuPerRestaurant) : null,
        upgradeAction: 'Upgrade to Neon Launch (~$0.106/CU-hr)',
      })
    }
  }

  // 4) Cloudflare R2 Storage
  if (raw.r2StorageBytes !== null) {
    const limitBytes = config.pricing.r2FreeStorageGb * 1024 ** 3
    const pct = computePct(raw.r2StorageBytes, limitBytes)
    if (pct !== null) {
      const remainingBytes = Math.max(0, limitBytes - raw.r2StorageBytes)
      const bytesPerRestaurant = active && active > 0 ? raw.r2StorageBytes / active : null
      bottlenecks.push({
        service: 'cloudflare_r2',
        label: 'Cloudflare R2 Storage',
        utilizationPct: pct,
        estimatedAdditionalRestaurants:
          bytesPerRestaurant && bytesPerRestaurant > 0
            ? Math.floor(remainingBytes / bytesPerRestaurant)
            : null,
        upgradeAction: 'Stay on R2 pay-as-you-go ($0.0185/GB-mo past 10 GB)',
      })
    }
  }

  // 5) Brevo Daily Email Limit
  if (raw.brevoSentToday !== null && config.plans.brevoDailyLimit > 0) {
    const pct = computePct(raw.brevoSentToday, config.plans.brevoDailyLimit)
    if (pct !== null) {
      const remaining = Math.max(0, config.plans.brevoDailyLimit - raw.brevoSentToday)
      const dailyPerRestaurant = active && active > 0 ? raw.brevoSentToday / active : null
      bottlenecks.push({
        service: 'brevo',
        label: 'Brevo Daily Sending Cap',
        utilizationPct: pct,
        estimatedAdditionalRestaurants:
          dailyPerRestaurant && dailyPerRestaurant > 0
            ? Math.floor(remaining / dailyPerRestaurant)
            : null,
        upgradeAction: 'Upgrade Brevo plan when daily sends exceed 210–270/day',
      })
    }
  }

  // Most likely bottleneck = highest measured utilizationPct
  bottlenecks.sort((a, b) => b.utilizationPct - a.utilizationPct)
  const topBottleneck = bottlenecks[0] ?? null

  // Conservative additional restaurants = minimum positive estimate across measured bottlenecks
  const restaurantEstimates = bottlenecks
    .map((b) => b.estimatedAdditionalRestaurants)
    .filter((v): v is number => v !== null && Number.isFinite(v))
  const estimatedAdditionalRestaurants =
    restaurantEstimates.length > 0 ? Math.min(...restaurantEstimates) : null

  let recommendedUpgradeTiming = 'Insufficient measured data to recommend an upgrade window yet.'
  if (topBottleneck) {
    if (topBottleneck.utilizationPct >= config.thresholds.criticalPct) {
      recommendedUpgradeTiming = `Immediate: ${topBottleneck.label} is at ${topBottleneck.utilizationPct}%. ${topBottleneck.upgradeAction}.`
    } else if (topBottleneck.utilizationPct >= config.thresholds.warningPct) {
      recommendedUpgradeTiming = `Plan soon: ${topBottleneck.label} is at ${topBottleneck.utilizationPct}%. ${topBottleneck.upgradeAction}.`
    } else {
      recommendedUpgradeTiming = `No upgrade needed yet. Highest measured limit is ${topBottleneck.label} at ${topBottleneck.utilizationPct}%.`
    }
  }

  const rows: CapacityMetricRow[] = [
    { label: 'Total Restaurant Accounts', value: total !== null ? String(total) : 'Not queried yet', source: total !== null ? 'internal_log' : 'unavailable' },
    { label: 'Active / Trial / Suspended', value: active !== null && trial !== null ? `${active} active · ${trial} trial · ${platform?.suspendedRestaurants ?? 0} suspended` : 'Not queried yet', source: active !== null ? 'internal_log' : 'unavailable' },
    { label: 'Daily Orders (7d Avg / Today)', value: platform?.dailyOrders7dAvg !== null && platform?.dailyOrders7dAvg !== undefined ? `${platform.dailyOrders7dAvg} avg/day · ${platform.ordersToday ?? 0} today` : 'Not queried yet', source: platform ? 'internal_log' : 'unavailable' },
    { label: 'Database Growth Rate', value: dbGrowthMbPerDay !== null ? `${dbGrowthMbPerDay} MB/day` : 'Needs >= 2 daily snapshots', source: dbGrowthMbPerDay !== null ? 'estimated' : 'unavailable' },
    { label: 'Requests / Active Restaurant / Day', value: reqPerActiveRestaurantPerDay !== null ? `${formatCompactNumber(reqPerActiveRestaurantPerDay)} req` : 'Unavailable', source: reqPerActiveRestaurantPerDay !== null ? 'estimated' : 'unavailable' },
    { label: 'Avg Emails / Restaurant / Month', value: avgEmailsPerRestaurantPerMonth !== null ? `${formatCompactNumber(avgEmailsPerRestaurantPerMonth)} emails` : 'Unavailable', source: avgEmailsPerRestaurantPerMonth !== null ? 'estimated' : 'unavailable' },
    { label: 'Avg Media Storage / Restaurant', value: avgMediaMbPerRestaurant !== null ? `${avgMediaMbPerRestaurant} MB` : 'Unavailable', source: avgMediaMbPerRestaurant !== null ? 'estimated' : 'unavailable' },
    { label: 'Current DB Size', value: formatBytes(raw.neonStorageBytes), source: raw.neonStorageBytes !== null ? 'live_check' : 'unavailable' },
  ]

  const remainingPctSummary = topBottleneck
    ? `${Math.max(0, round2(100 - topBottleneck.utilizationPct))}% headroom on ${topBottleneck.label}`
    : 'Connect provider APIs & run a refresh to measure remaining capacity.'

  return {
    headline: remainingPctSummary,
    estimatedAdditionalRestaurants,
    mostLikelyBottleneck: topBottleneck,
    recommendedUpgradeTiming,
    dbGrowthMbPerDay,
    requestsPerActiveRestaurantPerDay: reqPerActiveRestaurantPerDay,
    avgEmailsPerRestaurantPerMonth,
    avgMediaMbPerRestaurant,
    rows,
    assumptions: [
      'All per-restaurant averages divide current measured usage by the number of active restaurant accounts.',
      'Additional-restaurant capacity is an estimate assuming new restaurants match the current average consumption profile.',
      'Database growth rate is calculated linearly between the oldest and newest stored R2 daily snapshots.',
      'Zero values are never invented for missing provider API metrics.',
    ],
    limitations: [
      bottlenecks.length === 0 ? 'No limit percentages could be computed yet (missing live provider tokens or zero active refresh).' : `Evaluated across ${bottlenecks.length} measured limit${bottlenecks.length === 1 ? '' : 's'}.`,
      ...(raw.neonCuHoursMonth === null ? ['Neon CU-hours headroom is unavailable on the Free plan via API v2.'] : []),
      ...(raw.workersDailyRequests === null ? ['Cloudflare Workers request headroom requires CLOUDFLARE_API_TOKEN.'] : []),
    ],
  }
}

export type BottleneckServiceKey = ServiceKey
