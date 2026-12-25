import '../lib/load-env'
import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { and, eq } from 'drizzle-orm'
import { db, pool } from '@/lib/db'
import { restaurants, trackingEvents, users, vouchers } from '@/lib/db/schema'
import { redeemVoucherForOutlet } from '@/lib/services/vouchers'

const hasDatabase = Boolean(process.env.DATABASE_URL)
const suffix = randomUUID().slice(0, 8)

let userAId = ''
let restaurantAId = ''
let restaurantBId = ''
let voucherA = ''
let voucherB = ''
let voucherConcurrent = ''

async function makeVoucher(restaurantId: string, code: string) {
  await db.insert(vouchers).values({
    restaurantId,
    code,
    title: 'Test dessert voucher',
    description: 'Integration test voucher',
    expiresAt: new Date(Date.now() + 7 * 86_400_000),
  })
}

describe.skipIf(!hasDatabase)('voucher redemption — idempotency and tenant isolation (Neon)', () => {
  beforeAll(async () => {
    const [user] = await db
      .insert(users)
      .values({ email: `it-${suffix}@dinegrowth.test`, name: 'Integration Test' })
      .returning()
    userAId = user!.id

    const rows = await db
      .insert(restaurants)
      .values([
        {
          slug: `it-a-${suffix}`,
          name: 'Integration Outlet A',
          city: 'Bengaluru',
          cuisine: 'Test',
          phone: '+919845000001',
          whatsappNumber: '+919845000001',
          notificationEmail: `it-${suffix}@dinegrowth.test`,
        },
        {
          slug: `it-b-${suffix}`,
          name: 'Integration Outlet B',
          city: 'Bengaluru',
          cuisine: 'Test',
          phone: '+919845000002',
          whatsappNumber: '+919845000002',
          notificationEmail: `it-${suffix}@dinegrowth.test`,
        },
      ])
      .returning()
    restaurantAId = rows[0]!.id
    restaurantBId = rows[1]!.id

    voucherA = `DG-A${suffix.slice(0, 2).toUpperCase()}`
    voucherB = `DG-B${suffix.slice(0, 2).toUpperCase()}`
    voucherConcurrent = `DG-C${suffix.slice(0, 2).toUpperCase()}`
    await makeVoucher(restaurantAId, voucherA)
    await makeVoucher(restaurantBId, voucherB)
    await makeVoucher(restaurantAId, voucherConcurrent)
  })

  afterAll(async () => {
    await db.delete(restaurants).where(eq(restaurants.id, restaurantAId))
    await db.delete(restaurants).where(eq(restaurants.id, restaurantBId))
    await db.delete(users).where(eq(users.id, userAId))
    await pool.end()
  })

  it('redeems an active voucher once for its own outlet', async () => {
    const first = await redeemVoucherForOutlet({ restaurantId: restaurantAId, userId: userAId, rawCode: voucherA })
    expect(first.ok).toBe(true)
    if (first.ok) {
      expect(first.voucher.code).toBe(voucherA)
      expect(first.voucher.title).toBe('Test dessert voucher')
    }

    const [row] = await db.select().from(vouchers).where(eq(vouchers.code, voucherA))
    expect(row?.status).toBe('redeemed')
    expect(row?.redeemedAt).toBeInstanceOf(Date)
    expect(row?.redeemedByUserId).toBe(userAId)
  })

  it('rejects a second redemption of the same code (idempotency)', async () => {
    const second = await redeemVoucherForOutlet({ restaurantId: restaurantAId, userId: userAId, rawCode: 'dg ' + voucherA.slice(3).toLowerCase() })
    expect(second.ok).toBe(false)
    if (!second.ok) expect(second.error).toContain('already redeemed')

    const events = await db
      .select()
      .from(trackingEvents)
      .where(and(eq(trackingEvents.restaurantId, restaurantAId), eq(trackingEvents.type, 'voucher_redemption')))
    const forVoucher = events.filter((event) => (event.metadata as { code?: string }).code === voucherA)
    expect(forVoucher).toHaveLength(1)
  })

  it('does not let outlet A redeem outlet B’s voucher (tenant isolation)', async () => {
    const crossTenant = await redeemVoucherForOutlet({ restaurantId: restaurantAId, userId: userAId, rawCode: voucherB })
    expect(crossTenant.ok).toBe(false)
    if (!crossTenant.ok) expect(crossTenant.error).toContain('not a voucher for this outlet')

    const [rowB] = await db.select().from(vouchers).where(eq(vouchers.code, voucherB))
    expect(rowB?.status).toBe('active')
    expect(rowB?.redeemedAt).toBeNull()

    const unknown = await redeemVoucherForOutlet({ restaurantId: restaurantBId, userId: userAId, rawCode: 'DG-ZZZZ' })
    expect(unknown.ok).toBe(false)
  })

  it('lets exactly one of two concurrent redemptions win', async () => {
    const [a, b] = await Promise.all([
      redeemVoucherForOutlet({ restaurantId: restaurantAId, userId: userAId, rawCode: voucherConcurrent }),
      redeemVoucherForOutlet({ restaurantId: restaurantAId, userId: userAId, rawCode: voucherConcurrent }),
    ])
    const winners = [a, b].filter((result) => result.ok)
    const losers = [a, b].filter((result) => !result.ok)
    expect(winners).toHaveLength(1)
    expect(losers).toHaveLength(1)
  })
})

describe.skipIf(hasDatabase)('tenancy integration suite', () => {
  it('is skipped because DATABASE_URL is not configured', () => {
    expect(hasDatabase).toBe(false)
  })
})
