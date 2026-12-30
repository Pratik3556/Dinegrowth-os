-- OPS-01: Order lifecycle, idempotency, stock reversal guards, and immutable order audit events
-- Additive, non-destructive migration. Safe to apply on live data.

ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS idempotency_key text,
  ADD COLUMN IF NOT EXISTS revision integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS exception_flag boolean NOT NULL DEFAULT false;

CREATE UNIQUE INDEX IF NOT EXISTS orders_restaurant_idempotency_key
  ON orders (restaurant_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS orders_restaurant_exception_idx
  ON orders (restaurant_id, exception_flag, created_at DESC)
  WHERE exception_flag = true;

ALTER TABLE order_items
  ADD COLUMN IF NOT EXISTS stock_deducted boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS stock_restored_qty integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS waste_qty integer NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS order_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  order_id uuid REFERENCES orders(id) ON DELETE SET NULL,
  session_id uuid REFERENCES table_sessions(id) ON DELETE SET NULL,
  event_type text NOT NULL,
  from_status text,
  to_status text,
  actor_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  actor_role text,
  actor_name text,
  reason text,
  requires_approval boolean NOT NULL DEFAULT false,
  approved_by_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  approved_at timestamptz,
  amount_delta_inr integer NOT NULL DEFAULT 0,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS order_events_restaurant_created_idx
  ON order_events (restaurant_id, created_at DESC);

CREATE INDEX IF NOT EXISTS order_events_order_created_idx
  ON order_events (order_id, created_at DESC);

CREATE INDEX IF NOT EXISTS order_events_session_created_idx
  ON order_events (session_id, created_at DESC);

CREATE INDEX IF NOT EXISTS order_events_restaurant_type_idx
  ON order_events (restaurant_id, event_type, created_at DESC);
