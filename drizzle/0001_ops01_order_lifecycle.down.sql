-- Rollback for OPS-01: Order lifecycle, idempotency, stock reversal guards, and audit events.
-- WARNING: Dropping order_events removes historical audit logs. Export order_events first if needed.

DROP TABLE IF EXISTS order_events;

ALTER TABLE order_items
  DROP COLUMN IF EXISTS waste_qty,
  DROP COLUMN IF EXISTS stock_restored_qty,
  DROP COLUMN IF EXISTS stock_deducted;

DROP INDEX IF EXISTS orders_restaurant_exception_idx;
DROP INDEX IF EXISTS orders_restaurant_idempotency_key;

ALTER TABLE orders
  DROP COLUMN IF EXISTS exception_flag,
  DROP COLUMN IF EXISTS revision,
  DROP COLUMN IF EXISTS idempotency_key;
