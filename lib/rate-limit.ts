import { sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { rateLimits } from '@/lib/db/schema'

export type RateLimitResult = {
  allowed: boolean
  remaining: number
  retryAfterSeconds: number
}

/**
 * Fixed-window limiter backed by Postgres so limits hold across serverless instances.
 * Fails open if the database is unreachable — callers still validate input.
 */
export async function checkRateLimit(
  key: string,
  limit: number,
  windowSeconds: number,
): Promise<RateLimitResult> {
  const windowStartSec = Math.floor(Date.now() / 1000 / windowSeconds) * windowSeconds
  const bucketKey = `${key}:${windowStartSec}`
  const retryAfterSeconds = windowStartSec + windowSeconds - Math.floor(Date.now() / 1000)

  try {
    const [row] = await db
      .insert(rateLimits)
      .values({ key: bucketKey, windowStart: new Date(windowStartSec * 1000), count: 1 })
      .onConflictDoUpdate({
        target: rateLimits.key,
        set: { count: sql`${rateLimits.count} + 1` },
      })
      .returning({ count: rateLimits.count })

    const count = row?.count ?? 1
    return {
      allowed: count <= limit,
      remaining: Math.max(0, limit - count),
      retryAfterSeconds: Math.max(1, retryAfterSeconds),
    }
  } catch (error) {
    console.log('[v0] rate limit store unavailable:', (error as Error).message)
    return { allowed: true, remaining: limit, retryAfterSeconds: 0 }
  }
}

export function rateLimitResponse(result: RateLimitResult): Response {
  return Response.json(
    { error: 'Too many attempts. Please wait a moment and try again.' },
    { status: 429, headers: { 'Retry-After': String(result.retryAfterSeconds) } },
  )
}
