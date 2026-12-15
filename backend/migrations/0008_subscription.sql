-- T-PD-03 part B: the 30-day entitlement, granted only after a verified on-chain payment. The backend never signs or moves funds.

-- One-time payment references handed out with the payment instructions, bound to the wallet. Housekeeping deletes them after 7 days.
CREATE TABLE payment_references (
  reference      TEXT    PRIMARY KEY,
  address        TEXT    NOT NULL,
  created_ts     INTEGER NOT NULL,
  used_signature TEXT,
  used_ts        INTEGER
);
CREATE INDEX idx_payment_references_address ON payment_references (address, created_ts);
CREATE INDEX idx_payment_references_created ON payment_references (created_ts);

-- Redeemed payments: wallet, signature, amount (token base units), time (block time) and expiry. Nothing else.
-- The signature is the primary key, so a payment is redeemed at most once.
CREATE TABLE subscription_payments (
  signature  TEXT    PRIMARY KEY,
  address    TEXT    NOT NULL,
  amount     TEXT    NOT NULL,
  paid_ts    INTEGER NOT NULL,
  expires_ts INTEGER NOT NULL
);
CREATE INDEX idx_subscription_payments_address ON subscription_payments (address, expires_ts);
