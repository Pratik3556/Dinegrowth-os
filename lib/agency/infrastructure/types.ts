export type HealthLevel = 'healthy' | 'warning' | 'critical' | 'unknown' | 'unconfigured'

export type DataSourceKind =
  | 'live_check'
  | 'provider_api_delayed'
  | 'internal_log'
  | 'estimated'
  | 'unavailable'

export type ServiceKey =
  | 'cloudflare_workers'
  | 'neon_postgres'
  | 'neon_realtime'
  | 'cloudflare_r2'
  | 'brevo'
  | 'google_sheets'
  | 'scheduled_jobs'
  | 'cloudflare_zero_trust'

export type ThresholdConfig = {
  warningPct: number // default 70
  criticalPct: number // default 90
  refreshCooldownSeconds: number // default 300 (5 min)
  alertEmailCooldownHours: number // default 6
}

export type PlanConfig = {
  workersPlan: 'free' | 'paid'
  neonPlan: 'free' | 'launch' | 'scale'
  r2Plan: 'free' | 'standard'
  brevoPlan: 'free' | 'paid'
  brevoDailyLimit: number // 300 on Free
  cronJobPlan: 'free' | 'sustaining'
}

export type PricingRulesUsd = {
  workersPaidBaseUsd: number // 5
  workersPaidIncludedRequests: number // 10_000_000
  workersOveragePerMillionReqUsd: number // 0.3
  workersPaidIncludedCpuMs: number // 30_000_000
  workersOveragePerMillionCpuMsUsd: number // 0.02
  workersFreeDailyRequests: number // 100_000

  neonFreeStorageGb: number // 1 (configurable if on legacy 0.5 GB)
  neonFreeCuHours: number // 100
  neonFreeEgressGb: number // 5
  neonLaunchCuHourUsd: number // 0.106
  neonScaleCuHourUsd: number // 0.222
  neonStorageGbMonthUsd: number // 0.35
  neonLaunchIncludedEgressGb: number // 500
  neonOverageEgressGbUsd: number // 0.09

  r2FreeStorageGb: number // 10
  r2FreeClassAOps: number // 1_000_000
  r2FreeClassBOps: number // 10_000_000
  r2StorageGbMonthUsd: number // 0.0185 (2027 standard rate; editable)
  r2ClassAPerMillionUsd: number // 4.5
  r2ClassBPerMillionUsd: number // 0.36
}

export type InfraConfig = {
  plans: PlanConfig
  pricing: PricingRulesUsd
  thresholds: ThresholdConfig
  manualUsdToInr: number | null // optional override when FX API unreachable
  alertRecipients: string[] // defaults to agency supportEmail / CF allowed emails
  updatedAt: string | null
}

export const DEFAULT_INFRA_CONFIG: InfraConfig = {
  plans: {
    workersPlan: 'free',
    neonPlan: 'free',
    r2Plan: 'free',
    brevoPlan: 'free',
    brevoDailyLimit: 300,
    cronJobPlan: 'free',
  },
  pricing: {
    workersPaidBaseUsd: 5,
    workersPaidIncludedRequests: 10_000_000,
    workersOveragePerMillionReqUsd: 0.3,
    workersPaidIncludedCpuMs: 30_000_000,
    workersOveragePerMillionCpuMsUsd: 0.02,
    workersFreeDailyRequests: 100_000,

    neonFreeStorageGb: 1,
    neonFreeCuHours: 100,
    neonFreeEgressGb: 5,
    neonLaunchCuHourUsd: 0.106,
    neonScaleCuHourUsd: 0.222,
    neonStorageGbMonthUsd: 0.35,
    neonLaunchIncludedEgressGb: 500,
    neonOverageEgressGbUsd: 0.09,

    r2FreeStorageGb: 10,
    r2FreeClassAOps: 1_000_000,
    r2FreeClassBOps: 10_000_000,
    r2StorageGbMonthUsd: 0.0185,
    r2ClassAPerMillionUsd: 4.5,
    r2ClassBPerMillionUsd: 0.36,
  },
  thresholds: {
    warningPct: 70,
    criticalPct: 90,
    refreshCooldownSeconds: 300,
    alertEmailCooldownHours: 6,
  },
  manualUsdToInr: null,
  alertRecipients: [],
  updatedAt: null,
}

export type MetricEntry = {
  label: string
  value: string
  rawValue?: number | null
  unit?: string
  source: DataSourceKind
  note?: string
}

export type UsageBar = {
  label: string
  used: number | null
  limit: number | null
  unit: string
  pct: number | null
  level: HealthLevel
  source: DataSourceKind
  note?: string
}

export type ServiceReport = {
  key: ServiceKey
  name: string
  category: string
  status: HealthLevel
  configured: boolean
  summary: string
  planLabel: string
  sourceNote: string
  latencyMs: number | null
  usageBars: UsageBar[]
  metrics: MetricEntry[]
  limitations: string[]
  error?: string | null
  checkedAt: string
}

export type FxRateCache = {
  rate: number | null
  source: 'frankfurter' | 'open_er_api' | 'manual_override' | 'unavailable'
  date: string | null
  fetchedAt: string
}

export type JobRunRecord = {
  id: string
  jobKey: 'cron_reminders' | 'cron_digest' | 'sheet_archive' | 'infra_collect'
  status: 'ok' | 'failed' | 'skipped'
  durationMs: number
  summary?: Record<string, number | string | boolean | null>
  error?: string | null
  ranAt: string
}

export type RealtimeTelemetryBucket = {
  bucket: string // YYYY-MM-DDTHH UTC
  failed: number
  reconnected: number
  fallbackPolls: number
}

export type InfraAlertItem = {
  id: string
  dedupeKey: string
  service: ServiceKey
  severity: 'warning' | 'critical'
  title: string
  message: string
  metricPct: number | null
  status: 'active' | 'acknowledged' | 'resolved'
  createdAt: string
  updatedAt: string
  lastEmailedAt: string | null
  resolvedAt: string | null
}

export type PlatformMeasuredStats = {
  totalRestaurants: number
  activeRestaurants: number
  trialRestaurants: number
  suspendedRestaurants: number
  dailyOrders7dAvg: number | null
  ordersToday: number | null
  orders30d: number | null
  mrrInr: number | null
  dbSizeBytes: number | null
  dbActiveConnections: number | null
  dbMaxConnections: number | null
  dbTotalConnections: number | null
  emailsToday: number | null
  emailsThisMonth: number | null
  emailDeliveredMonth: number | null
  emailFailedMonth: number | null
  emailDryRunMonth: number | null
  capturedAt: string
}

export type ServiceCostBreakdown = {
  service: ServiceKey
  name: string
  planLabel: string
  monthlyUsd: number | null
  monthlyInr: number | null
  freeAllowanceRemaining: string
  calculationNote: string
  isEstimated: boolean
  available: boolean
}

export type CostSummary = {
  fx: FxRateCache
  effectiveRate: number | null
  totalMonthlyUsd: number | null
  totalMonthlyInr: number | null
  costPerActiveRestaurantInr: number | null
  monthlySubscriptionRevenueInr: number | null
  revenueRemainingInr: number | null
  services: ServiceCostBreakdown[]
  incompleteServices: string[]
  note: string
}

export type CapacityMetricRow = {
  label: string
  value: string
  source: DataSourceKind
  note?: string
}

export type CapacityBottleneck = {
  service: ServiceKey
  label: string
  utilizationPct: number
  estimatedAdditionalRestaurants: number | null
  upgradeAction: string
}

export type CapacitySummary = {
  headline: string
  estimatedAdditionalRestaurants: number | null
  mostLikelyBottleneck: CapacityBottleneck | null
  recommendedUpgradeTiming: string
  dbGrowthMbPerDay: number | null
  requestsPerActiveRestaurantPerDay: number | null
  avgEmailsPerRestaurantPerMonth: number | null
  avgMediaMbPerRestaurant: number | null
  rows: CapacityMetricRow[]
  assumptions: string[]
  limitations: string[]
}

export type DailyRollup = {
  day: string // YYYY-MM-DD (IST)
  workersRequests: number | null
  workersErrors: number | null
  neonStorageBytes: number | null
  neonCuHours: number | null
  r2StorageBytes: number | null
  r2ClassAOps: number | null
  r2ClassBOps: number | null
  emailsSent: number | null
  emailsFailed: number | null
  activeRestaurants: number | null
  dailyOrders: number | null
  estimatedCostUsd: number | null
  estimatedCostInr: number | null
  mrrInr: number | null
}

export type InfraSnapshot = {
  version: 1
  storageBackend: 'r2' | 'local' | 'unconfigured'
  lastSyncedAt: string
  syncSource: 'manual' | 'cron_piggyback' | 'initial'
  overallStatus: HealthLevel
  summaryCounts: {
    healthy: number
    warning: number
    critical: number
    unconfigured: number
    unknown: number
  }
  services: ServiceReport[]
  platform: PlatformMeasuredStats | null
  cost: CostSummary
  capacity: CapacitySummary
  fx: FxRateCache
  rawUsage: {
    workersDailyRequests: number | null
    workersMonthlyRequests: number | null
    workersMonthlyCpuMs: number | null
    workersMonthlyErrors: number | null
    neonStorageBytes: number | null
    neonCuHoursMonth: number | null
    neonEgressBytesMonth: number | null
    r2StorageBytes: number | null
    r2ObjectCount: number | null
    r2ClassAOpsMonth: number | null
    r2ClassBOpsMonth: number | null
    brevoSentToday: number | null
    brevoSentMonth: number | null
    brevoDeliveredMonth: number | null
    brevoBouncedMonth: number | null
  }
}

export type InfraDashboardPayload = {
  storageBackend: 'r2' | 'local' | 'unconfigured'
  config: InfraConfig
  snapshot: InfraSnapshot | null
  rollups: DailyRollup[]
  alerts: InfraAlertItem[]
  jobRuns: JobRunRecord[]
  realtimeBuckets: RealtimeTelemetryBucket[]
  cooldownRemainingSeconds: number
  neonWakeSafe: true
}
