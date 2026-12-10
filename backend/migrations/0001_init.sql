-- tradefolio.fi backend schema v1. Prices are integer micro-USD. Timestamps are UNIX seconds, UTC.

CREATE TABLE candles (
  market_id     TEXT    NOT NULL,
  open_ts       INTEGER NOT NULL,
  close_ts      INTEGER NOT NULL,
  o             INTEGER NOT NULL,
  h             INTEGER NOT NULL,
  l             INTEGER NOT NULL,
  c             INTEGER NOT NULL,
  v             INTEGER,                 -- micro-USD traded in the bar; NULL where the source has no per-bar volume
  is_flat       INTEGER NOT NULL DEFAULT 0 CHECK (is_flat IN (0, 1)), -- o=h=l=c, derived at write time; invalid for signals
  first_seen_ts INTEGER NOT NULL,        -- when this system first stored the row
  PRIMARY KEY (market_id, open_ts)
) WITHOUT ROWID;
CREATE INDEX idx_candles_close ON candles (market_id, close_ts);

-- A closed bar is never silently rewritten: a later disagreeing fetch lands here and the stored row is kept.
CREATE TABLE candle_revisions (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  market_id TEXT    NOT NULL,
  open_ts   INTEGER NOT NULL,
  seen_ts   INTEGER NOT NULL,
  old_o INTEGER NOT NULL, old_h INTEGER NOT NULL, old_l INTEGER NOT NULL, old_c INTEGER NOT NULL, old_v INTEGER,
  new_o INTEGER NOT NULL, new_h INTEGER NOT NULL, new_l INTEGER NOT NULL, new_c INTEGER NOT NULL, new_v INTEGER
);
CREATE INDEX idx_revisions_market ON candle_revisions (market_id, open_ts);

CREATE TABLE ingest_runs (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  market_id        TEXT    NOT NULL,
  started_ts       INTEGER NOT NULL,
  finished_ts      INTEGER NOT NULL,
  status           TEXT    NOT NULL CHECK (status IN ('ok', 'error')),
  http_status      INTEGER,
  attempts         INTEGER NOT NULL DEFAULT 1,
  rows_fetched     INTEGER NOT NULL DEFAULT 0,
  rows_inserted    INTEGER NOT NULL DEFAULT 0,
  rows_unchanged   INTEGER NOT NULL DEFAULT 0,
  rows_dropped_forming INTEGER NOT NULL DEFAULT 0,
  revisions        INTEGER NOT NULL DEFAULT 0,
  error            TEXT                   -- short sanitized message, never a URL with credentials
);
CREATE INDEX idx_ingest_market ON ingest_runs (market_id, id);

-- Server-side cache for the live quote (one row per coin). Never read by candle, fill or ledger code.
CREATE TABLE quote_cache (
  coin_id           TEXT PRIMARY KEY,
  price             INTEGER NOT NULL,   -- micro-USD per 1 base unit
  change_24h_bp     INTEGER,            -- basis points as reported by CoinGecko; NULL if absent
  source_updated_ts INTEGER NOT NULL,   -- CoinGecko last_updated_at
  fetched_ts        INTEGER NOT NULL
);

CREATE TABLE auth_nonces (
  nonce      TEXT PRIMARY KEY,
  address    TEXT    NOT NULL,
  message    TEXT    NOT NULL,
  issued_ts  INTEGER NOT NULL,
  expires_ts INTEGER NOT NULL,
  used_ts    INTEGER
);
CREATE INDEX idx_nonces_address ON auth_nonces (address, issued_ts);

CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,           -- hex SHA-256 of the bearer token; the token itself is never stored
  address    TEXT    NOT NULL,
  created_ts INTEGER NOT NULL,
  expires_ts INTEGER NOT NULL,
  revoked_ts INTEGER
);
CREATE INDEX idx_sessions_address ON sessions (address);

CREATE TABLE challenges (
  id               TEXT PRIMARY KEY,
  position         INTEGER NOT NULL,     -- serving order (seeded shuffle; does not reveal chronology)
  market_id        TEXT    NOT NULL,
  cutoff_ts        INTEGER NOT NULL,     -- close time of the last visible bar (real UNIX time; withheld until reveal)
  horizon_bars     INTEGER NOT NULL,
  visible_json     TEXT    NOT NULL,     -- 72 bars, [open_ts, close_ts, o, h, l, c] with real timestamps
  future_json      TEXT    NOT NULL,     -- 24 outcome bars, same shape
  actual           TEXT    NOT NULL CHECK (actual IN ('UP', 'DOWN', 'FLAT')),
  change_pct       REAL    NOT NULL,
  explanation_json TEXT    NOT NULL,
  seed_label       TEXT    NOT NULL
);
CREATE INDEX idx_challenges_position ON challenges (position);

CREATE TABLE challenge_attempts (
  attempt_id    TEXT PRIMARY KEY,
  challenge_id  TEXT    NOT NULL REFERENCES challenges (id),
  choice        TEXT    NOT NULL CHECK (choice IN ('UP', 'DOWN', 'SKIP')),
  result        TEXT    NOT NULL,
  created_ts    INTEGER NOT NULL
);

-- Append-only public record. Published fields never change; resolution fields are written once.
CREATE TABLE signals (
  id               TEXT PRIMARY KEY,
  published_ts     INTEGER NOT NULL,
  observed_ts      INTEGER NOT NULL,
  strategy_version TEXT    NOT NULL,
  config_digest    TEXT    NOT NULL,
  data_cutoff_ts   INTEGER NOT NULL,
  market_id        TEXT    NOT NULL,
  direction        TEXT    NOT NULL CHECK (direction IN ('LONG', 'SHORT')),
  entry_policy     TEXT    NOT NULL,
  sl_price         INTEGER NOT NULL,
  tp_price         INTEGER NOT NULL,
  horizon_bars     INTEGER NOT NULL,
  status           TEXT    NOT NULL DEFAULT 'PUBLISHED' CHECK (status IN ('PUBLISHED', 'OPEN', 'RESOLVED')),
  resolution       TEXT    CHECK (resolution IN ('TP', 'SL', 'TIMEOUT')),
  net_r            REAL,
  record_hash      TEXT    NOT NULL,
  commitment_cluster TEXT,
  commitment_tx      TEXT
);
CREATE INDEX idx_signals_published ON signals (published_ts DESC);

CREATE TRIGGER signals_no_delete BEFORE DELETE ON signals
BEGIN SELECT RAISE(ABORT, 'signals is append-only'); END;

CREATE TRIGGER signals_immutable BEFORE UPDATE ON signals
WHEN NEW.id IS NOT OLD.id OR NEW.published_ts IS NOT OLD.published_ts OR NEW.observed_ts IS NOT OLD.observed_ts
  OR NEW.strategy_version IS NOT OLD.strategy_version OR NEW.config_digest IS NOT OLD.config_digest
  OR NEW.data_cutoff_ts IS NOT OLD.data_cutoff_ts OR NEW.market_id IS NOT OLD.market_id
  OR NEW.direction IS NOT OLD.direction OR NEW.entry_policy IS NOT OLD.entry_policy
  OR NEW.sl_price IS NOT OLD.sl_price OR NEW.tp_price IS NOT OLD.tp_price
  OR NEW.horizon_bars IS NOT OLD.horizon_bars OR NEW.record_hash IS NOT OLD.record_hash
  OR (OLD.resolution IS NOT NULL AND (NEW.resolution IS NOT OLD.resolution OR NEW.net_r IS NOT OLD.net_r OR NEW.status IS NOT OLD.status))
BEGIN SELECT RAISE(ABORT, 'signals published fields are immutable; resolution is written once'); END;

-- Created now, used by the paper-ledger task.
CREATE TABLE ledger_events (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  address     TEXT    NOT NULL,
  kind        TEXT    NOT NULL,
  order_id    TEXT,
  ts          INTEGER NOT NULL,
  payload_json TEXT   NOT NULL
);
CREATE INDEX idx_ledger_address ON ledger_events (address, id);

CREATE TABLE orders (
  id               TEXT PRIMARY KEY,
  address          TEXT    NOT NULL,
  idempotency_key  TEXT    NOT NULL,
  status           TEXT    NOT NULL CHECK (status IN ('PENDING', 'OPEN', 'CLOSED', 'CANCELLED')),
  market_id        TEXT    NOT NULL,
  setup_id         TEXT,
  direction        TEXT    NOT NULL CHECK (direction IN ('LONG', 'SHORT')),
  notional_micro_usd INTEGER NOT NULL,
  qty_nano         INTEGER,
  sl_price         INTEGER NOT NULL,
  tp_price         INTEGER NOT NULL,
  horizon_bars     INTEGER NOT NULL,
  created_ts       INTEGER NOT NULL,
  entry_ts         INTEGER,
  entry_price      INTEGER,
  exit_ts          INTEGER,
  exit_price       INTEGER,
  exit_reason      TEXT,
  fees_micro_usd   INTEGER NOT NULL DEFAULT 0,
  pnl_micro_usd    INTEGER,
  close_requested  INTEGER NOT NULL DEFAULT 0,
  UNIQUE (address, idempotency_key)
);
CREATE INDEX idx_orders_address ON orders (address, created_ts);
