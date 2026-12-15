-- T-PD-05 finding 5: the order count of an account's current epoch (journey) is kept on the account, so pruning old order rows can
-- never change a journey's lifetime totals. Cash, realized result and fees already live in ledger_json. Accounts that exist before
-- this migration start from the order rows still stored; rows pruned earlier cannot be recovered (stated in the T-PD-05 handoff).
ALTER TABLE paper_accounts ADD COLUMN epoch_orders INTEGER NOT NULL DEFAULT 0;
UPDATE paper_accounts SET epoch_orders = (SELECT COUNT(*) FROM orders o WHERE o.address = paper_accounts.address AND o.epoch = paper_accounts.epoch);
