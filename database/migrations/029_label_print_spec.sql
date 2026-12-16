-- =============================================================
-- KRYOFALCON migration 029: label print specification
-- Additive only.
--
-- Each bottle size can now carry the physical print data a press needs:
-- trim size (label_width_mm / label_height_mm from migration 022), bleed,
-- safe area, and an explicit owner/vendor confirmation. The confirmation
-- stays 'pending' until a real specification is entered — nothing is
-- guessed here.
--
-- A design also gets a production-approval record. Production approval is
-- separate from artwork review: it is the point where the whole print data
-- set (size, bleed, safe area, company/legal lines) is known and checked.
-- =============================================================

ALTER TABLE bottle_sizes
  ADD COLUMN label_bleed_mm       DECIMAL(5,2) NULL AFTER label_height_mm,
  ADD COLUMN label_safe_mm        DECIMAL(5,2) NULL AFTER label_bleed_mm,
  ADD COLUMN print_spec_status    VARCHAR(20) NOT NULL DEFAULT 'pending' AFTER label_safe_mm,
  ADD COLUMN print_spec_verified_at DATETIME NULL AFTER print_spec_status,
  ADD COLUMN print_spec_note      VARCHAR(255) NULL AFTER print_spec_verified_at;

ALTER TABLE custom_designs
  ADD COLUMN production_approved_at DATETIME NULL,
  ADD COLUMN production_approved_by INT UNSIGNED NULL,
  ADD COLUMN production_check_json JSON NULL;
