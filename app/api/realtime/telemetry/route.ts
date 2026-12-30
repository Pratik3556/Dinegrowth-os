import { NextResponse } from 'next/server'
import { z } from 'zod'
import { recordRealtimeEvent } from '@/lib/agency/infrastructure/store'

export const dynamic = 'force-dynamic'

const eventSchema = z.object({
  event: z.enum(['failed', 'reconnected', 'fallback_poll']),
})

// Lightweight per-isolate rate limiter so this endpoint NEVER touches Neon!
const bucketTimestamps = new Map<string, number>()

/**
 * Exception-only beacon for Neon Realtime health.
 * Healthy live WebSocket sessions send ZERO requests here.
 * Stored strictly in R2 (`infra/realtime.json`) — zero Neon queries!
 */
export async function POST(request: Request) {
  const origin = request.headers.get('origin')
  const host = request.headers.get('host')
  if (origin && host && !origin.includes(host)) {
    return new NextResponse(null, { status: 204 })
  }

  const ip = request.headers.get('cf-connecting-ip') ?? request.headers.get('x-forwarded-for') ?? 'local'
  const parsed = eventSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) {
    return new NextResponse(null, { status: 204 })
  }

  const key = `${ip}:${parsed.data.event}`
  const now = Date.now()
  const last = bucketTimestamps.get(key) ?? 0
  if (now - last < 30_000) {
    return new NextResponse(null, { status: 204 })
  }
  bucketTimestamps.set(key, now)
  if (bucketTimestamps.size > 500) bucketTimestamps.clear()

  await recordRealtimeEvent(parsed.data.event).catch(() => {})
  return new NextResponse(null, { status: 204 })
}
