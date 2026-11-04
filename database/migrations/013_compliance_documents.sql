-- =============================================================
-- KRYOFALCON migration 013: licenses & compliance documents
-- Admin-managed document vault. NEVER invents licence numbers —
-- fields stay NULL/pending until the owner uploads real documents.
-- =============================================================

CREATE TABLE IF NOT EXISTS compliance_categories (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  name       VARCHAR(120) NOT NULL,
  slug       VARCHAR(140) NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  is_active  TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_cc_slug (slug)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS compliance_documents (
  id               BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  category_id      INT UNSIGNED NULL,
  title            VARCHAR(190) NOT NULL,
  licence_number   VARCHAR(120) NULL,          -- stays NULL until a real certificate exists
  issuing_authority VARCHAR(190) NULL,
  issue_date       DATE NULL,
  expiry_date      DATE NULL,
  file_path        VARCHAR(255) NULL,
  mime_type        VARCHAR(100) NULL,
  original_name    VARCHAR(255) NULL,
  status           VARCHAR(20) NOT NULL DEFAULT 'draft',   -- draft | published | archived
  is_public        TINYINT(1) NOT NULL DEFAULT 0,          -- show on website
  verification_note VARCHAR(400) NULL,
  notes            TEXT NULL,
  uploaded_by      INT UNSIGNED NULL,
  created_at       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at       DATETIME NULL,
  KEY idx_cd_status (status, is_public),
  KEY idx_cd_expiry (expiry_date),
  CONSTRAINT fk_cd_category FOREIGN KEY (category_id) REFERENCES compliance_categories(id) ON DELETE SET NULL,
  CONSTRAINT fk_cd_admin FOREIGN KEY (uploaded_by) REFERENCES admins(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS compliance_document_history (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  document_id   BIGINT UNSIGNED NOT NULL,
  action        VARCHAR(30) NOT NULL,          -- uploaded | replaced | published | archived | deleted
  file_path     VARCHAR(255) NULL,
  original_name VARCHAR(255) NULL,
  note          VARCHAR(400) NULL,
  actor_id      INT UNSIGNED NULL,
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_cdh_document (document_id),
  CONSTRAINT fk_cdh_document FOREIGN KEY (document_id) REFERENCES compliance_documents(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
