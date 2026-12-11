-- =============================================================
-- KRYOFALCON migration 020: centralized Image Library
-- Adds descriptive metadata to the existing uploaded_files table.
-- Existing rows are preserved; new columns are nullable/defaulted.
-- =============================================================

ALTER TABLE uploaded_files
  ADD COLUMN title       VARCHAR(190) NULL AFTER original_name,
  ADD COLUMN description VARCHAR(500) NULL AFTER title,
  ADD COLUMN alt_text    VARCHAR(190) NULL AFTER description,
  ADD COLUMN category    VARCHAR(60)  NOT NULL DEFAULT 'other' AFTER purpose,
  ADD COLUMN is_active   TINYINT(1)   NOT NULL DEFAULT 1 AFTER category,
  ADD COLUMN sort_order  INT          NOT NULL DEFAULT 0 AFTER is_active,
  ADD KEY idx_uf_category (category),
  ADD KEY idx_uf_purpose (purpose);
