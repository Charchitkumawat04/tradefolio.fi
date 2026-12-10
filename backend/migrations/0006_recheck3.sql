-- T-A4-08 (T3-02, T3-03): idempotency receipts outlive finished orders; cleanup selectors are indexed; job status is visible.
CREATE TABLE idempotency_receipts (
  address    TEXT    NOT NULL,
  key        TEXT    NOT NULL,
  order_id   TEXT    NOT NULL,
  created_ts INTEGER NOT NULL,
  order_json TEXT,                 -- the final projection, copied here when the finished order is pruned
  PRIMARY KEY (address, key)
) WITHOUT ROWID;
INSERT OR IGNORE INTO idempotency_receipts (address, key, order_id, created_ts) SELECT address, idempotency_key, id, created_ts FROM orders;
CREATE INDEX idx_receipts_created ON idempotency_receipts (created_ts);
CREATE INDEX idx_ledger_ts ON ledger_events (ts);
CREATE INDEX idx_orders_created ON orders (created_ts);
CREATE INDEX idx_paper_accounts_updated ON paper_accounts (updated_ts);

-- One row per scheduled job: last run, outcome and a short detail (errors included), so failures are not silent.
CREATE TABLE job_status (
  name        TEXT PRIMARY KEY,
  last_run_ts INTEGER NOT NULL,
  status      TEXT    NOT NULL CHECK (status IN ('ok', 'error')),
  detail      TEXT
);
