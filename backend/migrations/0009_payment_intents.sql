-- T-PD-05 finding 7: one durable intent per purchase. A payment reference now carries the terms it was issued with (recipient,
-- its token account, mint, amount, decimals) and its expiry, so verification checks the payment against that intent and that time.
-- Rows issued before this migration have no terms and are treated as expired (none exist in production).
ALTER TABLE payment_references ADD COLUMN expires_ts INTEGER;
ALTER TABLE payment_references ADD COLUMN recipient TEXT;
ALTER TABLE payment_references ADD COLUMN recipient_ata TEXT;
ALTER TABLE payment_references ADD COLUMN mint TEXT;
ALTER TABLE payment_references ADD COLUMN amount TEXT;
ALTER TABLE payment_references ADD COLUMN decimals INTEGER;
ALTER TABLE payment_references ADD COLUMN symbol TEXT;
CREATE INDEX idx_payment_references_open ON payment_references (address, used_signature, expires_ts);

-- A second genuine payment for an intent that is already paid, or any other verified payment the backend could not grant
-- automatically. It grants nothing. The founder settles it by hand. Never deleted by housekeeping.
CREATE TABLE payment_reconciliation (
  signature   TEXT    PRIMARY KEY,
  address     TEXT    NOT NULL,
  reference   TEXT    NOT NULL,
  amount      TEXT    NOT NULL,
  paid_ts     INTEGER NOT NULL,
  reason      TEXT    NOT NULL,
  recorded_ts INTEGER NOT NULL
);
