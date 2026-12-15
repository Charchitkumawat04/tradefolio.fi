-- T-PD-03 part A: fixed paper capital, committed by the wallet, in numbered journeys.
-- A journey starts from one capital commitment and then never changes. The only way to start over is the kill switch: a new
-- commitment for journey N+1, after which journey N is closed and kept as a read-only summary. No semicolon in any comment here,
-- a test splits this file on them.

-- Issued commitment messages, consumed once.
CREATE TABLE capital_nonces (
  nonce            TEXT    PRIMARY KEY,
  address          TEXT    NOT NULL,
  journey          INTEGER NOT NULL CHECK (journey >= 1),
  amount_micro_usd INTEGER NOT NULL CHECK (amount_micro_usd > 0),
  message          TEXT    NOT NULL,
  issued_ts        INTEGER NOT NULL,
  expires_ts       INTEGER NOT NULL,
  used_ts          INTEGER
);
CREATE INDEX idx_capital_nonces_expires ON capital_nonces (expires_ts);

-- One row per wallet and journey. nonce, message, signature and tx_signature are null for a legacy row.
CREATE TABLE capital_commitments (
  address          TEXT    NOT NULL,
  journey          INTEGER NOT NULL CHECK (journey >= 1),
  amount_micro_usd INTEGER NOT NULL CHECK (amount_micro_usd > 0),
  committed_ts     INTEGER NOT NULL,
  nonce            TEXT    UNIQUE,
  message          TEXT,
  signature        TEXT,
  tx_signature     TEXT    UNIQUE,
  legacy           INTEGER NOT NULL DEFAULT 0 CHECK (legacy IN (0, 1)),
  PRIMARY KEY (address, journey)
);
CREATE TRIGGER capital_commitments_fixed BEFORE UPDATE ON capital_commitments
BEGIN SELECT RAISE(ABORT, 'a capital commitment cannot be changed'); END;

-- The final figures of each ended journey. Never updated, never deleted.
CREATE TABLE journey_summaries (
  address                 TEXT    NOT NULL,
  journey                 INTEGER NOT NULL,
  epoch                   INTEGER,
  capital_micro_usd       INTEGER NOT NULL,
  started_ts              INTEGER NOT NULL,
  ended_ts                INTEGER NOT NULL,
  final_cash_micro_usd    INTEGER NOT NULL,
  final_equity_micro_usd  INTEGER NOT NULL,
  realized_pnl_micro_usd  INTEGER NOT NULL,
  fees_paid_micro_usd     INTEGER NOT NULL,
  orders_total            INTEGER NOT NULL,
  orders_open_at_end      INTEGER NOT NULL,
  PRIMARY KEY (address, journey)
);
CREATE TRIGGER journey_summaries_no_update BEFORE UPDATE ON journey_summaries
BEGIN SELECT RAISE(ABORT, 'journey summaries are read-only'); END;
CREATE TRIGGER journey_summaries_no_delete BEFORE DELETE ON journey_summaries
BEGIN SELECT RAISE(ABORT, 'journey summaries are never deleted'); END;

ALTER TABLE paper_accounts ADD COLUMN journey INTEGER NOT NULL DEFAULT 1;

-- Existing accounts keep working: committed at their starting cash (10,000 for every account so far), no signature, legacy.
INSERT OR IGNORE INTO capital_commitments (address, journey, amount_micro_usd, committed_ts, legacy)
SELECT address, 1, starting_cash_micro_usd, updated_ts, 1 FROM paper_accounts;
