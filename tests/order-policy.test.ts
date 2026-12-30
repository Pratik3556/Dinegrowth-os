import fs from 'node:fs'
import path from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { describe, expect, it } from 'vitest'
import {
  checkOrderItemEdit,
  checkOrderTransition,
  checkPaidSessionAdjustment,
  computeStockReversalPlan,
  getInitialOrderStatus,
  normalizeIdempotencyKey,
  recalculateOrderTotals,
} from '@/lib/order-policy'
import { can } from '@/lib/permissions'

describe('OPS-01: order flow routing (waiter_verified, direct_to_kitchen, waiter_only)', () => {
  it('routes QR orders to pending_verification in waiter_verified mode', () => {
    expect(
      getInitialOrderStatus({
        source: 'qr',
        orderFlow: 'waiter_verified',
        enableWaiterPortal: true,
      }),
    ).toEqual({ ok: true, status: 'pending_verification' })
  })

  it('routes QR orders straight to sent_to_kitchen in direct_to_kitchen mode', () => {
    expect(
      getInitialOrderStatus({
        source: 'qr',
        orderFlow: 'direct_to_kitchen',
        enableWaiterPortal: true,
      }),
    ).toEqual({ ok: true, status: 'sent_to_kitchen' })
  })

  it('routes QR orders straight to sent_to_kitchen when waiter portal is disabled', () => {
    expect(
      getInitialOrderStatus({
        source: 'qr',
        orderFlow: 'waiter_verified',
        enableWaiterPortal: false,
      }),
    ).toEqual({ ok: true, status: 'sent_to_kitchen' })
  })

  it('blocks QR orders in waiter_only mode while allowing waiter-punched orders', () => {
    const qrRes = getInitialOrderStatus({
      source: 'qr',
      orderFlow: 'waiter_only',
      enableWaiterPortal: true,
    })
    expect(qrRes.ok).toBe(false)
    if (!qrRes.ok) expect(qrRes.statusCode).toBe(409)

    expect(
      getInitialOrderStatus({
        source: 'waiter',
        orderFlow: 'waiter_only',
        enableWaiterPortal: true,
      }),
    ).toEqual({ ok: true, status: 'sent_to_kitchen' })
  })
})

describe('OPS-01: unified transition policy & role enforcement', () => {
  it('blocks skipped steps and invalid backward/terminal transitions', () => {
    expect(
      checkOrderTransition({ fromStatus: 'pending_verification', toStatus: 'ready', role: 'owner' }).ok,
    ).toBe(false)
    expect(
      checkOrderTransition({ fromStatus: 'pending_verification', toStatus: 'served', role: 'owner' }).ok,
    ).toBe(false)
    expect(
      checkOrderTransition({ fromStatus: 'served', toStatus: 'sent_to_kitchen', role: 'owner' }).ok,
    ).toBe(false)
    expect(
      checkOrderTransition({ fromStatus: 'completed', toStatus: 'cancelled', role: 'owner', reason: 'test' }).ok,
    ).toBe(false)
    expect(
      checkOrderTransition({ fromStatus: 'cancelled', toStatus: 'preparing', role: 'owner' }).ok,
    ).toBe(false)
    expect(
      checkOrderTransition({ fromStatus: 'served', toStatus: 'completed', role: 'owner' }).ok,
    ).toBe(false)
  })

  it('enforces role boundaries for kitchen, waiter, host, manager, and owner', () => {
    expect(checkOrderTransition({ fromStatus: 'sent_to_kitchen', toStatus: 'preparing', role: 'kitchen' }).ok).toBe(true)
    expect(checkOrderTransition({ fromStatus: 'sent_to_kitchen', toStatus: 'preparing', role: 'waiter' }).ok).toBe(false)
    expect(checkOrderTransition({ fromStatus: 'ready', toStatus: 'served', role: 'waiter' }).ok).toBe(true)
    expect(checkOrderTransition({ fromStatus: 'ready', toStatus: 'served', role: 'kitchen' }).ok).toBe(false)
    expect(checkOrderTransition({ fromStatus: 'pending_verification', toStatus: 'sent_to_kitchen', role: 'host' }).ok).toBe(false)

    // Pre-prep cancel allowed for waiter WITH mandatory reason
    expect(
      checkOrderTransition({ fromStatus: 'pending_verification', toStatus: 'cancelled', role: 'waiter', reason: '' }).ok,
    ).toBe(false)
    expect(
      checkOrderTransition({ fromStatus: 'pending_verification', toStatus: 'cancelled', role: 'waiter', reason: 'Guest changed mind' }),
    ).toMatchObject({ ok: true, eventType: 'cancelled', requiresApproval: false })

    // Post-prep void BLOCKED for waiter & kitchen, ALLOWED for manager/owner with reason
    const waiterVoid = checkOrderTransition({
      fromStatus: 'preparing',
      toStatus: 'cancelled',
      role: 'waiter',
      reason: 'Wrong dish',
    })
    expect(waiterVoid.ok).toBe(false)
    if (!waiterVoid.ok) expect(waiterVoid.statusCode).toBe(403)

    const managerVoid = checkOrderTransition({
      fromStatus: 'preparing',
      toStatus: 'cancelled',
      role: 'manager',
      reason: 'Guest allergy reported',
    })
    expect(managerVoid).toMatchObject({ ok: true, eventType: 'voided', requiresApproval: true })

    expect(can('owner', 'orders:void')).toBe(true)
    expect(can('manager', 'orders:void')).toBe(true)
    expect(can('waiter', 'orders:void')).toBe(false)
    expect(can('kitchen', 'orders:void')).toBe(false)
    expect(can('host', 'orders:void')).toBe(false)
    expect(can('owner', 'orders:exceptions')).toBe(true)
    expect(can('manager', 'orders:exceptions')).toBe(true)
    expect(can('waiter', 'orders:exceptions')).toBe(false)
  })
})

describe('OPS-01: item edits, stock reversal anti-double-restore, and paid bills', () => {
  it('requires mandatory reason for reductions and manager role after prep starts', () => {
    expect(
      checkOrderItemEdit({ orderStatus: 'pending_verification', role: 'waiter', previousQty: 3, nextQty: 1, reason: '' }).ok,
    ).toBe(false)
    expect(
      checkOrderItemEdit({ orderStatus: 'pending_verification', role: 'waiter', previousQty: 3, nextQty: 1, reason: 'Guest asked for 1' }).ok,
    ).toBe(true)
    expect(
      checkOrderItemEdit({ orderStatus: 'preparing', role: 'waiter', previousQty: 2, nextQty: 1, reason: 'Reduce qty' }).ok,
    ).toBe(false)
    expect(
      checkOrderItemEdit({ orderStatus: 'preparing', role: 'manager', previousQty: 2, nextQty: 1, reason: 'Burned one plate' }),
    ).toMatchObject({ ok: true, requiresApproval: true, isException: true })
    expect(
      checkOrderItemEdit({ orderStatus: 'completed', role: 'owner', previousQty: 2, nextQty: 1, reason: 'Refund' }).ok,
    ).toBe(false)
  })

  it('restores unprepared stock once, records prepared/wasted as waste, and never double-restores', () => {
    // Unprepared stock-tracked item
    expect(
      computeStockReversalPlan({
        stockDeducted: true,
        orderedQty: 3,
        alreadyRestoredQty: 0,
        alreadyWastedQty: 0,
        removedQty: 2,
        isPrepared: false,
        markAsWaste: false,
      }),
    ).toEqual({ restoreQty: 2, wasteQty: 0 })

    // Re-running reversal on remaining qty cannot exceed orderedQty
    expect(
      computeStockReversalPlan({
        stockDeducted: true,
        orderedQty: 3,
        alreadyRestoredQty: 2,
        alreadyWastedQty: 0,
        removedQty: 3,
        isPrepared: false,
        markAsWaste: false,
      }),
    ).toEqual({ restoreQty: 1, wasteQty: 0 })

    // Completely already restored → 0 restored!
    expect(
      computeStockReversalPlan({
        stockDeducted: true,
        orderedQty: 3,
        alreadyRestoredQty: 3,
        alreadyWastedQty: 0,
        removedQty: 3,
        isPrepared: false,
        markAsWaste: false,
      }),
    ).toEqual({ restoreQty: 0, wasteQty: 0 })

    // Prepared / wasted item MUST go to waste, never sellable stock
    expect(
      computeStockReversalPlan({
        stockDeducted: true,
        orderedQty: 2,
        alreadyRestoredQty: 0,
        alreadyWastedQty: 0,
        removedQty: 2,
        isPrepared: true,
        markAsWaste: false,
      }),
    ).toEqual({ restoreQty: 0, wasteQty: 2 })
  })

  it('enforces paid-session adjustment rules and idempotency key validation', () => {
    expect(
      checkPaidSessionAdjustment({
        role: 'waiter',
        sessionStatus: 'closed',
        kind: 'refund',
        amountDeltaInr: -200,
        reason: 'Wrong item',
      }).ok,
    ).toBe(false)
    expect(
      checkPaidSessionAdjustment({
        role: 'manager',
        sessionStatus: 'open',
        kind: 'refund',
        amountDeltaInr: -200,
        reason: 'Wrong item',
      }).ok,
    ).toBe(false)
    expect(
      checkPaidSessionAdjustment({
        role: 'manager',
        sessionStatus: 'closed',
        kind: 'refund',
        amountDeltaInr: 200,
        reason: 'Must be negative',
      }).ok,
    ).toBe(false)
    expect(
      checkPaidSessionAdjustment({
        role: 'owner',
        sessionStatus: 'closed',
        kind: 'refund',
        amountDeltaInr: -250,
        reason: 'Comped delayed starter',
      }),
    ).toMatchObject({ ok: true, amountDeltaInr: -250 })

    expect(normalizeIdempotencyKey('qr_T1_3556_2_450_12345')).toBe('qr_T1_3556_2_450_12345')
    expect(normalizeIdempotencyKey('short')).toBeNull()
    expect(normalizeIdempotencyKey('bad key with spaces!!')).toBeNull()

    expect(
      recalculateOrderTotals({
        lines: [{ priceInrSnapshot: 200, quantity: 2 }, { priceInrSnapshot: 150, quantity: 1 }],
        gstPercent: 5,
        serviceChargePercent: 10,
      }),
    ).toEqual({ subtotalInr: 550, taxInr: 28, serviceChargeInr: 55, totalInr: 633 })
  })
})

describe('OPS-01: isolated PGlite migration, idempotency index & rollback', () => {
  it('applies 0001 migration, blocks duplicate idempotency_key inserts, and rolls back cleanly', async () => {
    const db = new PGlite()
    try {
      // Create minimal pre-OPS-01 base tables inside isolated in-memory PGlite (matches live schema)
      await db.exec(`
        CREATE TABLE restaurants (
          id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
          slug text NOT NULL UNIQUE,
          name text NOT NULL,
          city text NOT NULL,
          cuisine text NOT NULL,
          phone text NOT NULL,
          whatsapp_number text NOT NULL,
          notification_email text NOT NULL
        );
        CREATE TABLE users (
          id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
          email text NOT NULL UNIQUE
        );
        CREATE TABLE table_sessions (
          id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
          restaurant_id uuid NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
          table_label text NOT NULL,
          status text NOT NULL DEFAULT 'open'
        );
        CREATE TABLE orders (
          id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
          restaurant_id uuid NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
          session_id uuid REFERENCES table_sessions(id) ON DELETE SET NULL,
          table_label text NOT NULL,
          order_number text NOT NULL,
          status text NOT NULL DEFAULT 'pending_verification',
          total_inr integer NOT NULL DEFAULT 0,
          created_at timestamptz NOT NULL DEFAULT now()
        );
        CREATE TABLE order_items (
          id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
          order_id uuid NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
          restaurant_id uuid NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
          quantity integer NOT NULL DEFAULT 1,
          prepared boolean NOT NULL DEFAULT false
        );
      `)

      const upSql = fs.readFileSync(path.join(process.cwd(), 'drizzle', '0001_ops01_order_lifecycle.sql'), 'utf8')
      await db.exec(upSql)

      // Seed minimal tenant row
      const rRes = await db.query<{ id: string }>(
        `INSERT INTO restaurants (slug, name, city, cuisine, phone, whatsapp_number, notification_email)
         VALUES ('ops-test-a', 'OPS Test A', 'Pune', 'Indian', '+919999999991', '919999999991', 'a@test.local')
         RETURNING id`,
      )
      const restId = rRes.rows[0]!.id

      // First insert succeeds
      await db.query(
        `INSERT INTO orders (restaurant_id, table_label, order_number, idempotency_key)
         VALUES ($1, 'T1', 'ORD-001', 'idem_unique_key_1234')`,
        [restId],
      )

      // Second insert with same (restaurant_id, idempotency_key) MUST fail unique constraint!
      await expect(
        db.query(
          `INSERT INTO orders (restaurant_id, table_label, order_number, idempotency_key)
           VALUES ($1, 'T1', 'ORD-002', 'idem_unique_key_1234')`,
          [restId],
        ),
      ).rejects.toThrow()

      // Different tenant CAN use the same idempotency_key (tenant isolation)
      const r2Res = await db.query<{ id: string }>(
        `INSERT INTO restaurants (slug, name, city, cuisine, phone, whatsapp_number, notification_email)
         VALUES ('ops-test-b', 'OPS Test B', 'Mumbai', 'Cafe', '+919999999992', '919999999992', 'b@test.local')
         RETURNING id`,
      )
      await db.query(
        `INSERT INTO orders (restaurant_id, table_label, order_number, idempotency_key)
         VALUES ($1, 'T1', 'ORD-001', 'idem_unique_key_1234')`,
        [r2Res.rows[0]!.id],
      )

      // Down migration cleanly reverses OPS-01 schema additions
      const downSql = fs.readFileSync(path.join(process.cwd(), 'drizzle', '0001_ops01_order_lifecycle.down.sql'), 'utf8')
      await db.exec(downSql)

      const tableCheck = await db.query<{ exists: boolean }>(
        `SELECT EXISTS (SELECT FROM information_schema.tables WHERE table_name = 'order_events') AS exists`,
      )
      expect(tableCheck.rows[0]?.exists).toBe(false)
    } finally {
      await db.close()
    }
  })
})
