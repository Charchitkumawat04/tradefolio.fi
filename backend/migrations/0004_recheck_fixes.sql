-- T-A4-05 (T-A6-02b): quote lease ownership, indexed expiry cleanup, run logs keyed by scheduled time, signal insert/update checks.

ALTER TABLE upstream_state ADD COLUMN lease_owner TEXT;

CREATE INDEX idx_nonces_expires ON auth_nonces (expires_ts);
CREATE INDEX idx_sessions_expires ON sessions (expires_ts);

-- A retried scheduled event updates its own log row instead of appending a new one (B08).
ALTER TABLE ingest_runs ADD COLUMN scheduled_ts INTEGER;
CREATE UNIQUE INDEX idx_ingest_scheduled ON ingest_runs (market_id, scheduled_ts);

-- Contract v0.4.1 adds GAP and NO_FILL resolutions; SQLite cannot alter a CHECK, so the table is rebuilt (rows are copied as they are).
CREATE TABLE signals_new (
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
  resolution       TEXT    CHECK (resolution IN ('TP', 'SL', 'TIMEOUT', 'GAP', 'NO_FILL')),
  net_r            REAL,
  record_hash      TEXT    NOT NULL,
  commitment_cluster TEXT,
  commitment_tx      TEXT,
  rule_id TEXT, rule_name TEXT, setup_id TEXT,
  evidence_grade TEXT CHECK (evidence_grade IN ('EVIDENCE_QUALIFIED', 'NO_EDGE', 'INSUFFICIENT_EVIDENCE', 'PENDING')),
  trigger_close_ts INTEGER, reference_entry_ts INTEGER, reference_entry_price INTEGER, sl_pct REAL, tp_pct REAL,
  outcomes_json TEXT, indicators_json TEXT, forward_band_json TEXT, resolved_ts INTEGER, disclaimer TEXT
);
INSERT INTO signals_new (id, published_ts, observed_ts, strategy_version, config_digest, data_cutoff_ts, market_id, direction, entry_policy, sl_price, tp_price,
  horizon_bars, status, resolution, net_r, record_hash, commitment_cluster, commitment_tx, rule_id, rule_name, setup_id, evidence_grade, trigger_close_ts,
  reference_entry_ts, reference_entry_price, sl_pct, tp_pct, outcomes_json, indicators_json, forward_band_json, resolved_ts, disclaimer)
SELECT id, published_ts, observed_ts, strategy_version, config_digest, data_cutoff_ts, market_id, direction, entry_policy, sl_price, tp_price,
  horizon_bars, status, resolution, net_r, record_hash, commitment_cluster, commitment_tx, rule_id, rule_name, setup_id, evidence_grade, trigger_close_ts,
  reference_entry_ts, reference_entry_price, sl_pct, tp_pct, outcomes_json, indicators_json, forward_band_json, resolved_ts, disclaimer
FROM signals;
DROP TABLE signals;
ALTER TABLE signals_new RENAME TO signals;
CREATE INDEX idx_signals_published ON signals (published_ts DESC);
CREATE INDEX idx_signals_market ON signals (market_id, published_ts DESC);
CREATE UNIQUE INDEX idx_signals_trigger ON signals (market_id, rule_id, trigger_close_ts);
CREATE TRIGGER signals_no_delete BEFORE DELETE ON signals
BEGIN SELECT RAISE(ABORT, 'signals is append-only'); END;

-- Insert-time checks for new signal rows (R05, B11). Rows written by the job always satisfy these.
-- Upgrade check before deploying onto a populated database (rows from before 0003 have NULL rule_id and are not served as signals by the job):
--   SELECT COUNT(*) FROM signals WHERE rule_id IS NULL;   -- inventory; quarantine or version them, do not invent evidence
CREATE TRIGGER signals_insert_check BEFORE INSERT ON signals
WHEN NEW.rule_id IS NULL OR NEW.rule_name IS NULL OR NEW.evidence_grade IS NULL OR NEW.trigger_close_ts IS NULL
  OR NEW.reference_entry_ts IS NULL OR NEW.sl_pct IS NULL OR NEW.tp_pct IS NULL OR NEW.disclaimer IS NULL OR NEW.indicators_json IS NULL
  OR NEW.evidence_grade = 'EVIDENCE_QUALIFIED'
  OR (NEW.status = 'RESOLVED') <> (NEW.resolved_ts IS NOT NULL)
  OR (NEW.status = 'RESOLVED') <> (NEW.resolution IS NOT NULL)
  OR (NEW.commitment_cluster IS NULL) <> (NEW.commitment_tx IS NULL)
BEGIN SELECT RAISE(ABORT, 'signal row is incomplete or not allowed (required publication fields, resolved_ts iff RESOLVED, commitment pair, no EVIDENCE_QUALIFIED)'); END;

CREATE TRIGGER signals_immutable BEFORE UPDATE ON signals
WHEN NEW.id IS NOT OLD.id OR NEW.published_ts IS NOT OLD.published_ts OR NEW.observed_ts IS NOT OLD.observed_ts
  OR NEW.strategy_version IS NOT OLD.strategy_version OR NEW.config_digest IS NOT OLD.config_digest
  OR NEW.data_cutoff_ts IS NOT OLD.data_cutoff_ts OR NEW.market_id IS NOT OLD.market_id
  OR NEW.direction IS NOT OLD.direction OR NEW.entry_policy IS NOT OLD.entry_policy
  OR NEW.sl_price IS NOT OLD.sl_price OR NEW.tp_price IS NOT OLD.tp_price
  OR NEW.horizon_bars IS NOT OLD.horizon_bars OR NEW.record_hash IS NOT OLD.record_hash
  OR NEW.rule_id IS NOT OLD.rule_id OR NEW.rule_name IS NOT OLD.rule_name OR NEW.setup_id IS NOT OLD.setup_id
  OR NEW.evidence_grade IS NOT OLD.evidence_grade OR NEW.trigger_close_ts IS NOT OLD.trigger_close_ts
  OR NEW.reference_entry_ts IS NOT OLD.reference_entry_ts OR NEW.sl_pct IS NOT OLD.sl_pct OR NEW.tp_pct IS NOT OLD.tp_pct
  OR NEW.outcomes_json IS NOT OLD.outcomes_json OR NEW.indicators_json IS NOT OLD.indicators_json
  OR NEW.forward_band_json IS NOT OLD.forward_band_json OR NEW.disclaimer IS NOT OLD.disclaimer
  OR (OLD.reference_entry_price IS NOT NULL AND NEW.reference_entry_price IS NOT OLD.reference_entry_price)
  OR (OLD.resolved_ts IS NOT NULL AND NEW.resolved_ts IS NOT OLD.resolved_ts)
  OR (OLD.resolution IS NOT NULL AND (NEW.resolution IS NOT OLD.resolution OR NEW.net_r IS NOT OLD.net_r OR NEW.status IS NOT OLD.status))
  OR (OLD.commitment_cluster IS NOT NULL AND NEW.commitment_cluster IS NOT OLD.commitment_cluster)
  OR (OLD.commitment_tx IS NOT NULL AND NEW.commitment_tx IS NOT OLD.commitment_tx)
  OR (NEW.commitment_cluster IS NULL) <> (NEW.commitment_tx IS NULL)
  OR (CASE NEW.status WHEN 'PUBLISHED' THEN 0 WHEN 'OPEN' THEN 1 ELSE 2 END) < (CASE OLD.status WHEN 'PUBLISHED' THEN 0 WHEN 'OPEN' THEN 1 ELSE 2 END)
  OR (NEW.status = 'RESOLVED') <> (NEW.resolution IS NOT NULL)
  OR (NEW.status = 'RESOLVED') <> (NEW.resolved_ts IS NOT NULL)
  OR (NEW.net_r IS NOT NULL AND NEW.resolution IS NULL)
  OR NEW.evidence_grade = 'EVIDENCE_QUALIFIED'
BEGIN SELECT RAISE(ABORT, 'signals published fields are immutable; resolution, resolved_ts and commitment are written once'); END;
