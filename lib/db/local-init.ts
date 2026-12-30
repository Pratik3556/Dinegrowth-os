import '../load-env'
import fs from 'node:fs'
import path from 'node:path'
import { PGlite } from '@electric-sql/pglite'

async function run() {
  if (process.env.DATABASE_URL?.trim()) {
    console.log('DATABASE_URL is set — skipping local embedded Postgres init.')
    return
  }

  const dataDir = path.join(process.cwd(), '.data', 'pgdata')
  fs.mkdirSync(dataDir, { recursive: true })

  const client = new PGlite(dataDir)
  try {
    const check = await client.query<{ exists: boolean }>(
      `select exists (
         select from information_schema.tables
         where table_schema = 'public' and table_name = 'restaurants'
       ) as exists`,
    )
    const alreadyMigrated = Boolean(check.rows[0]?.exists)

    if (!alreadyMigrated) {
      const migrationPath = path.join(process.cwd(), 'drizzle', '0000_init.sql')
      const rawSql = fs.readFileSync(migrationPath, 'utf8')
      const statements = rawSql
        .split('--> statement-breakpoint')
        .map((s) => s.trim())
        .filter(Boolean)

      console.log(`Applying ${statements.length} schema statements to local embedded Postgres...`)
      for (const stmt of statements) {
        await client.exec(stmt)
      }
      console.log('Schema ready.')
    } else {
      console.log('Local embedded Postgres schema already exists.')
    }

    // Apply additive OPS-01 migration safely on local PGlite dev DB
    const ops01Path = path.join(process.cwd(), 'drizzle', '0001_ops01_order_lifecycle.sql')
    if (fs.existsSync(ops01Path)) {
      await client.exec(fs.readFileSync(ops01Path, 'utf8'))
    }

    const seeded = await client.query<{ count: string }>(
      `select count(*)::text as count from restaurants where slug = 'dinegrowth-example'`,
    )
    const needsSeed = Number(seeded.rows[0]?.count ?? 0) === 0
    await client.close()

    if (needsSeed) {
      console.log('Seeding example showcase (DineGrowth Example)...')
      const { execFileSync } = await import('node:child_process')
      const seedScript = path.join(process.cwd(), 'lib', 'db', 'seed.ts')
      execFileSync(process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm', ['exec', 'tsx', seedScript], {
        stdio: 'inherit',
        shell: process.platform === 'win32',
      })
    } else {
      console.log('Demo restaurant already seeded.')
    }
  } catch (error) {
    await client.close().catch(() => {})
    throw error
  }
}

run().catch((err) => {
  console.error('Local DB init failed:', err)
  process.exit(1)
})
