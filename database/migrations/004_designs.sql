-- =============================================================
-- KRYOFALCON migration 004: templates, custom designs, approvals
-- =============================================================

CREATE TABLE IF NOT EXISTS template_categories (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  name        VARCHAR(120) NOT NULL,
  slug        VARCHAR(140) NOT NULL,
  description VARCHAR(400) NULL,
  sort_order  INT NOT NULL DEFAULT 0,
  is_active   TINYINT(1) NOT NULL DEFAULT 1,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_tmpl_cat_slug (slug)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS design_templates (
  id            INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  category_id   INT UNSIGNED NULL,
  name          VARCHAR(190) NOT NULL,
  slug          VARCHAR(220) NOT NULL,
  description   VARCHAR(500) NULL,
  design_spec   JSON NOT NULL,                 -- studio engine spec (shared with custom_designs)
  applicable_sizes JSON NULL,                  -- [bottle_size_id, ...] NULL = all
  style_tags    JSON NULL,
  thumbnail_svg MEDIUMTEXT NULL,               -- inline SVG preview (lightweight, no image files)
  status        VARCHAR(20) NOT NULL DEFAULT 'published', -- published | draft | archived
  is_featured   TINYINT(1) NOT NULL DEFAULT 0,
  usage_count   INT UNSIGNED NOT NULL DEFAULT 0,
  sort_order    INT NOT NULL DEFAULT 0,
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at    DATETIME NULL,
  UNIQUE KEY uq_tmpl_slug (slug),
  KEY idx_tmpl_status (status, category_id),
  CONSTRAINT fk_tmpl_category FOREIGN KEY (category_id) REFERENCES template_categories(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS design_template_assets (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  template_id INT UNSIGNED NOT NULL,
  asset_type  VARCHAR(30) NOT NULL DEFAULT 'image',  -- image | font | texture
  file_path   VARCHAR(255) NOT NULL,
  role        VARCHAR(40) NULL,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_dta_template (template_id),
  CONSTRAINT fk_dta_template FOREIGN KEY (template_id) REFERENCES design_templates(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS uploaded_files (
  id           BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  owner_type   VARCHAR(30) NOT NULL DEFAULT 'customer',  -- customer | admin | system
  owner_id     BIGINT UNSIGNED NULL,
  purpose      VARCHAR(40) NOT NULL DEFAULT 'general',   -- logo | photo | artwork | proof | document | product
  original_name VARCHAR(255) NOT NULL,
  file_path    VARCHAR(255) NOT NULL,
  mime_type    VARCHAR(100) NOT NULL,
  size_bytes   INT UNSIGNED NOT NULL,
  checksum     VARCHAR(64) NULL,
  created_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  deleted_at   DATETIME NULL,
  KEY idx_uf_owner (owner_type, owner_id, purpose)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS custom_designs (
  id             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id        BIGINT UNSIGNED NOT NULL,
  bottle_size_id INT UNSIGNED NULL,
  template_id    INT UNSIGNED NULL,
  title          VARCHAR(190) NOT NULL,
  design_spec    JSON NOT NULL,
  shape_key      VARCHAR(60) NULL,
  cap_color      VARCHAR(20) NULL,
  label_format   VARCHAR(60) NULL,
  status         VARCHAR(30) NOT NULL DEFAULT 'draft',
                 -- draft | submitted | in_review | changes_requested | approved | archived
  locked_at      DATETIME NULL,               -- set when approved; spec becomes immutable
  submitted_at   DATETIME NULL,
  created_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at     DATETIME NULL,
  KEY idx_cd_user (user_id, status),
  KEY idx_cd_status (status),
  CONSTRAINT fk_cd_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_cd_size FOREIGN KEY (bottle_size_id) REFERENCES bottle_sizes(id) ON DELETE SET NULL,
  CONSTRAINT fk_cd_template FOREIGN KEY (template_id) REFERENCES design_templates(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS design_versions (
  id           BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  design_id    BIGINT UNSIGNED NOT NULL,
  version_no   INT UNSIGNED NOT NULL,
  design_spec  JSON NOT NULL,
  preview_file VARCHAR(255) NULL,             -- uploaded rendered preview PNG
  artwork_file VARCHAR(255) NULL,             -- print-ready artwork PNG (300 dpi when dims known)
  note         VARCHAR(400) NULL,
  is_approved  TINYINT(1) NOT NULL DEFAULT 0,
  created_by   VARCHAR(30) NOT NULL DEFAULT 'customer',
  created_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_dv_version (design_id, version_no),
  CONSTRAINT fk_dv_design FOREIGN KEY (design_id) REFERENCES custom_designs(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Optional granular elements (enables per-element audit/locking reports)
CREATE TABLE IF NOT EXISTS design_elements (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  design_id   BIGINT UNSIGNED NOT NULL,
  version_id  BIGINT UNSIGNED NULL,
  element_type VARCHAR(30) NOT NULL,          -- text | image | motif | qr | barcode | line
  element_key VARCHAR(80) NULL,
  content     JSON NOT NULL,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_de_design (design_id),
  CONSTRAINT fk_de_design FOREIGN KEY (design_id) REFERENCES custom_designs(id) ON DELETE CASCADE,
  CONSTRAINT fk_de_version FOREIGN KEY (version_id) REFERENCES design_versions(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS design_approvals (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  design_id     BIGINT UNSIGNED NOT NULL,
  version_id    BIGINT UNSIGNED NULL,
  action        VARCHAR(30) NOT NULL,        -- submitted | requested_changes | approved | rejected
  actor_type    VARCHAR(20) NOT NULL,        -- customer | admin
  actor_id      BIGINT UNSIGNED NULL,
  comments      TEXT NULL,
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_da_design (design_id),
  CONSTRAINT fk_da_design FOREIGN KEY (design_id) REFERENCES custom_designs(id) ON DELETE CASCADE,
  CONSTRAINT fk_da_version FOREIGN KEY (version_id) REFERENCES design_versions(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
