import { asc, desc, eq, inArray, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { messageLogs, restaurants } from '@/lib/db/schema'

export const HOT_LOG_LIMIT = 100

export type EmailLogRow = {
  id: string
  restaurantId: string | null
  restaurantName: string | null
  kind: string
  toAddress: string
  status: string
  subject: string | null
  error: string | null
  createdAt: string
}

function getSheetConfig() {
  const url = process.env.GOOGLE_SHEETS_LOGS_URL?.trim() || ''
  const secret = process.env.GOOGLE_SHEETS_LOGS_SECRET?.trim() || ''
  return { url, secret, configured: Boolean(url && secret) }
}

export function isSheetArchiveConfigured(): boolean {
  return getSheetConfig().configured
}

/**
 * Moves overflow `message_logs` rows beyond `keepCount` (default 100) to Google Sheets.
 * Deletes rows from Neon ONLY after the Sheet webhook responds 200 OK `{ ok: true }`.
 */
export async function archiveOverflowEmailLogs(keepCount = HOT_LOG_LIMIT): Promise<{
  ok: boolean
  archived: number
  skipped?: string
  error?: string
}> {
  const cfg = getSheetConfig()
  if (!cfg.configured) {
    return { ok: true, archived: 0, skipped: 'GOOGLE_SHEETS_LOGS_URL not configured' }
  }

  const [countRow] = await db
    .select({ cnt: sql<number>`count(*)::int` })
    .from(messageLogs)
  const total = countRow?.cnt ?? 0
  const overflow = total - keepCount
  if (overflow <= 0) {
    return { ok: true, archived: 0 }
  }

  // Grab the oldest overflow rows (cap batch to 200 per run so Apps Script stays snappy).
  const batchSize = Math.min(overflow, 200)
  const rows = await db
    .select({
      id: messageLogs.id,
      restaurantId: messageLogs.restaurantId,
      restaurantName: restaurants.name,
      channel: messageLogs.channel,
      kind: messageLogs.kind,
      toAddress: messageLogs.toAddress,
      status: messageLogs.status,
      subject: messageLogs.subject,
      bodyPreview: messageLogs.bodyPreview,
      error: messageLogs.error,
      createdAt: messageLogs.createdAt,
    })
    .from(messageLogs)
    .leftJoin(restaurants, eq(restaurants.id, messageLogs.restaurantId))
    .orderBy(asc(messageLogs.createdAt))
    .limit(batchSize)

  if (rows.length === 0) return { ok: true, archived: 0 }

  try {
    const res = await fetch(cfg.url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        secret: cfg.secret,
        action: 'append',
        rows: rows.map((r) => ({
          id: r.id,
          createdAt: r.createdAt.toISOString(),
          restaurantId: r.restaurantId ?? '',
          restaurantName: r.restaurantName ?? 'Agency',
          channel: r.channel,
          kind: r.kind,
          toAddress: r.toAddress,
          status: r.status,
          subject: r.subject ?? '',
          bodyPreview: r.bodyPreview ?? '',
          error: r.error ?? '',
        })),
      }),
      signal: AbortSignal.timeout(15_000),
    })

    if (!res.ok) {
      const text = await res.text().catch(() => '')
      return { ok: false, archived: 0, error: `Sheet HTTP ${res.status}: ${text.slice(0, 120)}` }
    }
    const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string }
    if (!json.ok) {
      return { ok: false, archived: 0, error: json.error ?? 'Sheet did not confirm save.' }
    }

    // Safe to delete those exact rows from Neon now that Google Sheets confirmed storage.
    const ids = rows.map((r) => r.id)
    await db.delete(messageLogs).where(inArray(messageLogs.id, ids))
    return { ok: true, archived: ids.length }
  } catch (err) {
    return { ok: false, archived: 0, error: (err as Error).message.slice(0, 160) }
  }
}

/**
 * Fetches archived email log rows from Google Sheets (newest archived first).
 * `offset` is 0-indexed relative to the archive sheet itself.
 */
export async function fetchArchivedEmailLogs(params: {
  offset: number
  limit: number
  status?: string
}): Promise<{
  ok: boolean
  configured: boolean
  rows: EmailLogRow[]
  totalArchive: number
  hasMore: boolean
  error?: string
}> {
  const cfg = getSheetConfig()
  if (!cfg.configured) {
    return { ok: true, configured: false, rows: [], totalArchive: 0, hasMore: false }
  }

  try {
    const query = new URLSearchParams({
      secret: cfg.secret,
      action: 'list',
      offset: String(Math.max(0, params.offset)),
      limit: String(Math.min(100, Math.max(1, params.limit))),
      status: params.status || 'all',
    })
    const res = await fetch(`${cfg.url}?${query.toString()}`, {
      method: 'GET',
      headers: { accept: 'application/json' },
      signal: AbortSignal.timeout(15_000),
      cache: 'no-store',
    })
    if (!res.ok) {
      return {
        ok: false,
        configured: true,
        rows: [],
        totalArchive: 0,
        hasMore: false,
        error: `Sheet HTTP ${res.status}`,
      }
    }
    const json = (await res.json()) as {
      ok?: boolean
      rows?: EmailLogRow[]
      total?: number
      hasMore?: boolean
      error?: string
    }
    if (!json.ok) {
      return {
        ok: false,
        configured: true,
        rows: [],
        totalArchive: 0,
        hasMore: false,
        error: json.error ?? 'Failed to read archive sheet.',
      }
    }
    return {
      ok: true,
      configured: true,
      rows: Array.isArray(json.rows) ? json.rows : [],
      totalArchive: Number(json.total ?? 0),
      hasMore: Boolean(json.hasMore),
    }
  } catch (err) {
    return {
      ok: false,
      configured: true,
      rows: [],
      totalArchive: 0,
      hasMore: false,
      error: (err as Error).message.slice(0, 160),
    }
  }
}

/** Counts hot rows in Neon and fetches a page safely across Neon (`1..100`) and Sheet (`101+`). */
export async function queryHybridEmailLogs(params: {
  page: number
  pageSize: 20 | 50 | 100
  status?: 'all' | 'sent' | 'failed' | 'dry_run'
}): Promise<{
  source: 'neon' | 'sheet' | 'mixed'
  page: number
  pageSize: number
  hotCount: number
  totalHotMatching: number
  totalArchive: number | null
  sheetConfigured: boolean
  hasMore: boolean
  rows: EmailLogRow[]
  error?: string
}> {
  const status = params.status ?? 'all'
  const page = Math.max(1, params.page)
  const pageSize = params.pageSize
  const startOffset = (page - 1) * pageSize
  const endOffset = startOffset + pageSize

  const whereClause =
    status === 'all' ? undefined : eq(messageLogs.status, status)

  const [hotTotalRow, matchingRow] = await Promise.all([
    db.select({ cnt: sql<number>`count(*)::int` }).from(messageLogs),
    whereClause
      ? db.select({ cnt: sql<number>`count(*)::int` }).from(messageLogs).where(whereClause)
      : db.select({ cnt: sql<number>`count(*)::int` }).from(messageLogs),
  ])

  const hotCount = hotTotalRow[0]?.cnt ?? 0
  const totalHotMatching = Math.min(matchingRow[0]?.cnt ?? 0, HOT_LOG_LIMIT)
  const sheetConfigured = isSheetArchiveConfigured()

  // Entirely inside Neon hot tier (first 100 rows)
  if (startOffset < totalHotMatching) {
    const neonLimit = Math.min(pageSize, totalHotMatching - startOffset)
    const neonQuery = db
      .select({
        id: messageLogs.id,
        restaurantId: messageLogs.restaurantId,
        restaurantName: restaurants.name,
        kind: messageLogs.kind,
        toAddress: messageLogs.toAddress,
        status: messageLogs.status,
        subject: messageLogs.subject,
        error: messageLogs.error,
        createdAt: messageLogs.createdAt,
      })
      .from(messageLogs)
      .leftJoin(restaurants, eq(restaurants.id, messageLogs.restaurantId))
      .orderBy(desc(messageLogs.createdAt))
      .offset(startOffset)
      .limit(neonLimit)

    const neonRowsRaw = whereClause ? await neonQuery.where(whereClause) : await neonQuery
    const neonRows: EmailLogRow[] = neonRowsRaw.map((r) => ({
      ...r,
      createdAt: r.createdAt.toISOString(),
    }))

    // If this page finishes before the end of Neon's 100 rows, return immediately (super fast ~15ms!)
    if (neonRows.length === pageSize || (!sheetConfigured && endOffset >= totalHotMatching)) {
      return {
        source: 'neon',
        page,
        pageSize,
        hotCount,
        totalHotMatching,
        totalArchive: null,
        sheetConfigured,
        hasMore: endOffset < totalHotMatching || sheetConfigured,
        rows: neonRows,
      }
    }

    // Spillover into Google Sheet (rare boundary case if filtered hot rows < pageSize)
    const remaining = pageSize - neonRows.length
    const archived = await fetchArchivedEmailLogs({ offset: 0, limit: remaining, status })
    return {
      source: archived.rows.length > 0 ? 'mixed' : 'neon',
      page,
      pageSize,
      hotCount,
      totalHotMatching,
      totalArchive: archived.totalArchive,
      sheetConfigured: archived.configured,
      hasMore: archived.hasMore,
      rows: [...neonRows, ...archived.rows],
      ...(archived.error ? { error: archived.error } : {}),
    }
  }

  // Strictly beyond Neon hot tier (`101+`) → fetch straight from Google Sheet!
  const archiveOffset = startOffset - totalHotMatching
  const archived = await fetchArchivedEmailLogs({
    offset: archiveOffset,
    limit: pageSize,
    status,
  })

  return {
    source: 'sheet',
    page,
    pageSize,
    hotCount,
    totalHotMatching,
    totalArchive: archived.totalArchive,
    sheetConfigured: archived.configured,
    hasMore: archived.hasMore,
    rows: archived.rows,
    ...(archived.error ? { error: archived.error } : {}),
  }
}
