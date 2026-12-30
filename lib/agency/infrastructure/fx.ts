import { readFxCache, writeFxCache } from './store'
import type { FxRateCache } from './types'

const FX_CACHE_TTL_MS = 24 * 60 * 60 * 1000 // 24 hours — zero unnecessary external calls

/**
 * Fetches live USD -> INR using free, no-API-key public endpoints:
 *  1. Frankfurter API (`https://api.frankfurter.dev/v1/latest?base=USD&symbols=INR`)
 *  2. Fallback: ExchangeRate-API open endpoint (`https://open.er-api.com/v6/latest/USD`)
 *
 * Never fabricates a rate: if both fail, returns manual override (if configured) or `null`.
 */
export async function getUsdToInrRate(options: {
  manualOverride?: number | null
  forceRefresh?: boolean
} = {}): Promise<FxRateCache> {
  const cached = await readFxCache()
  if (
    !options.forceRefresh &&
    cached &&
    cached.rate !== null &&
    Date.now() - Date.parse(cached.fetchedAt) < FX_CACHE_TTL_MS
  ) {
    return cached
  }

  // Primary: Frankfurter (free, open-source, no key)
  try {
    const res = await fetch('https://api.frankfurter.dev/v1/latest?base=USD&symbols=INR', {
      headers: { accept: 'application/json' },
      signal: AbortSignal.timeout(5_000),
      cache: 'no-store',
    })
    if (res.ok) {
      const json = (await res.json()) as { date?: string; rates?: { INR?: number } }
      const rate = Number(json.rates?.INR)
      if (Number.isFinite(rate) && rate > 10 && rate < 500) {
        const result: FxRateCache = {
          rate: Math.round(rate * 100) / 100,
          source: 'frankfurter',
          date: json.date ?? null,
          fetchedAt: new Date().toISOString(),
        }
        await writeFxCache(result)
        return result
      }
    }
  } catch {
    // Fall through to secondary free provider
  }

  // Secondary: open.er-api.com (free, no key)
  try {
    const res = await fetch('https://open.er-api.com/v6/latest/USD', {
      headers: { accept: 'application/json' },
      signal: AbortSignal.timeout(5_000),
      cache: 'no-store',
    })
    if (res.ok) {
      const json = (await res.json()) as {
        result?: string
        time_last_update_utc?: string
        rates?: { INR?: number }
      }
      const rate = Number(json.rates?.INR)
      if (json.result === 'success' && Number.isFinite(rate) && rate > 10 && rate < 500) {
        const result: FxRateCache = {
          rate: Math.round(rate * 100) / 100,
          source: 'open_er_api',
          date: json.time_last_update_utc ?? null,
          fetchedAt: new Date().toISOString(),
        }
        await writeFxCache(result)
        return result
      }
    }
  } catch {
    // Fall through to stale cache / manual override
  }

  if (cached && cached.rate !== null) {
    return cached
  }

  if (options.manualOverride && options.manualOverride > 0) {
    return {
      rate: options.manualOverride,
      source: 'manual_override',
      date: null,
      fetchedAt: new Date().toISOString(),
    }
  }

  return {
    rate: null,
    source: 'unavailable',
    date: null,
    fetchedAt: new Date().toISOString(),
  }
}
