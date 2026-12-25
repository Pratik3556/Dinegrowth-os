import { safeEqual } from '@/lib/security'

export type CronCheck = { ok: true } | { ok: false; status: number; error: string }

/** Cron routes fail closed unless the shared CRON_SECRET is configured and presented. */
export function verifyCronRequest(request: Request): CronCheck {
  const expected = process.env.CRON_SECRET
  if (!expected) {
    return { ok: false, status: 503, error: 'CRON_SECRET is not configured on this deployment.' }
  }
  const authHeader = request.headers.get('authorization') ?? ''
  const bearer = authHeader.toLowerCase().startsWith('bearer ') ? authHeader.slice(7).trim() : ''
  const presented = bearer || request.headers.get('x-cron-secret') || ''
  if (!presented || !safeEqual(presented, expected)) {
    return { ok: false, status: 401, error: 'Unauthorized cron request.' }
  }
  return { ok: true }
}
