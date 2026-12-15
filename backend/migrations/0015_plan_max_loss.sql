-- T-PD-30 finding 2: the plan's loss limit sent with a paper order (null when none was sent). Additive.
ALTER TABLE orders ADD COLUMN max_loss_micro_usd INTEGER;
