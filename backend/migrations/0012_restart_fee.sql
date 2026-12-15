-- T-PD-13: a 5 USDC fee on every kill-switch restart (journey 2 and later), paid in the commitment transaction itself.
-- Additive only. The fee terms are fixed on the nonce when the challenge is issued, and the fee paid is kept on the journey's
-- commitment (its transaction signature is already stored there). Null means no fee (journey 1, legacy, or the fee switched off).
ALTER TABLE capital_nonces ADD COLUMN restart_fee_base_units TEXT;
ALTER TABLE capital_nonces ADD COLUMN restart_fee_recipient TEXT;
ALTER TABLE capital_nonces ADD COLUMN restart_fee_token_account TEXT;
ALTER TABLE capital_commitments ADD COLUMN restart_fee_base_units TEXT;
