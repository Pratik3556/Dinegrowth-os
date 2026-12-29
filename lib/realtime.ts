import 'server-only'

import { eq, sql } from 'drizzle-orm'
import { createRealtime } from '@neon/realtime/server'
import { drizzleAdapter } from '@neon/realtime-drizzle'
import { db } from '@/lib/db'
import { restaurants } from '@/lib/db/schema'

function resolveDbName(): string {
  const raw = process.env.DATABASE_URL
  if (!raw) return 'neondb'
  try {
    const parsed = new URL(raw)
    return parsed.pathname.replace(/^\//, '') || 'neondb'
  } catch {
    return 'neondb'
  }
}

export function getRealtimeUrl(): string | null {
  const url = process.env.NEON_REALTIME_URL?.trim()
  return url || null
}

export function isRealtimeConfigured(): boolean {
  return Boolean(process.env.NEON_REALTIME_URL?.trim() && process.env.NEON_REALTIME_SECRET?.trim())
}

function createServer(secret: string) {
  return createRealtime({
    secret,
    db: resolveDbName(),
    adapter: drizzleAdapter(),
    debugMode: process.env.NODE_ENV === 'development',
  })
}

let cachedRealtime: ReturnType<typeof createServer> | null = null

function getRealtimeServer() {
  const secret = process.env.NEON_REALTIME_SECRET?.trim()
  if (!secret) return null
  if (!cachedRealtime) {
    cachedRealtime = createServer(secret)
  }
  return cachedRealtime
}

export type OrdersSignalRow = {
  id: string
  orders_version: number
}

/**
 * Seals a minimal single-row signal query scoped strictly to one restaurant.
 * Zero PII travels over WebSockets — clients fetch hydrated rows only when `orders_version` bumps.
 */
export async function sealOrdersSignal(restaurantId: string) {
  const realtime = getRealtimeServer()
  if (!realtime) return null

  const query = db
    .select({
      id: restaurants.id,
      orders_version: sql<number>`${restaurants.ordersVersion}`.as('orders_version'),
    })
    .from(restaurants)
    .where(eq(restaurants.id, restaurantId))

  return realtime.query(query).seal()
}
