import { getContext } from '@/lib/auth/context'
import { can } from '@/lib/permissions'
import { headers } from 'next/headers'
import { db } from '@/lib/db'
import { restaurantTables } from '@/lib/db/schema'
import { resolveAppUrl } from '@/lib/urls'
import { buildBulkQrZip, expandTableLabels, signBulkQrToken } from '@/lib/qr-bulk'
import { POSTER_TEMPLATES, type PosterTemplate } from '@/lib/poster-meta'
import { randomToken } from '@/lib/security'
import { sendEmail } from '@/lib/email/brevo'
import { escapeHtml } from '@/lib/security'

export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  const context = await getContext()
  if (!context) return Response.json({ error: 'Unauthorized' }, { status: 401 })
  if (!can(context.role, 'links:write')) {
    return Response.json({ error: 'Forbidden' }, { status: 403 })
  }

  let body: {
    action?: 'download' | 'email' | 'preview'
    mode?: 'range' | 'list'
    prefix?: string
    start?: number
    end?: number
    customList?: string
    zone?: string
    template?: string
    includePosters?: boolean
    email?: string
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

  // Persist table records idempotently so dine-in QR ordering & Waiter Portal know every table
  for (const label of labels) {
    await db
      .insert(restaurantTables)
      .values({
        restaurantId: context.restaurant.id,
        label,
        zone,
        seats: 4,
        qrCode: randomToken(6).toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 10) || 'tbl',
      })
      .onConflictDoNothing()
  }

  if (body.action === 'email') {
    const recipient = (body.email ?? '').trim().toLowerCase()
    if (!/^\S+@\S+\.\S+$/.test(recipient)) {
      return Response.json({ error: 'Enter a valid email address.' }, { status: 400 })
    }
    const token = signBulkQrToken({
      restaurantId: context.restaurant.id,
      labels,
      zone,
      template,
      includePosters,
      exp: Date.now() + 7 * 86_400_000,
    })
    const downloadUrl = `${appUrl}/api/qr/bulk-download?token=${encodeURIComponent(token)}`
    const mailRes = await sendEmail({
      to: recipient,
      subject: `Your ${labels.length} QR codes for ${context.restaurant.name} are ready`,
      html: `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:24px;background:#f8f6f2;border-radius:16px;color:#241514">
        <h2 style="margin:0 0 12px">Your bulk QR kit is ready</h2>
        <p style="font-size:14px;line-height:1.6">Download <strong>${labels.length} print-ready QR ${includePosters ? 'posters & SVGs' : 'SVGs'}</strong> for <strong>${escapeHtml(context.restaurant.name)}</strong> (${escapeHtml(zone)}).</p>
        <p style="margin:20px 0"><a href="${escapeHtml(downloadUrl)}" style="display:inline-block;padding:12px 22px;border-radius:999px;background:#800e16;color:#fff;text-decoration:none;font-weight:700;font-size:14px">Download ZIP archive</a></p>
        <p style="font-size:12px;color:#6f605b">This link stays valid for 7 days and always reflects your latest brand theme.</p>
      </div>`,
      restaurantId: context.restaurant.id,
      kind: 'bulk_qr_export',
    })
    if (mailRes.status === 'failed') {
      return Response.json({ error: 'Could not send email right now. Try downloading the ZIP directly.' }, { status: 502 })
    }
    return Response.json({ ok: true, count: labels.length, status: mailRes.status, downloadUrl })
  }

  const zipBytes = await buildBulkQrZip({
    restaurant: context.restaurant,
    appUrl,
    labels,
    zone,
    template,
    includePosters,
  })

  return new Response(new Uint8Array(zipBytes), {
    status: 200,
    headers: {
      'Content-Type': 'application/zip',
      'Content-Disposition': `attachment; filename="${context.restaurant.slug}-qr-pack-${labels.length}.zip"`,
      'Cache-Control': 'no-store',
    },
  })
}
