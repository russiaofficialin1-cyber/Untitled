-- =============================================================
-- KRYOFALCON migration 003: products, bottle sizes, variants
-- =============================================================

CREATE TABLE IF NOT EXISTS product_categories (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  name        VARCHAR(120) NOT NULL,
  slug        VARCHAR(140) NOT NULL,
  description VARCHAR(500) NULL,
  sort_order  INT NOT NULL DEFAULT 0,
  is_active   TINYINT(1) NOT NULL DEFAULT 1,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at  DATETIME NULL,
  UNIQUE KEY uq_prod_cat_slug (slug)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS bottle_sizes (
  id             INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  name           VARCHAR(60) NOT NULL,           -- "250 ml", "500 ml", "1 litre"
  slug           VARCHAR(80) NOT NULL,
  volume_ml      INT UNSIGNED NOT NULL,
  label_width_mm DECIMAL(6,2) NULL,              -- manufacturer-supplied; NULL until confirmed
  label_height_mm DECIMAL(6,2) NULL,
  badge_text     VARCHAR(20) NULL,               -- e.g. "250ml" on gold badge
  mockup_height  INT NOT NULL DEFAULT 300,       -- relative bottle height in px for mockups
  sort_order     INT NOT NULL DEFAULT 0,
  is_active      TINYINT(1) NOT NULL DEFAULT 1,
  created_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at     DATETIME NULL,
  UNIQUE KEY uq_bottle_slug (slug)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS products (
  id             INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  category_id    INT UNSIGNED NULL,
  bottle_size_id INT UNSIGNED NULL,
  name           VARCHAR(190) NOT NULL,
  slug           VARCHAR(220) NOT NULL,
  short_desc     VARCHAR(400) NULL,
  description    MEDIUMTEXT NULL,
  specifications JSON NULL,                        -- [{label, value}]
  moq_units      INT UNSIGNED NOT NULL DEFAULT 1,
  carton_qty     INT UNSIGNED NOT NULL DEFAULT 1,
  unit_label     VARCHAR(30) NOT NULL DEFAULT 'bottle',
  indicative_price DECIMAL(12,2) NULL,            -- NULL = "Price on request"
  price_note     VARCHAR(120) NULL,
  is_available   TINYINT(1) NOT NULL DEFAULT 1,
  is_featured    TINYINT(1) NOT NULL DEFAULT 0,
  sort_order     INT NOT NULL DEFAULT 0,
  meta_title     VARCHAR(190) NULL,
  meta_description VARCHAR(300) NULL,
  created_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at     DATETIME NULL,
  UNIQUE KEY uq_product_slug (slug),
  KEY idx_product_size (bottle_size_id),
  CONSTRAINT fk_product_category FOREIGN KEY (category_id) REFERENCES product_categories(id) ON DELETE SET NULL,
  CONSTRAINT fk_product_size FOREIGN KEY (bottle_size_id) REFERENCES bottle_sizes(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Bottle shapes, cap colours, label formats selectable in the Design Studio
CREATE TABLE IF NOT EXISTS bottle_variants (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  variant_kind VARCHAR(30) NOT NULL,             -- shape | cap_color | label_format
  name        VARCHAR(80) NOT NULL,
  value       VARCHAR(80) NOT NULL,              -- hex colour, shape key, format key
  bottle_size_id INT UNSIGNED NULL,              -- NULL = applies to all sizes
  preview_css VARCHAR(255) NULL,
  surcharge_pct DECIMAL(5,2) NOT NULL DEFAULT 0,
  sort_order  INT NOT NULL DEFAULT 0,
  is_active   TINYINT(1) NOT NULL DEFAULT 1,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_variant_kind (variant_kind),
  CONSTRAINT fk_variant_size FOREIGN KEY (bottle_size_id) REFERENCES bottle_sizes(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS product_images (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  product_id INT UNSIGNED NOT NULL,
  file_path  VARCHAR(255) NOT NULL,
  alt_text   VARCHAR(190) NULL,
  is_primary TINYINT(1) NOT NULL DEFAULT 0,
  sort_order INT NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_pi_product (product_id),
  CONSTRAINT fk_pi_product FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS product_settings (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  setting_key VARCHAR(80) NOT NULL,
  setting_value TEXT NULL,
  description VARCHAR(300) NULL,
  updated_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_ps_key (setting_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
