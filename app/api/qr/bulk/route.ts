import { and, eq, inArray } from 'drizzle-orm'
import { headers } from 'next/headers'
import { getContext } from '@/lib/auth/context'
import { can } from '@/lib/permissions'
import { db } from '@/lib/db'
import { restaurantTables } from '@/lib/db/schema'
import { resolveAppUrl } from '@/lib/urls'
import { buildBulkQrZip, expandTableLabels, signBulkQrToken, type BulkQrTableEntry } from '@/lib/qr-bulk'
import type { QrDesignOptions } from '@/lib/qr'
import { POSTER_TEMPLATES, type PosterTemplate } from '@/lib/poster-meta'
import { randomToken, escapeHtml } from '@/lib/security'
import { sendEmail } from '@/lib/email/brevo'

export const dynamic = 'force-dynamic'

function makeUniqueCode(): string {
  return randomToken(6).toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 8) || 'tbl1a2b'
}

export async function POST(request: Request) {
  const context = await getContext()
  if (!context) return Response.json({ error: 'Unauthorized' }, { status: 401 })
  if (!can(context.role, 'links:write')) {
    return Response.json({ error: 'Forbidden' }, { status: 403 })
  }

  let body: {
    action?: 'download' | 'email'
    mode?: 'range' | 'list'
    prefix?: string
    start?: number
    end?: number
    customList?: string
    zone?: string
    template?: string
    includePosters?: boolean
    email?: string
    design?: QrDesignOptions
  }

  try {
    body = (await request.json()) as typeof body
  } catch {
    return Response.json({ error: 'Invalid request body.' }, { status: 400 })
  }

  const labels = expandTableLabels({
    mode: body.mode === 'list' ? 'list' : 'range',
    prefix: body.prefix,
    start: Number(body.start),
    end: Number(body.end),
    customList: body.customList,
  })

  if (labels.length === 0) {
    return Response.json({ error: 'Provide at least one table label.' }, { status: 400 })
  }

  const zone = (body.zone ?? 'Main Dining').trim().slice(0, 60) || 'Main Dining'
  const template: PosterTemplate = POSTER_TEMPLATES.some((t) => t.key === body.template)
    ? (body.template as PosterTemplate)
    : 'table_tent'
  const includePosters = body.includePosters !== false
  const appUrl = resolveAppUrl(await headers())

  // Upsert table rows & fetch each table's real persisted unique qrCode
  for (const label of labels) {
    await db
      .insert(restaurantTables)
      .values({
        restaurantId: context.restaurant.id,
        label,
        zone,
        seats: 4,
        qrCode: makeUniqueCode(),
      })
      .onConflictDoNothing()
  }

  const rows = await db
    .select({ label: restaurantTables.label, qrCode: restaurantTables.qrCode })
    .from(restaurantTables)
    .where(and(eq(restaurantTables.restaurantId, context.restaurant.id), inArray(restaurantTables.label, labels)))

  const codeByLabel = new Map(rows.map((r) => [r.label, r.qrCode]))
  const tableEntries: BulkQrTableEntry[] = labels
    .map((label) => ({ label, qrCode: codeByLabel.get(label) ?? '' }))
    .filter((t) => Boolean(t.qrCode))

  if (body.action === 'email') {
    const recipient = (body.email ?? '').trim().toLowerCase()
    if (!/^\S+@\S+\.\S+$/.test(recipient)) {
      return Response.json({ error: 'Enter a valid email address.' }, { status: 400 })
    }
    const token = signBulkQrToken({
      restaurantId: context.restaurant.id,
      tables: tableEntries,
      zone,
      template,
      includePosters,
      design: body.design,
      exp: Date.now() + 7 * 86_400_000,
    })
    const downloadUrl = `${appUrl}/api/qr/bulk-download?token=${encodeURIComponent(token)}`
    const mailRes = await sendEmail({
      to: recipient,
      subject: `Your ${tableEntries.length} table QR codes for ${context.restaurant.name} are ready`,
      html: `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:24px;background:#f8f6f2;border-radius:16px;color:#241514">
        <h2 style="margin:0 0 12px">Your bulk table QR kit is ready</h2>
        <p style="font-size:14px;line-height:1.6">Download <strong>${tableEntries.length} unique table QR ${includePosters ? 'posters & SVGs' : 'SVGs'}</strong> for <strong>${escapeHtml(context.restaurant.name)}</strong> (${escapeHtml(zone)}).</p>
        <p style="margin:20px 0"><a href="${escapeHtml(downloadUrl)}" style="display:inline-block;padding:12px 22px;border-radius:999px;background:#800e16;color:#fff;text-decoration:none;font-weight:700;font-size:14px">Download ZIP archive</a></p>
        <p style="font-size:12px;color:#6f605b">Each QR points to a unique <code>/r/${escapeHtml(context.restaurant.slug)}/dine-…</code> URL protected by your rotating 4-digit table PIN.</p>
      </div>`,
      restaurantId: context.restaurant.id,
      kind: 'bulk_qr_export',
    })
    if (mailRes.status === 'failed') {
      return Response.json({ error: 'Could not send email right now. Try downloading the ZIP directly.' }, { status: 502 })
    }
    return Response.json({ ok: true, count: tableEntries.length, status: mailRes.status, downloadUrl })
  }

  const zipBytes = await buildBulkQrZip({
    restaurant: context.restaurant,
    appUrl,
    tables: tableEntries,
    zone,
    template,
    includePosters,
    design: body.design,
  })

  return new Response(new Uint8Array(zipBytes), {
    status: 200,
    headers: {
      'Content-Type': 'application/zip',
      'Content-Disposition': `attachment; filename="${context.restaurant.slug}-qr-pack-${tableEntries.length}.zip"`,
      'Cache-Control': 'no-store',
    },
  })
}
