-- T-PD-05 finding 3: when the optional second RPC endpoint (SOLANA_RPC_URL_2) disagrees with the first about a transaction's status,
-- slot or effects, nothing is granted and the case is kept here for reconciliation. Never deleted by housekeeping. No URL is stored.
CREATE TABLE rpc_disagreements (
  signature   TEXT    NOT NULL,
  purpose     TEXT    NOT NULL,              -- 'payment' or 'capital'
  address     TEXT    NOT NULL,
  detail      TEXT    NOT NULL,
  first_ts    INTEGER NOT NULL,
  last_ts     INTEGER NOT NULL,
  seen        INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (signature, purpose)
);
