import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getAgencyAdmin } from '@/lib/agency/auth'
import { calculateCapacityOverview } from '@/lib/agency/infrastructure/capacity'
import { calculateInfrastructureCosts } from '@/lib/agency/infrastructure/costs'
import {
  readDailyRollups,
  readInfraConfig,
  readInfraSnapshot,
  writeInfraConfig,
  writeInfraSnapshot,
} from '@/lib/agency/infrastructure/store'
import { classifyUtilization } from '@/lib/agency/infrastructure/utils'

const configSchema = z.object({
  plans: z.object({
    workersPlan: z.enum(['free', 'paid']),
    neonPlan: z.enum(['free', 'launch', 'scale']),
    r2Plan: z.enum(['free', 'standard']),
    brevoPlan: z.enum(['free', 'paid']),
    brevoDailyLimit: z.number().int().min(10).max(1_000_000),
    cronJobPlan: z.enum(['free', 'sustaining']),
  }),
  pricing: z.object({
    workersPaidBaseUsd: z.number().min(0).max(1000),
    workersPaidIncludedRequests: z.number().int().min(1),
    workersOveragePerMillionReqUsd: z.number().min(0).max(100),
    workersPaidIncludedCpuMs: z.number().int().min(1),
    workersOveragePerMillionCpuMsUsd: z.number().min(0).max(100),
    workersFreeDailyRequests: z.number().int().min(1),
    neonFreeStorageGb: z.number().min(0.1).max(100),
    neonFreeCuHours: z.number().min(1).max(10_000),
    neonFreeEgressGb: z.number().min(1).max(10_000),
    neonLaunchCuHourUsd: z.number().min(0).max(10),
    neonScaleCuHourUsd: z.number().min(0).max(10),
    neonStorageGbMonthUsd: z.number().min(0).max(10),
    neonLaunchIncludedEgressGb: z.number().min(0).max(10_000),
    neonOverageEgressGbUsd: z.number().min(0).max(10),
    r2FreeStorageGb: z.number().min(1).max(1000),
    r2FreeClassAOps: z.number().int().min(1),
    r2FreeClassBOps: z.number().int().min(1),
    r2StorageGbMonthUsd: z.number().min(0).max(10),
    r2ClassAPerMillionUsd: z.number().min(0).max(100),
    r2ClassBPerMillionUsd: z.number().min(0).max(100),
  }),
  thresholds: z.object({
    warningPct: z.number().int().min(10).max(95),
    criticalPct: z.number().int().min(20).max(100),
    refreshCooldownSeconds: z.number().int().min(60).max(3600),
    alertEmailCooldownHours: z.number().int().min(1).max(72),
  }),
  manualUsdToInr: z.number().min(10).max(500).nullable(),
  alertRecipients: z.array(z.string().trim().email()).max(5),
})

export async function PATCH(request: Request) {
  const admin = await getAgencyAdmin()
  if (!admin) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 })

  const parsed = configSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid configuration.' },
      { status: 400 },
    )
  }
  if (parsed.data.thresholds.warningPct >= parsed.data.thresholds.criticalPct) {
    return NextResponse.json(
      { ok: false, error: 'Warning threshold must be lower than Critical threshold.' },
      { status: 400 },
    )
  }

  const nextConfig = { ...parsed.data, updatedAt: new Date().toISOString() }
  const storage = await writeInfraConfig(nextConfig)
  if (storage === 'skipped') {
    return NextResponse.json(
      { ok: false, error: 'Cloudflare R2 binding (MEDIA_BUCKET) is unavailable for storing configuration.' },
      { status: 503 },
    )
  }

  // Recompute cached cost/capacity/thresholds without waking Neon!
  const [snapshot, rollups] = await Promise.all([readInfraSnapshot(), readDailyRollups()])
  if (snapshot) {
    const updatedServices = snapshot.services.map((svc) => ({
      ...svc,
      usageBars: svc.usageBars.map((bar) => ({
        ...bar,
        level: classifyUtilization(bar.pct, nextConfig.thresholds),
      })),
    }))
    const updatedCost = calculateInfrastructureCosts({
      config: nextConfig,
      fx: snapshot.fx,
      raw: snapshot.rawUsage,
      platform: snapshot.platform,
    })
    const updatedCapacity = calculateCapacityOverview({
      config: nextConfig,
      platform: snapshot.platform,
      raw: snapshot.rawUsage,
      rollups,
    })
    await writeInfraSnapshot({
      ...snapshot,
      services: updatedServices,
      cost: updatedCost,
      capacity: updatedCapacity,
    })
  }

  const saved = await readInfraConfig()
  return NextResponse.json({ ok: true, config: saved })
}
