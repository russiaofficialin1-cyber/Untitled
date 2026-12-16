-- =============================================================
-- KRYOFALCON migration 015: Theme Studio + secure Document Centre
-- Purely additive. Existing tables and records are preserved.
-- =============================================================

-- Theme Studio: every saved/published/restored theme is kept so the owner
-- can compare and roll back without a developer.
CREATE TABLE IF NOT EXISTS theme_history (
  id         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  theme_key  VARCHAR(30) NOT NULL DEFAULT 'published',  -- published | draft
  action     VARCHAR(30) NOT NULL,                      -- save_draft | publish | reset | restore
  label      VARCHAR(120) NULL,                         -- preset name at the time
  theme_json JSON NOT NULL,
  actor_id   INT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_th_created (created_at),
  CONSTRAINT fk_th_admin FOREIGN KEY (actor_id) REFERENCES admins(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Legal entities: multiple companies/proprietorships can coexist. Nothing is
-- marked registered until the owner records the real registration.
CREATE TABLE IF NOT EXISTS legal_entities (
  id                  INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  name                VARCHAR(190) NOT NULL,
  entity_type         VARCHAR(60) NOT NULL DEFAULT 'proprietorship', -- proprietorship | partnership | llp | private_limited | other
  registration_status VARCHAR(60) NOT NULL DEFAULT 'not_registered', -- not_registered | in_progress | registered
  pan                 VARCHAR(20) NULL,
  cin                 VARCHAR(30) NULL,
  gstin               VARCHAR(20) NULL,
  registered_address  VARCHAR(400) NULL,
  contact_email       VARCHAR(190) NULL,
  contact_phone       VARCHAR(30) NULL,
  registration_date   DATE NULL,
  notes               TEXT NULL,
  is_primary          TINYINT(1) NOT NULL DEFAULT 0,
  status              VARCHAR(20) NOT NULL DEFAULT 'active',
  created_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at          DATETIME NULL,
  KEY idx_le_status (status, deleted_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Document slot catalogue: explains, per document type, what it is, why it may
-- be needed, who issues it and whether it is mandatory/conditional/optional.
CREATE TABLE IF NOT EXISTS document_slots (
  id             INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  category_key   VARCHAR(60) NOT NULL,
  slug           VARCHAR(90) NOT NULL,
  name           VARCHAR(190) NOT NULL,
  what_it_is     VARCHAR(600) NULL,
  why_required   VARCHAR(600) NULL,
  issued_by      VARCHAR(190) NULL,
  applicability  VARCHAR(20) NOT NULL DEFAULT 'conditional', -- mandatory | conditional | optional
  applies_to     VARCHAR(240) NULL,
  where_to_get   VARCHAR(300) NULL,
  accepted_types VARCHAR(120) NOT NULL DEFAULT 'PDF, JPG, PNG',
  needs_issue_date TINYINT(1) NOT NULL DEFAULT 1,
  needs_expiry     TINYINT(1) NOT NULL DEFAULT 0,
  sort_order     INT NOT NULL DEFAULT 0,
  is_active      TINYINT(1) NOT NULL DEFAULT 1,
  created_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_ds_slug (slug),
  KEY idx_ds_category (category_key, sort_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Extra metadata on the existing document table. Private files live under
-- storage/documents/ (outside the public web root) and are streamed only
-- through an authenticated, permission-checked route.
ALTER TABLE compliance_documents
  ADD COLUMN entity_id INT UNSIGNED NULL AFTER id,
  ADD COLUMN slot_id INT UNSIGNED NULL AFTER category_id,
  ADD COLUMN reference_number VARCHAR(120) NULL AFTER licence_number,
  ADD COLUMN file_size INT UNSIGNED NULL AFTER original_name,
  ADD COLUMN is_verified TINYINT(1) NOT NULL DEFAULT 0,
  ADD COLUMN verified_at DATETIME NULL,
  ADD COLUMN verified_by INT UNSIGNED NULL,
  ADD KEY idx_cd_entity (entity_id),
  ADD KEY idx_cd_slot (slot_id),
  ADD CONSTRAINT fk_cd_entity FOREIGN KEY (entity_id) REFERENCES legal_entities(id) ON DELETE SET NULL;

-- Every private download / verification is recorded.
CREATE TABLE IF NOT EXISTS document_access_logs (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  document_id BIGINT UNSIGNED NULL,
  admin_id    INT UNSIGNED NULL,
  action      VARCHAR(30) NOT NULL,
  note        VARCHAR(300) NULL,
  ip          VARCHAR(64) NULL,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_dal_document (document_id, created_at),
  CONSTRAINT fk_dal_document FOREIGN KEY (document_id) REFERENCES compliance_documents(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
