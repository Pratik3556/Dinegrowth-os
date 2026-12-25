import { drizzle as drizzlePg, type NodePgDatabase } from 'drizzle-orm/node-postgres'
import { Pool } from 'pg'
import * as schema from './schema'

type AppDatabase = NodePgDatabase<typeof schema>

const globalForDb = globalThis as unknown as {
  dgPool?: Pool
  dgDb?: AppDatabase
  dgPglite?: { close?: () => Promise<void> }
}

function createLocalPgliteDb(): { db: AppDatabase; pool: Pool } {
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
  } as unknown as Pool

  return { db: drizzlePglite(client, { schema }), pool: stubPool }
}

function initDatabase(): { db: AppDatabase; pool: Pool } {
  if (globalForDb.dgDb && globalForDb.dgPool) {
    return { db: globalForDb.dgDb, pool: globalForDb.dgPool }
  }

  const databaseUrl = process.env.DATABASE_URL?.trim()
  if (databaseUrl) {
    const pool = new Pool({
      connectionString: databaseUrl,
      max: 5,
      idleTimeoutMillis: 20_000,
    })
    const db = drizzlePg(pool, { schema })
    if (process.env.NODE_ENV !== 'production') {
      globalForDb.dgPool = pool
      globalForDb.dgDb = db
    }
    return { db, pool }
  }

  if (process.env.NODE_ENV !== 'production') {
    const local = createLocalPgliteDb()
    globalForDb.dgPool = local.pool
    globalForDb.dgDb = local.db
    return local
  }

  // Fallback pool keeps build-time module evaluation safe before runtime env vars are bound.
  const pool = new Pool({ max: 1 })
  return { db: drizzlePg(pool, { schema }), pool }
}

const instance = initDatabase()

export const pool = instance.pool
export const db = instance.db
export * from './schema'
