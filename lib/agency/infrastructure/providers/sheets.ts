import { fetchArchivedEmailLogs, isSheetArchiveConfigured } from '@/lib/agency/sheet-archive'
import { formatDateTimeIST } from '@/lib/format'
import { formatCompactNumber } from '../utils'
import type { JobRunRecord, ServiceReport } from '../types'

export async function collectGoogleSheetsService(jobRuns: JobRunRecord[]): Promise<ServiceReport> {
  const checkedAt = new Date().toISOString()
  const configured = isSheetArchiveConfigured()
  const archiveRuns = jobRuns.filter((r) => r.jobKey === 'sheet_archive')
  const lastOk = archiveRuns.find((r) => r.status === 'ok')
  const failedCount = archiveRuns.filter((r) => r.status === 'failed').length
  const lastFailed = archiveRuns.find((r) => r.status === 'failed')

  let connected = false
  let totalArchived: number | null = null
  let latencyMs: number | null = null
  let error: string | null = null

  if (configured) {
    const start = Date.now()
    const res = await fetchArchivedEmailLogs({ offset: 0, limit: 1 })
    latencyMs = Date.now() - start
    connected = res.ok
    totalArchived = res.ok ? res.totalArchive : null
    error = res.error ?? null
  }

  return {
    key: 'google_sheets',
    name: 'Google Sheets Archive',
    category: 'Cold Log Archive',
    status: !configured ? 'unconfigured' : !connected ? 'critical' : lastFailed && (!lastOk || lastFailed.ranAt > lastOk.ranAt) ? 'warning' : 'healthy',
    configured,
    summary: !configured
      ? 'GOOGLE_SHEETS_LOGS_URL not configured'
      : connected
        ? `${formatCompactNumber(totalArchived)} archived rows`
        : 'Archive webhook unreachable',
    planLabel: 'Google Apps Script (Free)',
    sourceNote: configured ? 'Live webhook ping + R2 archival run history' : 'Unconfigured',
    latencyMs,
    usageBars: [],
    metrics: [
      { label: 'Archive Connectivity', value: !configured ? 'Not configured' : connected ? 'Connected' : 'Error', source: configured ? 'live_check' : 'internal_log' },
      { label: 'Total Archived Records', value: formatCompactNumber(totalArchived), source: connected ? 'live_check' : 'unavailable' },
      { label: 'Last Successful Archival', value: lastOk ? formatDateTimeIST(lastOk.ranAt) : 'None recorded yet', source: 'internal_log' },
      { label: 'Failed Attempts (last 100 runs)', value: String(failedCount), source: 'internal_log' },
      { label: 'Last Error', value: lastFailed?.error ?? error ?? 'None', source: 'internal_log' },
      { label: 'Google API Quota Counters', value: 'Unavailable via webhook', source: 'unavailable' },
    ],
    limitations: [
      !configured
        ? 'Add GOOGLE_SHEETS_LOGS_URL and GOOGLE_SHEETS_LOGS_SECRET to enable automatic cold archiving beyond 100 Neon email logs.'
        : 'Apps Script webhook does not expose Google Sheets per-minute quota metrics.',
    ],
    error,
    checkedAt,
  }
}
