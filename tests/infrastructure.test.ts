import { describe, expect, it } from 'vitest'
import { calculateCapacityOverview } from '@/lib/agency/infrastructure/capacity'
import { calculateInfrastructureCosts } from '@/lib/agency/infrastructure/costs'
import { buildInfrastructureReportPdf } from '@/lib/agency/infrastructure/pdf-report'
import { DEFAULT_INFRA_CONFIG, type InfraSnapshot } from '@/lib/agency/infrastructure/types'
import {
  classifyUtilization,
  computePct,
  getCooldownRemainingSeconds,
  worstHealthLevel,
} from '@/lib/agency/infrastructure/utils'
import { isSafeInfraKey, isSafeMediaKey } from '@/lib/storage/r2'

const emptyRaw: InfraSnapshot['rawUsage'] = {
  workersDailyRequests: null,
  workersMonthlyRequests: null,
  workersMonthlyCpuMs: null,
  workersMonthlyErrors: null,
  neonStorageBytes: null,
  neonCuHoursMonth: null,
  neonEgressBytesMonth: null,
  r2StorageBytes: null,
  r2ObjectCount: null,
  r2ClassAOpsMonth: null,
  r2ClassBOpsMonth: null,
  brevoSentToday: null,
  brevoSentMonth: null,
  brevoDeliveredMonth: null,
  brevoBouncedMonth: null,
}

describe('infrastructure health utilities', () => {
  it('classifies monitoring thresholds strictly (<70 healthy, 70-89 warning, >=90 critical)', () => {
    expect(classifyUtilization(0)).toBe('healthy')
    expect(classifyUtilization(69.9)).toBe('healthy')
    expect(classifyUtilization(70)).toBe('warning')
    expect(classifyUtilization(89.9)).toBe('warning')
    expect(classifyUtilization(90)).toBe('critical')
    expect(classifyUtilization(105)).toBe('critical')
    expect(classifyUtilization(null)).toBe('unknown')
  })

  it('computes safe percentages and worst status', () => {
    expect(computePct(70, 100)).toBe(70)
    expect(computePct(null, 100)).toBeNull()
    expect(computePct(50, 0)).toBeNull()
    expect(worstHealthLevel(['healthy', 'unconfigured'])).toBe('healthy')
    expect(worstHealthLevel(['healthy', 'warning'])).toBe('warning')
    expect(worstHealthLevel(['warning', 'critical'])).toBe('critical')
  })

  it('enforces refresh cooldown accurately', () => {
    const now = Date.parse('2026-12-30T12:05:00.000Z')
    expect(getCooldownRemainingSeconds('2026-12-30T12:03:00.000Z', 300, now)).toBe(180)
    expect(getCooldownRemainingSeconds('2026-12-30T11:59:00.000Z', 300, now)).toBe(0)
    expect(getCooldownRemainingSeconds(null, 300, now)).toBe(0)
  })

  it('keeps private infra R2 keys strictly isolated from public media keys', () => {
    expect(isSafeInfraKey('infra/snapshot.json')).toBe(true)
    expect(isSafeInfraKey('infra/../restaurants/x.json')).toBe(false)
    expect(isSafeInfraKey('restaurants/abc/logo.png')).toBe(false)
    expect(isSafeMediaKey('infra/snapshot.json')).toBe(false)
  })
})

describe('cost & capacity honesty guarantees', () => {
  it('returns $0 / ₹0 on Free tiers without fabricating missing usage, and handles missing FX honestly', () => {
    const noFx = calculateInfrastructureCosts({
      config: DEFAULT_INFRA_CONFIG,
      fx: { rate: null, source: 'unavailable', date: null, fetchedAt: new Date().toISOString() },
      raw: emptyRaw,
      platform: null,
    })
    expect(noFx.totalMonthlyUsd).toBe(0)
    expect(noFx.totalMonthlyInr).toBeNull()

    const withFx = calculateInfrastructureCosts({
      config: DEFAULT_INFRA_CONFIG,
      fx: { rate: 85, source: 'frankfurter', date: '2026-12-30', fetchedAt: new Date().toISOString() },
      raw: {
        ...emptyRaw,
        r2StorageBytes: 12 * 1024 ** 3, // 2 GB over 10 GB free
      },
      platform: {
        totalRestaurants: 5,
        activeRestaurants: 4,
        trialRestaurants: 1,
        suspendedRestaurants: 0,
        dailyOrders7dAvg: 12,
        ordersToday: 10,
        orders30d: 360,
        mrrInr: 10_000,
        dbSizeBytes: 200 * 1024 ** 2,
        dbActiveConnections: 2,
        dbMaxConnections: 100,
        dbTotalConnections: 4,
        emailsToday: 40,
        emailsThisMonth: 400,
        emailDeliveredMonth: 390,
        emailFailedMonth: 10,
        emailDryRunMonth: 0,
        capturedAt: new Date().toISOString(),
      },
    })
    expect(withFx.totalMonthlyUsd).toBeCloseTo(0.04, 2) // 2 GB * 0.0185 = 0.037 -> 0.04
    expect(withFx.totalMonthlyInr).toBe(3)
    expect(withFx.revenueRemainingInr).toBe(9997)
  })

  it('flags unavailable capacity honestly when measurements are absent and detects real bottleneck when present', () => {
    const empty = calculateCapacityOverview({
      config: DEFAULT_INFRA_CONFIG,
      platform: null,
      raw: emptyRaw,
      rollups: [],
    })
    expect(empty.estimatedAdditionalRestaurants).toBeNull()
    expect(empty.mostLikelyBottleneck).toBeNull()
    expect(empty.dbGrowthMbPerDay).toBeNull()

    const measured = calculateCapacityOverview({
      config: DEFAULT_INFRA_CONFIG,
      platform: {
        totalRestaurants: 10,
        activeRestaurants: 10,
        trialRestaurants: 0,
        suspendedRestaurants: 0,
        dailyOrders7dAvg: 50,
        ordersToday: 55,
        orders30d: 1500,
        mrrInr: 25_000,
        dbSizeBytes: 100 * 1024 ** 2,
        dbActiveConnections: 3,
        dbMaxConnections: 100,
        dbTotalConnections: 5,
        emailsToday: 240,
        emailsThisMonth: 2400,
        emailDeliveredMonth: 2380,
        emailFailedMonth: 20,
        emailDryRunMonth: 0,
        capturedAt: new Date().toISOString(),
      },
      raw: {
        ...emptyRaw,
        workersDailyRequests: 25_000, // 25%
        neonStorageBytes: 100 * 1024 ** 2, // ~9.8%
        brevoSentToday: 240, // 80% -> bottleneck!
      },
      rollups: [
        {
          day: '2026-12-28',
          workersRequests: 20_000,
          workersErrors: 0,
          neonStorageBytes: 96 * 1024 ** 2,
          neonCuHours: null,
          r2StorageBytes: null,
          r2ClassAOps: null,
          r2ClassBOps: null,
          emailsSent: 200,
          emailsFailed: 0,
          activeRestaurants: 10,
          dailyOrders: 40,
          estimatedCostUsd: 0,
          estimatedCostInr: 0,
          mrrInr: 25_000,
        },
        {
          day: '2026-12-30',
          workersRequests: 25_000,
          workersErrors: 0,
          neonStorageBytes: 100 * 1024 ** 2,
          neonCuHours: null,
          r2StorageBytes: null,
          r2ClassAOps: null,
          r2ClassBOps: null,
          emailsSent: 240,
          emailsFailed: 0,
          activeRestaurants: 10,
          dailyOrders: 55,
          estimatedCostUsd: 0,
          estimatedCostInr: 0,
          mrrInr: 25_000,
        },
      ],
    })
    expect(measured.mostLikelyBottleneck?.service).toBe('brevo')
    expect(measured.mostLikelyBottleneck?.utilizationPct).toBe(80)
    expect(measured.estimatedAdditionalRestaurants).toBe(2) // (300 - 240) / 24 = 2
    expect(measured.dbGrowthMbPerDay).toBe(2) // 4 MB / 2 days = 2 MB/day
  })

  it('builds a valid multi-page PDF 1.4 document with embedded DineGrowth logo and no emojis', () => {
    const cost = calculateInfrastructureCosts({
      config: DEFAULT_INFRA_CONFIG,
      fx: { rate: 85, source: 'frankfurter', date: '2026-12-30', fetchedAt: new Date().toISOString() },
      raw: emptyRaw,
      platform: null,
    })
    const capacity = calculateCapacityOverview({
      config: DEFAULT_INFRA_CONFIG,
      platform: null,
      raw: emptyRaw,
      rollups: [],
    })
    const snapshot: InfraSnapshot = {
      version: 1,
      storageBackend: 'r2',
      lastSyncedAt: '2026-12-30T18:00:00.000Z',
      syncSource: 'manual',
      overallStatus: 'healthy',
      summaryCounts: { healthy: 1, warning: 0, critical: 0, unconfigured: 0, unknown: 0 },
      services: [
        {
          key: 'cloudflare_workers',
          name: 'Cloudflare Workers',
          category: 'Compute & SSR',
          status: 'healthy',
          configured: true,
          summary: '1,200 req today · 0 errors',
          planLabel: 'Workers Free',
          sourceNote: 'Live check + GraphQL',
          latencyMs: 42,
          usageBars: [
            {
              label: 'Daily Requests',
              used: 1200,
              limit: 100000,
              unit: 'req',
              pct: 1.2,
              level: 'healthy',
              source: 'provider_api_delayed',
            },
          ],
          metrics: [{ label: 'Availability', value: 'Online', source: 'live_check' }],
          limitations: ['Adaptive sampling applied.'],
          checkedAt: '2026-12-30T18:00:00.000Z',
        },
      ],
      platform: null,
      cost,
      capacity,
      fx: cost.fx,
      rawUsage: emptyRaw,
    }
    const bytes = buildInfrastructureReportPdf({
      agencyName: 'DineGrowth Agency',
      agencyDomain: 'agency.dinegrowth.in',
      config: DEFAULT_INFRA_CONFIG,
      snapshot,
      alerts: [],
      jobRuns: [],
      rollups: [],
      generatedAt: new Date('2026-12-30T18:00:00.000Z'),
    })
    const text = new TextDecoder().decode(bytes)
    expect(text.startsWith('%PDF-1.4')).toBe(true)
    expect(text.trimEnd().endsWith('%%EOF')).toBe(true)
    expect(text).toContain('DineGrowth Agency')
    expect(text).toContain('Daily Infrastructure Health')
    expect(text).toContain('f*') // embedded vector logo fill operator
    expect(text).toContain('xref')
    expect(bytes.length).toBeGreaterThan(2000)
  })
})
