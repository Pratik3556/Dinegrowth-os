import { formatBytes, formatCompactNumber, formatUsd, round2 } from './utils'
import type {
  CostSummary,
  FxRateCache,
  InfraConfig,
  InfraSnapshot,
  PlatformMeasuredStats,
  ServiceCostBreakdown,
} from './types'

export function calculateInfrastructureCosts(input: {
  config: InfraConfig
  fx: FxRateCache
  raw: InfraSnapshot['rawUsage']
  platform: PlatformMeasuredStats | null
}): CostSummary {
  const { config, fx, raw, platform } = input
  const rate =
    fx.rate !== null
      ? fx.rate
      : config.manualUsdToInr && config.manualUsdToInr > 0
        ? config.manualUsdToInr
        : null

  const toInr = (usd: number | null): number | null => {
    if (usd === null || rate === null) return null
    return Math.round(usd * rate)
  }

  const services: ServiceCostBreakdown[] = []

  // 1) Cloudflare Workers
  if (config.plans.workersPlan === 'free') {
    const remaining =
      raw.workersDailyRequests !== null
        ? `${formatCompactNumber(Math.max(0, config.pricing.workersFreeDailyRequests - raw.workersDailyRequests))} req/day left`
        : `${formatCompactNumber(config.pricing.workersFreeDailyRequests)} req/day cap (usage unavailable)`
    services.push({
      service: 'cloudflare_workers',
      name: 'Cloudflare Workers',
      planLabel: 'Workers Free',
      monthlyUsd: 0,
      monthlyInr: rate !== null ? 0 : null,
      freeAllowanceRemaining: remaining,
      calculationNote: 'Free plan base fee is $0/month (100k req/day cap).',
      isEstimated: false,
      available: true,
    })
  } else if (raw.workersMonthlyRequests !== null) {
    const reqOverage = Math.max(0, raw.workersMonthlyRequests - config.pricing.workersPaidIncludedRequests)
    const cpuOverage =
      raw.workersMonthlyCpuMs !== null
        ? Math.max(0, raw.workersMonthlyCpuMs - config.pricing.workersPaidIncludedCpuMs)
        : 0
    const usd = round2(
      config.pricing.workersPaidBaseUsd +
        (reqOverage / 1_000_000) * config.pricing.workersOveragePerMillionReqUsd +
        (cpuOverage / 1_000_000) * config.pricing.workersOveragePerMillionCpuMsUsd,
    )
    const remReq = Math.max(0, config.pricing.workersPaidIncludedRequests - raw.workersMonthlyRequests)
    services.push({
      service: 'cloudflare_workers',
      name: 'Cloudflare Workers',
      planLabel: 'Workers Paid',
      monthlyUsd: usd,
      monthlyInr: toInr(usd),
      freeAllowanceRemaining: `${formatCompactNumber(remReq)} req left in base`,
      calculationNote: `Base ${formatUsd(config.pricing.workersPaidBaseUsd)} + overages (MTD measured).`,
      isEstimated: true,
      available: true,
    })
  } else {
    services.push({
      service: 'cloudflare_workers',
      name: 'Cloudflare Workers',
      planLabel: 'Workers Paid',
      monthlyUsd: null,
      monthlyInr: null,
      freeAllowanceRemaining: 'Unavailable',
      calculationNote: 'Requires CLOUDFLARE_API_TOKEN to measure MTD usage.',
      isEstimated: true,
      available: false,
    })
  }

  // 2) Neon PostgreSQL
  if (config.plans.neonPlan === 'free') {
    const storageLeft =
      raw.neonStorageBytes !== null
        ? formatBytes(Math.max(0, config.pricing.neonFreeStorageGb * 1024 ** 3 - raw.neonStorageBytes))
        : `${config.pricing.neonFreeStorageGb} GB cap (size unavailable)`
    const cuLeft =
      raw.neonCuHoursMonth !== null
        ? `${round2(Math.max(0, config.pricing.neonFreeCuHours - raw.neonCuHoursMonth))} CU-hr`
        : `${config.pricing.neonFreeCuHours} CU-hr (API unavailable on Free)`
    services.push({
      service: 'neon_postgres',
      name: 'Neon PostgreSQL',
      planLabel: 'Neon Free',
      monthlyUsd: 0,
      monthlyInr: rate !== null ? 0 : null,
      freeAllowanceRemaining: `${storageLeft} storage · ${cuLeft}`,
      calculationNote: 'Free plan base fee is $0/month (suspends at cap).',
      isEstimated: false,
      available: true,
    })
  } else if (raw.neonCuHoursMonth !== null || raw.neonStorageBytes !== null) {
    const cuRate =
      config.plans.neonPlan === 'scale'
        ? config.pricing.neonScaleCuHourUsd
        : config.pricing.neonLaunchCuHourUsd
    const cuUsd = (raw.neonCuHoursMonth ?? 0) * cuRate
    const storageGb = (raw.neonStorageBytes ?? 0) / 1024 ** 3
    const storageUsd = storageGb * config.pricing.neonStorageGbMonthUsd
    const egressGb = (raw.neonEgressBytesMonth ?? 0) / 1024 ** 3
    const egressOver =
      config.plans.neonPlan === 'launch'
        ? Math.max(0, egressGb - config.pricing.neonLaunchIncludedEgressGb)
        : 0
    const egressUsd = egressOver * config.pricing.neonOverageEgressGbUsd
    const usd = round2(cuUsd + storageUsd + egressUsd)
    services.push({
      service: 'neon_postgres',
      name: 'Neon PostgreSQL',
      planLabel: config.plans.neonPlan === 'scale' ? 'Neon Scale' : 'Neon Launch',
      monthlyUsd: usd,
      monthlyInr: toInr(usd),
      freeAllowanceRemaining:
        config.plans.neonPlan === 'launch'
          ? `${round2(Math.max(0, config.pricing.neonLaunchIncludedEgressGb - egressGb))} GB egress included`
          : 'Usage-based billing',
      calculationNote: `Computed from measured CU-hr, storage & egress (MTD).`,
      isEstimated: true,
      available: true,
    })
  } else {
    services.push({
      service: 'neon_postgres',
      name: 'Neon PostgreSQL',
      planLabel: config.plans.neonPlan === 'scale' ? 'Neon Scale' : 'Neon Launch',
      monthlyUsd: null,
      monthlyInr: null,
      freeAllowanceRemaining: 'Unavailable',
      calculationNote: 'Requires NEON_API_KEY + NEON_PROJECT_ID for usage billing.',
      isEstimated: true,
      available: false,
    })
  }

  // 3) Neon Realtime (Beta)
  services.push({
    service: 'neon_realtime',
    name: 'Neon Realtime',
    planLabel: 'Beta (included)',
    monthlyUsd: 0,
    monthlyInr: rate !== null ? 0 : null,
    freeAllowanceRemaining: 'No separate base fee during beta',
    calculationNote: 'Uses standard Neon project compute/egress allowances.',
    isEstimated: false,
    available: true,
  })

  // 4) Cloudflare R2
  if (
    raw.r2StorageBytes !== null ||
    raw.r2ClassAOpsMonth !== null ||
    raw.r2ClassBOpsMonth !== null
  ) {
    const storageGb = (raw.r2StorageBytes ?? 0) / 1024 ** 3
    const storageOver = Math.max(0, storageGb - config.pricing.r2FreeStorageGb)
    const aOver = Math.max(0, (raw.r2ClassAOpsMonth ?? 0) - config.pricing.r2FreeClassAOps)
    const bOver = Math.max(0, (raw.r2ClassBOpsMonth ?? 0) - config.pricing.r2FreeClassBOps)
    const usd = round2(
      storageOver * config.pricing.r2StorageGbMonthUsd +
        (aOver / 1_000_000) * config.pricing.r2ClassAPerMillionUsd +
        (bOver / 1_000_000) * config.pricing.r2ClassBPerMillionUsd,
    )
    const storageLeft = formatBytes(
      Math.max(0, config.pricing.r2FreeStorageGb * 1024 ** 3 - (raw.r2StorageBytes ?? 0)),
    )
    const aLeft = formatCompactNumber(Math.max(0, config.pricing.r2FreeClassAOps - (raw.r2ClassAOpsMonth ?? 0)))
    services.push({
      service: 'cloudflare_r2',
      name: 'Cloudflare R2',
      planLabel: config.plans.r2Plan === 'standard' ? 'R2 Standard' : 'R2 Free Allowance',
      monthlyUsd: usd,
      monthlyInr: toInr(usd),
      freeAllowanceRemaining: `${storageLeft} · ${aLeft} Class A ops`,
      calculationNote: `Free: ${config.pricing.r2FreeStorageGb} GB, 1M Class A, 10M Class B/mo.`,
      isEstimated: usd > 0,
      available: true,
    })
  } else {
    services.push({
      service: 'cloudflare_r2',
      name: 'Cloudflare R2',
      planLabel: config.plans.r2Plan === 'standard' ? 'R2 Standard' : 'R2 Free Allowance',
      monthlyUsd: config.plans.r2Plan === 'free' ? 0 : null,
      monthlyInr: config.plans.r2Plan === 'free' && rate !== null ? 0 : null,
      freeAllowanceRemaining: `${config.pricing.r2FreeStorageGb} GB / 1M A / 10M B (usage unavailable)`,
      calculationNote: 'Add CLOUDFLARE_API_TOKEN for measured R2 usage & overage math.',
      isEstimated: false,
      available: config.plans.r2Plan === 'free',
    })
  }

  // 5) Brevo
  const brevoRemToday =
    raw.brevoSentToday !== null ? Math.max(0, config.plans.brevoDailyLimit - raw.brevoSentToday) : null
  services.push({
    service: 'brevo',
    name: 'Brevo Email',
    planLabel: config.plans.brevoPlan === 'paid' ? 'Brevo Paid' : 'Brevo Free',
    monthlyUsd: config.plans.brevoPlan === 'free' ? 0 : null,
    monthlyInr: config.plans.brevoPlan === 'free' && rate !== null ? 0 : null,
    freeAllowanceRemaining:
      brevoRemToday !== null
        ? `${brevoRemToday} / ${config.plans.brevoDailyLimit} emails left today`
        : `${config.plans.brevoDailyLimit}/day cap`,
    calculationNote:
      config.plans.brevoPlan === 'free'
        ? 'Free forever up to 300 emails/day.'
        : 'Paid Brevo plan invoice is managed in Brevo billing (not exposed via API).',
    isEstimated: false,
    available: config.plans.brevoPlan === 'free',
  })

  // 6) Google Sheets Archive
  services.push({
    service: 'google_sheets',
    name: 'Google Sheets Archive',
    planLabel: 'Free',
    monthlyUsd: 0,
    monthlyInr: rate !== null ? 0 : null,
    freeAllowanceRemaining: 'Google Apps Script free quota',
    calculationNote: 'Zero extra cost.',
    isEstimated: false,
    available: true,
  })

  // 7) Scheduled Jobs
  services.push({
    service: 'scheduled_jobs',
    name: 'Scheduled Jobs',
    planLabel: config.plans.cronJobPlan === 'sustaining' ? 'cron-job.org Sustaining' : 'cron-job.org Free',
    monthlyUsd: config.plans.cronJobPlan === 'free' ? 0 : null,
    monthlyInr: config.plans.cronJobPlan === 'free' && rate !== null ? 0 : null,
    freeAllowanceRemaining:
      config.plans.cronJobPlan === 'free' ? '100 API calls/day' : '5,000 API calls/day',
    calculationNote: 'Free service + built-in Cloudflare Cron Triggers.',
    isEstimated: false,
    available: config.plans.cronJobPlan === 'free',
  })

  // 8) Cloudflare Zero Trust
  services.push({
    service: 'cloudflare_zero_trust',
    name: 'Cloudflare Zero Trust',
    planLabel: 'Free (up to 50 users)',
    monthlyUsd: 0,
    monthlyInr: rate !== null ? 0 : null,
    freeAllowanceRemaining: 'Free Access tier',
    calculationNote: 'No cost for agency team seats.',
    isEstimated: false,
    available: true,
  })

  const availableCosts = services.filter((s) => s.available && s.monthlyUsd !== null)
  const incompleteServices = services.filter((s) => !s.available).map((s) => s.name)
  const totalMonthlyUsd =
    availableCosts.length > 0
      ? round2(availableCosts.reduce((s, item) => s + (item.monthlyUsd ?? 0), 0))
      : null
  const totalMonthlyInr = toInr(totalMonthlyUsd)

  const mrr = platform?.mrrInr ?? null
  const activeCount = platform?.activeRestaurants ?? 0
  const costPerActiveRestaurantInr =
    totalMonthlyInr !== null && activeCount > 0 ? Math.round(totalMonthlyInr / activeCount) : null
  const revenueRemainingInr =
    mrr !== null && totalMonthlyInr !== null ? Math.round(mrr - totalMonthlyInr) : null

  return {
    fx,
    effectiveRate: rate,
    totalMonthlyUsd,
    totalMonthlyInr,
    costPerActiveRestaurantInr,
    monthlySubscriptionRevenueInr: mrr,
    revenueRemainingInr,
    services,
    incompleteServices,
    note:
      rate === null
        ? 'Live USD → INR FX API unreachable and no manual override is set. INR totals show Unavailable.'
        : incompleteServices.length > 0
          ? `Partial estimate: ${incompleteServices.join(', ')} usage metrics unavailable.`
          : 'Estimated from measured usage × configurable pricing rules and live USD → INR rate.',
  }
}
