-- T-PD-37 finding 1: one signing attempt per paid restart note. Additive.
-- reserve_attempt / reserve_ts: the attempt that may sign this note and when it reserved it.
-- reported_ts: when a transaction was first reported for this note; once set, the reservation no longer lapses after 600 s.
ALTER TABLE capital_nonces ADD COLUMN reserve_attempt TEXT;
ALTER TABLE capital_nonces ADD COLUMN reserve_ts INTEGER;
ALTER TABLE capital_nonces ADD COLUMN reported_ts INTEGER;
