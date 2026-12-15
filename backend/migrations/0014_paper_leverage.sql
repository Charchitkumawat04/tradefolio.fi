-- T-PD-27: paper orders with leverage (virtual money only). Additive: existing orders are 1x with no liquidation price.
-- The side is the existing `direction` column (LONG / SHORT), so no separate side column is added.
ALTER TABLE orders ADD COLUMN leverage INTEGER NOT NULL DEFAULT 1;
ALTER TABLE orders ADD COLUMN liquidation_price INTEGER;
