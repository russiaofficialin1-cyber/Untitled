-- =============================================================
-- KRYOFALCON migration 024: automatic quotation settings
-- Additive only. Prices, carton sizes and tax stay admin-controlled.
-- =============================================================

INSERT IGNORE INTO system_settings (setting_key, setting_value, group_name, description)
VALUES ('quotation_config',
        '{"min_cartons":20,"tax_rate":0,"valid_days":7,"tax_note":"Tax applies only when the Admin sets a rate."}',
        'settings', 'Automatic quotation settings');

ALTER TABLE quotations
  MODIFY COLUMN status VARCHAR(30) NOT NULL DEFAULT 'requested';
