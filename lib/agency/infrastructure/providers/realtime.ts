import { formatCompactNumber } from '../utils'
import type { RealtimeTelemetryBucket, ServiceReport } from '../types'

function isRealtimeConfigured(): boolean {
  return Boolean(process.env.NEON_REALTIME_URL?.trim() && process.env.NEON_REALTIME_SECRET?.trim())
}

/**
 * Monitors Neon Realtime WITHOUT waking Neon Postgres:
 *  - Config check (`NEON_REALTIME_URL` + `NEON_REALTIME_SECRET`).
 *  - Client exception telemetry stored in R2 (`infra/realtime.json`), fired ONLY on
 *    failures, reconnects, or fallback polling (0 beacons during healthy live sessions!).
 */
export function collectNeonRealtimeService(buckets: RealtimeTelemetryBucket[]): ServiceReport {
  const checkedAt = new Date().toISOString()
  const configured = isRealtimeConfigured()
  const cutoff24h = Date.now() - 24 * 3_600_000
  const cutoff7d = Date.now() - 7 * 86_400_000

  let failed24h = 0
  let reconnect24h = 0
  let fallback24h = 0
  let failed7d = 0
  let reconnect7d = 0
  let fallback7d = 0

  for (const b of buckets) {
    const ts = Date.parse(`${b.bucket}:00:00Z`)
    if (!Number.isFinite(ts)) continue
    if (ts >= cutoff7d) {
      failed7d += b.failed
      reconnect7d += b.reconnected
      fallback7d += b.fallbackPolls
    }
    if (ts >= cutoff24h) {
      failed24h += b.failed
      reconnect24h += b.reconnected
      fallback24h += b.fallbackPolls
    }
  }

  const status = !configured
    ? 'unconfigured'
    : failed24h >= 20
      ? 'critical'
      : failed24h >= 5
        ? 'warning'
        : 'healthy'

  return {
    key: 'neon_realtime',
    name: 'Neon Realtime',
    category: 'Live WebSockets',
    status,
    configured,
    summary: configured
      ? failed24h > 0 || fallback24h > 0
        ? `${failed24h} failures · ${fallback24h} fallback ticks (24h)`
        : 'Configured · No failures reported (24h)'
      : 'Not configured (polling fallback active)',
    planLabel: 'Neon Realtime (Beta)',
    sourceNote: 'Config check + client exception beacons stored in R2',
    latencyMs: null,
    usageBars: [],
    metrics: [
      { label: 'Configuration', value: configured ? 'Configured' : 'Missing env vars', source: 'live_check' },
      { label: 'Active Subscriptions', value: 'Unavailable (beta API limit)', source: 'unavailable', note: 'Neon Realtime beta does not expose a global active-subscription endpoint yet.' },
      { label: 'Connection Failures (24h / 7d)', value: `${formatCompactNumber(failed24h)} / ${formatCompactNumber(failed7d)}`, source: 'internal_log' },
      { label: 'Reconnections (24h / 7d)', value: `${formatCompactNumber(reconnect24h)} / ${formatCompactNumber(reconnect7d)}`, source: 'internal_log' },
      { label: 'Fallback Polling Ticks (24h / 7d)', value: `${formatCompactNumber(fallback24h)} / ${formatCompactNumber(fallback7d)}`, source: 'internal_log' },
    ],
    limitations: [
      'Beacons are sent ONLY when a client encounters a WebSocket error, reconnect, or fallback tick — zero extra requests while live & healthy.',
      'Provider-side active WebSocket counts are not publicly exposed by Neon Realtime (beta).',
    ],
    checkedAt,
  }
}
