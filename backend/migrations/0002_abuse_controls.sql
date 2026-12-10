-- T-A4-04: abuse controls (B01, B02). Counters and the single-flight lease live in D1 so they hold across Worker isolates.

-- Fixed-window counters. key = "<scope>:<subject>:<window index>"; increments are one atomic upsert.
CREATE TABLE rate_limits (
  key        TEXT PRIMARY KEY,
  count      INTEGER NOT NULL,
  expires_ts INTEGER NOT NULL
) WITHOUT ROWID;
CREATE INDEX idx_rate_limits_expires ON rate_limits (expires_ts);

-- One row per guarded upstream. lease_until: a refresh is in flight until then. cooldown_until: no new attempt before it.
CREATE TABLE upstream_state (
  name           TEXT PRIMARY KEY,
  lease_until    INTEGER NOT NULL DEFAULT 0,
  cooldown_until INTEGER NOT NULL DEFAULT 0,
  hour_bucket    INTEGER NOT NULL DEFAULT 0,
  hour_count     INTEGER NOT NULL DEFAULT 0,
  last_failure_ts INTEGER
);
INSERT INTO upstream_state (name) VALUES ('quote');
