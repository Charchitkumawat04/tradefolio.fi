-- T-A4-03 / T-A4-04 (B06, B11): signals v0.3 columns, one record per (market, rule, trigger), schema-enforced transitions.
ALTER TABLE signals ADD COLUMN rule_id TEXT;
ALTER TABLE signals ADD COLUMN rule_name TEXT;
ALTER TABLE signals ADD COLUMN setup_id TEXT;
ALTER TABLE signals ADD COLUMN evidence_grade TEXT CHECK (evidence_grade IN ('EVIDENCE_QUALIFIED', 'NO_EDGE', 'INSUFFICIENT_EVIDENCE', 'PENDING'));
ALTER TABLE signals ADD COLUMN trigger_close_ts INTEGER;
ALTER TABLE signals ADD COLUMN reference_entry_ts INTEGER;
ALTER TABLE signals ADD COLUMN reference_entry_price INTEGER;   -- set once, when the entry bar's open is known
ALTER TABLE signals ADD COLUMN sl_pct REAL;
ALTER TABLE signals ADD COLUMN tp_pct REAL;
ALTER TABLE signals ADD COLUMN outcomes_json TEXT;
ALTER TABLE signals ADD COLUMN indicators_json TEXT;
ALTER TABLE signals ADD COLUMN forward_band_json TEXT;
ALTER TABLE signals ADD COLUMN resolved_ts INTEGER;
ALTER TABLE signals ADD COLUMN disclaimer TEXT;

-- Idempotent publication: a trigger of a rule on a market at a given close is recorded once.
CREATE UNIQUE INDEX idx_signals_trigger ON signals (market_id, rule_id, trigger_close_ts);
CREATE INDEX idx_signals_market ON signals (market_id, published_ts DESC);

DROP TRIGGER signals_immutable;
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
  -- write-once fields: NULL -> value is allowed once, never changed after
  OR (OLD.reference_entry_price IS NOT NULL AND NEW.reference_entry_price IS NOT OLD.reference_entry_price)
  OR (OLD.resolved_ts IS NOT NULL AND NEW.resolved_ts IS NOT OLD.resolved_ts)
  OR (OLD.resolution IS NOT NULL AND (NEW.resolution IS NOT OLD.resolution OR NEW.net_r IS NOT OLD.net_r OR NEW.status IS NOT OLD.status))
  -- commitment is first-write-wins (B11)
  OR (OLD.commitment_cluster IS NOT NULL AND NEW.commitment_cluster IS NOT OLD.commitment_cluster)
  OR (OLD.commitment_tx IS NOT NULL AND NEW.commitment_tx IS NOT OLD.commitment_tx)
  -- status only moves forward, and resolution fields exist only on RESOLVED rows (B11)
  OR (CASE NEW.status WHEN 'PUBLISHED' THEN 0 WHEN 'OPEN' THEN 1 ELSE 2 END) < (CASE OLD.status WHEN 'PUBLISHED' THEN 0 WHEN 'OPEN' THEN 1 ELSE 2 END)
  OR (NEW.status = 'RESOLVED' AND NEW.resolution IS NULL)
  OR (NEW.resolution IS NOT NULL AND NEW.status <> 'RESOLVED')
  OR (NEW.net_r IS NOT NULL AND NEW.resolution IS NULL)
BEGIN SELECT RAISE(ABORT, 'signals published fields are immutable; resolution and commitment are written once'); END;
