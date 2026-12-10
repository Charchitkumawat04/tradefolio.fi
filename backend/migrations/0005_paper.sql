-- T-A4-02: paper ledger. One account row per wallet holds the integer ledger and the single active order's engine state,
-- so a state transition is one guarded UPDATE. `orders` rows are projections for listing and idempotency.
CREATE TABLE paper_accounts (
  address     TEXT PRIMARY KEY,
  epoch       INTEGER NOT NULL DEFAULT 0,       -- incremented by reset; the portfolio lists the current epoch
  starting_cash_micro_usd INTEGER NOT NULL,
  ledger_json TEXT    NOT NULL,
  active_json TEXT,                             -- { order: PaperOrder, meta } while an order is PENDING or OPEN
  version     INTEGER NOT NULL DEFAULT 0,
  last_write  TEXT,
  updated_ts  INTEGER NOT NULL
);
ALTER TABLE orders ADD COLUMN epoch INTEGER NOT NULL DEFAULT 0;
ALTER TABLE orders ADD COLUMN cancel_reason TEXT;
CREATE INDEX idx_orders_epoch ON orders (address, epoch, created_ts DESC);
