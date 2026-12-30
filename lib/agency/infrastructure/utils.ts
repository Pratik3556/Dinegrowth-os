import type { HealthLevel, ThresholdConfig } from './types'

export function classifyUtilization(
  pct: number | null | undefined,
  thresholds: Pick<ThresholdConfig, 'warningPct' | 'criticalPct'> = {
    warningPct: 70,
    criticalPct: 90,
  },
): HealthLevel {
  if (pct === null || pct === undefined || !Number.isFinite(pct)) return 'unknown'
  if (pct >= thresholds.criticalPct) return 'critical'
  if (pct >= thresholds.warningPct) return 'warning'
  return 'healthy'
}

export function computePct(used: number | null | undefined, limit: number | null | undefined): number | null {
  if (
    used === null ||
    used === undefined ||
    limit === null ||
    limit === undefined ||
    !Number.isFinite(used) ||
    !Number.isFinite(limit) ||
    limit <= 0
  ) {
    return null
  }
  return Math.round((used / limit) * 1000) / 10 // 1 decimal
}

export function worstHealthLevel(levels: HealthLevel[]): HealthLevel {
  if (levels.includes('critical')) return 'critical'
  if (levels.includes('warning')) return 'warning'
  if (levels.includes('healthy')) return 'healthy'
  if (levels.includes('unknown')) return 'unknown'
  return 'unconfigured'
}

export function getCooldownRemainingSeconds(
  lastSyncedAt: string | null | undefined,
  cooldownSeconds: number,
  nowMs: number = Date.now(),
): number {
  if (!lastSyncedAt || cooldownSeconds <= 0) return 0
  const lastMs = Date.parse(lastSyncedAt)
  if (!Number.isFinite(lastMs)) return 0
  const elapsedSec = Math.floor((nowMs - lastMs) / 1000)
  return Math.max(0, cooldownSeconds - elapsedSec)
}

export function formatBytes(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined || !Number.isFinite(bytes)) return 'Unavailable'
  if (bytes < 1024) return `${Math.round(bytes)} B`
  const kb = bytes / 1024
  if (kb < 1024) return `${kb.toFixed(1)} KB`
  const mb = kb / 1024
  if (mb < 1024) return `${mb.toFixed(1)} MB`
  return `${(mb / 1024).toFixed(2)} GB`
}

export function formatCompactNumber(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return 'Unavailable'
  return new Intl.NumberFormat('en-IN', { maximumFractionDigits: 1 }).format(value)
}

export function formatUsd(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || !Number.isFinite(amount)) return 'Unavailable'
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: amount > 0 && amount < 0.01 ? 4 : 2,
    maximumFractionDigits: amount > 0 && amount < 0.01 ? 4 : 2,
  }).format(amount)
}

export function round2(n: number): number {
  return Math.round(n * 100) / 100
}

export function startOfUtcDayIso(date: Date = new Date()): string {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate())).toISOString()
}

export function startOfUtcMonthIso(date: Date = new Date()): string {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1)).toISOString()
}

export function daysInMonth(date: Date = new Date()): number {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate()
}
