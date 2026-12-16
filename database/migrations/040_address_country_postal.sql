-- =============================================================
-- KRYOFALCON migration 040: international address postal codes
-- Keeps all existing data. Widens user_addresses.pincode so non-Indian
-- postal codes fit, and stores the selected country on saved addresses.
-- Reversible: country can be dropped and pincode narrowed back to VARCHAR(6)
-- after checking that no longer values exist.
-- =============================================================

ALTER TABLE user_addresses
  MODIFY COLUMN pincode VARCHAR(20) NOT NULL,
  ADD COLUMN country VARCHAR(120) NULL AFTER state;
