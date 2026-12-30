import { getCfAccessConfig } from '@/lib/agency/cf-access'
import { r2IsConfigured } from '@/lib/storage/r2'
import { classifyUtilization, computePct, formatBytes, formatCompactNumber, startOfUtcDayIso, startOfUtcMonthIso } from '../utils'
import type { InfraConfig, ServiceReport, UsageBar } from '../types'

const CF_GRAPHQL = 'https://api.cloudflare.com/client/v4/graphql'
const CF_API = 'https://api.cloudflare.com/client/v4'

function getCfApiConfig() {
  const token = process.env.CLOUDFLARE_API_TOKEN?.trim() || ''
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID?.trim() || ''
  const scriptName = process.env.CF_WORKER_SCRIPT_NAME?.trim() || 'dinegrowth-os'
  const bucketName = process.env.CF_R2_BUCKET_NAME?.trim() || 'dinegrowth-media'
  return { token, accountId, scriptName, bucketName, configured: Boolean(token && accountId) }
}

async function queryCfGraphql<T>(token: string, query: string, variables: Record<string, unknown>): Promise<T> {
  const res = await fetch(CF_GRAPHQL, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${token}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({ query, variables }),
    signal: AbortSignal.timeout(10_000),
    cache: 'no-store',
  })
  if (!res.ok) {
    throw new Error(`Cloudflare GraphQL HTTP ${res.status}`)
  }
  const json = (await res.json()) as { data?: T; errors?: Array<{ message?: string }> }
  if (json.errors?.length) {
    throw new Error(json.errors[0]?.message ?? 'Cloudflare GraphQL error')
  }
  if (!json.data) {
    throw new Error('Cloudflare GraphQL returned empty data')
  }
  return json.data
}

export type CloudflareCollectedData = {
  workersReport: ServiceReport
  r2Report: ServiceReport
  zeroTrustReport: ServiceReport
  raw: {
    workersDailyRequests: number | null
    workersMonthlyRequests: number | null
    workersMonthlyCpuMs: number | null
    workersMonthlyErrors: number | null
    r2StorageBytes: number | null
    r2ObjectCount: number | null
    r2ClassAOpsMonth: number | null
    r2ClassBOpsMonth: number | null
  }
}

export async function collectCloudflareServices(
  config: InfraConfig,
  selfHealthLatencyMs: number | null,
  selfHealthOk: boolean,
): Promise<CloudflareCollectedData> {
  const checkedAt = new Date().toISOString()
  const cf = getCfApiConfig()
  const now = new Date()
  const dayStart = startOfUtcDayIso(now)
  const monthStart = startOfUtcMonthIso(now)
  const nowIso = now.toISOString()

  let workersDailyRequests: number | null = null
  let workersMonthlyRequests: number | null = null
  let workersMonthlyCpuMs: number | null = null
  let workersMonthlyErrors: number | null = null
  let cpuP50Ms: number | null = null
  let cpuP99Ms: number | null = null
  let wallP50Ms: number | null = null
  let wallP99Ms: number | null = null
  let workersError: string | null = null

  let r2StorageBytes: number | null = null
  let r2MetadataBytes: number | null = null
  let r2ObjectCount: number | null = null
  let r2ClassAOpsMonth: number | null = null
  let r2ClassBOpsMonth: number | null = null
  let r2Error: string | null = null

  const r2Bound = await r2IsConfigured()

  if (cf.configured) {
    // Workers metrics (daily + monthly in parallel)
    const workersQuery = `
      query WorkersStats($accountTag: String!, $scriptName: String!, $dayStart: Time!, $monthStart: Time!, $now: Time!) {
        viewer {
          accounts(filter: { accountTag: $accountTag }) {
            daily: workersInvocationsAdaptive(
              limit: 100
              filter: { scriptName: $scriptName, datetime_geq: $dayStart, datetime_leq: $now }
            ) {
              sum { requests errors subrequests }
            }
            monthly: workersInvocationsAdaptive(
              limit: 100
              filter: { scriptName: $scriptName, datetime_geq: $monthStart, datetime_leq: $now }
            ) {
              sum { requests errors cpuTimeUs }
              quantiles { cpuTimeP50 cpuTimeP99 wallTimeP50 wallTimeP99 }
            }
          }
        }
      }
    `

    const r2Query = `
      query R2Stats($accountTag: String!, $bucketName: String!, $monthStart: Time!, $now: Time!) {
        viewer {
          accounts(filter: { accountTag: $accountTag }) {
            storage: r2StorageAdaptiveGroups(
              limit: 10
              filter: { bucketName: $bucketName, datetime_geq: $monthStart, datetime_leq: $now }
              orderBy: [datetime_DESC]
            ) {
              dimensions { datetime }
              max { payloadSize metadataSize objectCount }
            }
            ops: r2OperationsAdaptiveGroups(
              limit: 200
              filter: { bucketName: $bucketName, datetime_geq: $monthStart, datetime_leq: $now }
            ) {
              sum { requests }
              dimensions { actionType }
            }
          }
        }
      }
    `

    const [wRes, rRes] = await Promise.allSettled([
      queryCfGraphql<{
        viewer: {
          accounts: Array<{
            daily?: Array<{ sum?: { requests?: number; errors?: number } }>
            monthly?: Array<{
              sum?: { requests?: number; errors?: number; cpuTimeUs?: number }
              quantiles?: {
                cpuTimeP50?: number
                cpuTimeP99?: number
                wallTimeP50?: number
                wallTimeP99?: number
              }
            }>
          }>
        }
      }>(cf.token, workersQuery, {
        accountTag: cf.accountId,
        scriptName: cf.scriptName,
        dayStart,
        monthStart,
        now: nowIso,
      }),
      queryCfGraphql<{
        viewer: {
          accounts: Array<{
            storage?: Array<{ max?: { payloadSize?: number; metadataSize?: number; objectCount?: number } }>
            ops?: Array<{ sum?: { requests?: number }; dimensions?: { actionType?: string } }>
          }>
        }
      }>(cf.token, r2Query, {
        accountTag: cf.accountId,
        bucketName: cf.bucketName,
        monthStart,
        now: nowIso,
      }),
    ])

    if (wRes.status === 'fulfilled') {
      const acct = wRes.value.viewer?.accounts?.[0]
      const dailyRows = acct?.daily ?? []
      const monthlyRows = acct?.monthly ?? []
      workersDailyRequests = dailyRows.reduce((s, r) => s + Number(r.sum?.requests ?? 0), 0)
      workersMonthlyRequests = monthlyRows.reduce((s, r) => s + Number(r.sum?.requests ?? 0), 0)
      workersMonthlyErrors = monthlyRows.reduce((s, r) => s + Number(r.sum?.errors ?? 0), 0)
      const totalCpuUs = monthlyRows.reduce((s, r) => s + Number(r.sum?.cpuTimeUs ?? 0), 0)
      workersMonthlyCpuMs = totalCpuUs > 0 ? Math.round(totalCpuUs / 1000) : monthlyRows.length > 0 ? 0 : null

      const q = monthlyRows[0]?.quantiles
      if (q) {
        cpuP50Ms = typeof q.cpuTimeP50 === 'number' ? Math.round((q.cpuTimeP50 / 1000) * 100) / 100 : null
        cpuP99Ms = typeof q.cpuTimeP99 === 'number' ? Math.round((q.cpuTimeP99 / 1000) * 100) / 100 : null
        wallP50Ms = typeof q.wallTimeP50 === 'number' ? Math.round((q.wallTimeP50 / 1000) * 100) / 100 : null
        wallP99Ms = typeof q.wallTimeP99 === 'number' ? Math.round((q.wallTimeP99 / 1000) * 100) / 100 : null
      }
    } else {
      workersError = (wRes.reason as Error)?.message ?? 'Workers GraphQL query failed'
    }

    if (rRes.status === 'fulfilled') {
      const acct = rRes.value.viewer?.accounts?.[0]
      const latest = acct?.storage?.[0]?.max
      if (latest) {
        r2StorageBytes = Number(latest.payloadSize ?? 0)
        r2MetadataBytes = Number(latest.metadataSize ?? 0)
        r2ObjectCount = Number(latest.objectCount ?? 0)
      }
      const ops = acct?.ops ?? []
      if (ops.length > 0) {
        const classATypes = new Set([
          'ListBuckets',
          'PutBucket',
          'ListObjects',
          'ListObjectsV2',
          'PutObject',
          'CopyObject',
          'CreateMultipartUpload',
          'UploadPart',
          'UploadPartCopy',
          'CompleteMultipartUpload',
          'ListMultipartUploads',
          'ListParts',
          'LifecycleStorageTierTransition',
          'PutBucketEncryption',
          'PutBucketCors',
          'PutBucketLifecycleConfiguration',
        ])
        let a = 0
        let b = 0
        for (const op of ops) {
          const cnt = Number(op.sum?.requests ?? 0)
          const action = op.dimensions?.actionType ?? ''
          if (classATypes.has(action)) a += cnt
          else if (action === 'GetObject' || action === 'HeadObject' || action === 'HeadBucket') b += cnt
          else b += cnt
        }
        r2ClassAOpsMonth = a
        r2ClassBOpsMonth = b
      }
    } else {
      r2Error = (rRes.reason as Error)?.message ?? 'R2 GraphQL query failed'
    }
  }

  // Workers Report
  const isWorkersPaid = config.plans.workersPlan === 'paid'
  const workersReqLimit = isWorkersPaid
    ? config.pricing.workersPaidIncludedRequests
    : config.pricing.workersFreeDailyRequests
  const workersReqUsed = isWorkersPaid ? workersMonthlyRequests : workersDailyRequests
  const workersReqPct = computePct(workersReqUsed, workersReqLimit)
  const workersCpuPct = isWorkersPaid
    ? computePct(workersMonthlyCpuMs, config.pricing.workersPaidIncludedCpuMs)
    : null

  const workersBars: UsageBar[] = [
    {
      label: isWorkersPaid ? 'Monthly Requests' : 'Daily Requests (UTC)',
      used: workersReqUsed,
      limit: workersReqLimit,
      unit: 'req',
      pct: workersReqPct,
      level: classifyUtilization(workersReqPct, config.thresholds),
      source: cf.configured && !workersError ? 'provider_api_delayed' : 'unavailable',
      note: isWorkersPaid ? 'Included in Paid base' : 'Resets 00:00 UTC',
    },
  ]
  if (isWorkersPaid) {
    workersBars.push({
      label: 'Monthly CPU Time',
      used: workersMonthlyCpuMs,
      limit: config.pricing.workersPaidIncludedCpuMs,
      unit: 'ms',
      pct: workersCpuPct,
      level: classifyUtilization(workersCpuPct, config.thresholds),
      source: cf.configured && !workersError ? 'provider_api_delayed' : 'unavailable',
    })
  }

  const workersWorst = !selfHealthOk
    ? 'critical'
    : !cf.configured
      ? 'healthy'
      : workersError
        ? 'unknown'
        : classifyUtilization(
            Math.max(workersReqPct ?? 0, workersCpuPct ?? 0) || null,
            config.thresholds,
          )

  const workersReport: ServiceReport = {
    key: 'cloudflare_workers',
    name: 'Cloudflare Workers',
    category: 'Compute & SSR',
    status: workersReqPct === null && workersCpuPct === null && !selfHealthOk ? 'critical' : workersWorst === 'unknown' && selfHealthOk ? 'healthy' : workersWorst,
    configured: cf.configured || selfHealthOk,
    summary: cf.configured
      ? workersError
        ? `Live probe OK · GraphQL unavailable`
        : `${formatCompactNumber(workersDailyRequests)} req today · ${workersMonthlyErrors ?? 0} errors (MTD)`
      : selfHealthOk
        ? 'App live · Add CLOUDFLARE_API_TOKEN for usage metrics'
        : 'Health probe failed',
    planLabel: isWorkersPaid ? 'Workers Paid' : 'Workers Free',
    sourceNote: cf.configured ? 'Live check + Cloudflare GraphQL (delayed)' : 'Live check only',
    latencyMs: selfHealthLatencyMs,
    usageBars: workersBars,
    metrics: [
      { label: 'Availability', value: selfHealthOk ? 'Online' : 'Degraded', source: 'live_check' },
      { label: 'Response Latency', value: selfHealthLatencyMs !== null ? `${selfHealthLatencyMs} ms` : 'Unavailable', source: 'live_check' },
      { label: 'Daily Requests', value: formatCompactNumber(workersDailyRequests), source: cf.configured && !workersError ? 'provider_api_delayed' : 'unavailable' },
      { label: 'Monthly Requests (MTD)', value: formatCompactNumber(workersMonthlyRequests), source: cf.configured && !workersError ? 'provider_api_delayed' : 'unavailable' },
      { label: 'Execution Errors (MTD)', value: formatCompactNumber(workersMonthlyErrors), source: cf.configured && !workersError ? 'provider_api_delayed' : 'unavailable' },
      { label: 'CPU P50 / P99', value: cpuP50Ms !== null || cpuP99Ms !== null ? `${cpuP50Ms ?? '—'} / ${cpuP99Ms ?? '—'} ms` : 'Unavailable', source: cf.configured && !workersError ? 'provider_api_delayed' : 'unavailable' },
      { label: 'Wall Time P50 / P99', value: wallP50Ms !== null || wallP99Ms !== null ? `${wallP50Ms ?? '—'} / ${wallP99Ms ?? '—'} ms` : 'Unavailable', source: cf.configured && !workersError ? 'provider_api_delayed' : 'unavailable' },
      { label: 'Monthly CPU Time', value: workersMonthlyCpuMs !== null ? `${formatCompactNumber(workersMonthlyCpuMs)} ms` : 'Unavailable', source: cf.configured && !workersError ? 'provider_api_delayed' : 'unavailable' },
    ],
    limitations: [
      'Cloudflare GraphQL uses adaptive sampling; Free plan retention is typically 7 days (daily rollups are saved in R2 for 90-day charts).',
      !cf.configured ? 'Set CLOUDFLARE_API_TOKEN (Account Analytics: Read) and CLOUDFLARE_ACCOUNT_ID to fetch request, CPU, and error counts.' : 'Request metrics may lag real time by a few minutes.',
    ],
    error: workersError,
    checkedAt,
  }

  // R2 Report
  const r2StorageGb = r2StorageBytes !== null ? (r2StorageBytes + (r2MetadataBytes ?? 0)) / (1024 ** 3) : null
  const r2StoragePct = computePct(r2StorageGb, config.pricing.r2FreeStorageGb)
  const r2APct = computePct(r2ClassAOpsMonth, config.pricing.r2FreeClassAOps)
  const r2BPct = computePct(r2ClassBOpsMonth, config.pricing.r2FreeClassBOps)

  const r2MaxPct = [r2StoragePct, r2APct, r2BPct].filter((v): v is number => v !== null)
  const r2Report: ServiceReport = {
    key: 'cloudflare_r2',
    name: 'Cloudflare R2',
    category: 'Media & Snapshots',
    status: !r2Bound && !cf.configured
      ? 'unconfigured'
      : r2MaxPct.length > 0
        ? classifyUtilization(Math.max(...r2MaxPct), config.thresholds)
        : r2Bound
          ? 'healthy'
          : 'unknown',
    configured: r2Bound || cf.configured,
    summary: r2StorageBytes !== null
      ? `${formatBytes(r2StorageBytes)} · ${formatCompactNumber(r2ObjectCount)} objects`
      : r2Bound
        ? 'Bucket bound · Add CLOUDFLARE_API_TOKEN for usage'
        : 'Dev local fallback (.data/r2)',
    planLabel: config.plans.r2Plan === 'standard' ? 'R2 Standard (Paid)' : 'R2 Free Allowance',
    sourceNote: cf.configured ? 'Binding check + Cloudflare GraphQL (delayed)' : 'Binding check only',
    latencyMs: null,
    usageBars: [
      {
        label: 'Storage Used',
        used: r2StorageGb !== null ? Math.round(r2StorageGb * 1000) / 1000 : null,
        limit: config.pricing.r2FreeStorageGb,
        unit: 'GB',
        pct: r2StoragePct,
        level: classifyUtilization(r2StoragePct, config.thresholds),
        source: cf.configured && !r2Error ? 'provider_api_delayed' : 'unavailable',
      },
      {
        label: 'Class A Ops (Writes/Lists, MTD)',
        used: r2ClassAOpsMonth,
        limit: config.pricing.r2FreeClassAOps,
        unit: 'ops',
        pct: r2APct,
        level: classifyUtilization(r2APct, config.thresholds),
        source: cf.configured && !r2Error ? 'provider_api_delayed' : 'unavailable',
      },
      {
        label: 'Class B Ops (Reads, MTD)',
        used: r2ClassBOpsMonth,
        limit: config.pricing.r2FreeClassBOps,
        unit: 'ops',
        pct: r2BPct,
        level: classifyUtilization(r2BPct, config.thresholds),
        source: cf.configured && !r2Error ? 'provider_api_delayed' : 'unavailable',
      },
    ],
    metrics: [
      { label: 'Worker Binding (MEDIA_BUCKET)', value: r2Bound ? 'Connected' : 'Local fallback / Unbound', source: 'live_check' },
      { label: 'Bucket Name', value: cf.bucketName, source: 'internal_log' },
      { label: 'Total Storage', value: formatBytes(r2StorageBytes), source: cf.configured && !r2Error ? 'provider_api_delayed' : 'unavailable' },
      { label: 'Stored Objects', value: formatCompactNumber(r2ObjectCount), source: cf.configured && !r2Error ? 'provider_api_delayed' : 'unavailable' },
      { label: 'Class A Ops (MTD)', value: formatCompactNumber(r2ClassAOpsMonth), source: cf.configured && !r2Error ? 'provider_api_delayed' : 'unavailable' },
      { label: 'Class B Ops (MTD)', value: formatCompactNumber(r2ClassBOpsMonth), source: cf.configured && !r2Error ? 'provider_api_delayed' : 'unavailable' },
      { label: 'Egress Bandwidth', value: 'Free (zero egress fees)', source: 'internal_log' },
    ],
    limitations: [
      'R2 GraphQL storage totals update periodically rather than per-upload.',
      'Monitoring snapshots are stored privately under `infra/*.json` in this same bucket (tiny JSONs, never exposed publicly via /api/media).',
      process.env.AWS_ENDPOINT_URL_S3?.trim() ? 'Note: AWS_* env vars are also present (Neon Object Storage in neon.ts), separate from Cloudflare R2.' : 'No extra R2 bucket is created.',
    ],
    error: r2Error,
    checkedAt,
  }

  // Zero Trust Access Report
  const ztConfig = getCfAccessConfig()
  let jwksOk = false
  let jwksLatencyMs: number | null = null
  let recentAuthFailures: number | null = null
  let recentAuthAllowed: number | null = null
  let ztError: string | null = null

  const jwksStart = Date.now()
  try {
    const res = await fetch(`https://${ztConfig.teamDomain}/cdn-cgi/access/certs`, {
      headers: { accept: 'application/json' },
      signal: AbortSignal.timeout(5_000),
      cache: 'no-store',
    })
    jwksOk = res.ok
    jwksLatencyMs = Date.now() - jwksStart
  } catch (err) {
    ztError = (err as Error).message.slice(0, 140)
  }

  if (cf.configured) {
    try {
      const since = new Date(Date.now() - 7 * 86_400_000).toISOString()
      const res = await fetch(
        `${CF_API}/accounts/${cf.accountId}/access/logs/access_requests?limit=50&direction=desc&since=${encodeURIComponent(since)}`,
        {
          headers: {
            authorization: `Bearer ${cf.token}`,
            accept: 'application/json',
          },
          signal: AbortSignal.timeout(6_000),
          cache: 'no-store',
        },
      )
      if (res.ok) {
        const json = (await res.json()) as {
          result?: Array<{ allowed?: boolean }>
        }
        const rows = Array.isArray(json.result) ? json.result : []
        recentAuthAllowed = rows.filter((r) => r.allowed === true).length
        recentAuthFailures = rows.filter((r) => r.allowed === false).length
      } else if (res.status === 403) {
        ztError = 'Token lacks Access: Audit Logs Read (or Zero Trust Read) permission.'
      }
    } catch (err) {
      ztError = (err as Error).message.slice(0, 140)
    }
  }

  const zeroTrustReport: ServiceReport = {
    key: 'cloudflare_zero_trust',
    name: 'Cloudflare Zero Trust',
    category: 'Agency Security',
    status: !jwksOk
      ? 'critical'
      : recentAuthFailures !== null && recentAuthFailures >= 10
        ? 'warning'
        : 'healthy',
    configured: Boolean(ztConfig.teamDomain && ztConfig.aud),
    summary: jwksOk
      ? `${ztConfig.allowedEmails.length} authorized emails${recentAuthFailures !== null ? ` · ${recentAuthFailures} failed (7d)` : ''}`
      : 'JWKS endpoint unreachable',
    planLabel: 'Zero Trust Free',
    sourceNote: cf.configured ? 'Live JWKS probe + Access Audit Logs' : 'Live JWKS probe + local config',
    latencyMs: jwksLatencyMs,
    usageBars: [],
    metrics: [
      { label: 'JWKS Certificate Endpoint', value: jwksOk ? 'Reachable' : 'Unreachable', source: 'live_check' },
      { label: 'Team Domain', value: ztConfig.teamDomain, source: 'internal_log' },
      { label: 'Authorized Admins', value: `${ztConfig.allowedEmails.length} email${ztConfig.allowedEmails.length === 1 ? '' : 's'}`, source: 'internal_log' },
      { label: 'Allowed List', value: ztConfig.allowedEmails.join(', '), source: 'internal_log' },
      { label: 'Allowed Logins (7d, last 50)', value: formatCompactNumber(recentAuthAllowed), source: cf.configured && recentAuthAllowed !== null ? 'provider_api_delayed' : 'unavailable' },
      { label: 'Auth Failures (7d, last 50)', value: formatCompactNumber(recentAuthFailures), source: cf.configured && recentAuthFailures !== null ? 'provider_api_delayed' : 'unavailable' },
    ],
    limitations: [
      !cf.configured
        ? 'Add CLOUDFLARE_API_TOKEN with `Access: Audit Logs Read` permission to view recent failed login attempts.'
        : 'Shows up to the 50 most recent Access request events over the past 7 days.',
      'Localhost dev bypass does not produce Zero Trust audit events.',
    ],
    error: ztError,
    checkedAt,
  }

  return {
    workersReport,
    r2Report,
    zeroTrustReport,
    raw: {
      workersDailyRequests,
      workersMonthlyRequests,
      workersMonthlyCpuMs,
      workersMonthlyErrors,
      r2StorageBytes,
      r2ObjectCount,
      r2ClassAOpsMonth,
      r2ClassBOpsMonth,
    },
  }
}
