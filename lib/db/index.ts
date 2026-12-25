import { drizzle as drizzleNeon } from 'drizzle-orm/neon-serverless'
import { drizzle as drizzlePg, type NodePgDatabase } from 'drizzle-orm/node-postgres'
import { Pool as NeonPool, neonConfig } from '@neondatabase/serverless'
import { Pool as PgPool } from 'pg'
import * as schema from './schema'

type AppDatabase = NodePgDatabase<typeof schema>

const globalForDb = globalThis as unknown as {
  dgPool?: PgPool
  dgDb?: AppDatabase
  dgDbUrl?: string
  dgPglite?: { close?: () => Promise<void> }
}

function isCloudflareWorker(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    typeof navigator.userAgent === 'string' &&
    navigator.userAgent.includes('Cloudflare-Workers')
  )
}

function isNeonUrl(url: string): boolean {
  return url.includes('neon.tech') || url.includes('neon.build')
}

function createLocalPgliteDb(): { db: AppDatabase; pool: PgPool } {
  // Dynamically loaded ONLY during local development when DATABASE_URL is absent,
  // keeping Cloudflare Workers production bundles free of PGlite WASM.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const nodeModule = require('node:module') as typeof import('node:module')
  const req = nodeModule.createRequire(import.meta.url)
  const { PGlite } = req('@electric-sql/pglite') as {
    PGlite: new (dataDir: string) => { close: () => Promise<void> }
  }
  const { drizzle: drizzlePglite } = req('drizzle-orm/pglite') as {
    drizzle: (client: unknown, opts: { schema: typeof schema }) => AppDatabase
  }
  const path = req('node:path') as typeof import('node:path')
  const fs = req('node:fs') as typeof import('node:fs')

  const dataDir = path.join(process.cwd(), '.data', 'pgdata')
  fs.mkdirSync(dataDir, { recursive: true })

  const client = new PGlite(dataDir)
  globalForDb.dgPglite = client

  const stubPool = {
    end: async () => {
      if (client.close) await client.close()
    },
  } as unknown as PgPool

  return { db: drizzlePglite(client, { schema }), pool: stubPool }
}

function resolveDatabase(): { db: AppDatabase; pool: PgPool } {
  const databaseUrl = process.env.DATABASE_URL?.trim()

  if (databaseUrl) {
    const onWorker = isCloudflareWorker()

    // On Cloudflare Workers, avoid reusing a frozen socket pool across isolates.
    if (onWorker || isNeonUrl(databaseUrl)) {
      if (typeof WebSocket !== 'undefined') {
        neonConfig.webSocketConstructor = WebSocket
      }
      const neonPool = new NeonPool({
        connectionString: databaseUrl,
        max: onWorker ? 1 : 5,
        ...(onWorker ? { maxUses: 1 } : {}),
      })
      const neonDb = drizzleNeon(neonPool, { schema }) as unknown as AppDatabase
      if (!onWorker) {
        if (globalForDb.dgDb && globalForDb.dgPool && globalForDb.dgDbUrl === databaseUrl) {
          return { db: globalForDb.dgDb, pool: globalForDb.dgPool }
        }
        globalForDb.dgPool = neonPool as unknown as PgPool
        globalForDb.dgDb = neonDb
        globalForDb.dgDbUrl = databaseUrl
      }
      return { db: neonDb, pool: neonPool as unknown as PgPool }
    }

    if (globalForDb.dgDb && globalForDb.dgPool && globalForDb.dgDbUrl === databaseUrl) {
      return { db: globalForDb.dgDb, pool: globalForDb.dgPool }
    }

    const pgPool = new PgPool({
      connectionString: databaseUrl,
      max: 5,
      idleTimeoutMillis: 20_000,
    })
    const pgDb = drizzlePg(pgPool, { schema })
    if (process.env.NODE_ENV !== 'production') {
      globalForDb.dgPool = pgPool
      globalForDb.dgDb = pgDb
      globalForDb.dgDbUrl = databaseUrl
    }
    return { db: pgDb, pool: pgPool }
  }

  if (process.env.NODE_ENV !== 'production' && !isCloudflareWorker()) {
    if (globalForDb.dgDb && globalForDb.dgPool && !globalForDb.dgDbUrl) {
      return { db: globalForDb.dgDb, pool: globalForDb.dgPool }
    }
    const local = createLocalPgliteDb()
    globalForDb.dgPool = local.pool
    globalForDb.dgDb = local.db
    globalForDb.dgDbUrl = ''
    return local
  }

  throw new Error(
    'DATABASE_URL is not configured. Add a PostgreSQL connection string (e.g. Neon free tier) in Cloudflare Workers Variables & Secrets.',
  )
}

/**
 * Lazy proxy so runtime secrets injected by Cloudflare Workers (process.env.DATABASE_URL)
 * are always read on demand instead of locked in at cold-start module evaluation time.
 */
export const db = new Proxy({} as AppDatabase, {
  get(_target, prop, receiver) {
    const activeDb = resolveDatabase().db
    const value = Reflect.get(activeDb as object, prop, receiver)
    return typeof value === 'function' ? value.bind(activeDb) : value
  },
})

export const pool = new Proxy({} as PgPool, {
  get(_target, prop, receiver) {
    const activePool = resolveDatabase().pool
    const value = Reflect.get(activePool as object, prop, receiver)
    return typeof value === 'function' ? value.bind(activePool) : value
  },
})

export * from './schema'
