-- T-PD-21: a recorded restart-fee receipt (reference 'restart:<nonce>') is a hold on the wallet's paid restarts until reconciliation
-- marks it resolved. Additive: existing rows stay open (unresolved), as they were never reconciled.
ALTER TABLE payment_reconciliation ADD COLUMN resolved_ts INTEGER;
CREATE INDEX payment_reconciliation_open ON payment_reconciliation (address) WHERE resolved_ts IS NULL;
