-- =============================================================
-- KRYOFALCON migration 014: catalogue, pricing engine, cart
-- All prices are admin-controlled. price_status='draft' products
-- show "Price on request" — never a misleading ₹0.
-- =============================================================

ALTER TABLE products
  ADD COLUMN sku VARCHAR(80) NULL AFTER slug,
  ADD COLUMN product_kind VARCHAR(20) NOT NULL DEFAULT 'filled' AFTER slug,
      -- filled | bottle_design (reference shape, not purchasable unless enabled)
  ADD COLUMN allow_direct_purchase TINYINT(1) NOT NULL DEFAULT 0 AFTER product_kind,
  ADD COLUMN material VARCHAR(80) NULL AFTER specifications,
  ADD COLUMN dimensions VARCHAR(120) NULL AFTER material,
  ADD COLUMN weight_kg_per_carton DECIMAL(8,2) NULL AFTER carton_qty,
  ADD COLUMN mrp DECIMAL(12,2) NULL AFTER indicative_price,
  ADD COLUMN selling_price DECIMAL(12,2) NULL AFTER mrp,
  ADD COLUMN customisation_price DECIMAL(12,2) NULL AFTER selling_price,
  ADD COLUMN carton_price DECIMAL(12,2) NULL AFTER customisation_price,
  ADD COLUMN discount_type VARCHAR(10) NULL AFTER carton_price,
  ADD COLUMN discount_value DECIMAL(12,2) NULL AFTER discount_type,
  ADD COLUMN price_status VARCHAR(20) NOT NULL DEFAULT 'draft' AFTER price_note,
      -- draft | published   (draft => show "Price on request")
  ADD COLUMN offer_label VARCHAR(120) NULL AFTER price_status,
  ADD COLUMN offer_valid_until DATE NULL AFTER offer_label,
  ADD COLUMN stock_qty INT UNSIGNED NULL AFTER is_available,
  ADD COLUMN in_stock TINYINT(1) NOT NULL DEFAULT 1 AFTER stock_qty,
  ADD UNIQUE KEY uq_product_sku (sku);

CREATE TABLE IF NOT EXISTS product_media (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  product_id INT UNSIGNED NOT NULL,
  media_type VARCHAR(10) NOT NULL DEFAULT 'image',   -- image | video
  file_path  VARCHAR(255) NULL,
  video_url  VARCHAR(255) NULL,
  alt_text   VARCHAR(190) NULL,
  caption    VARCHAR(255) NULL,
  is_primary TINYINT(1) NOT NULL DEFAULT 0,
  sort_order INT NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_pm_product (product_id),
  CONSTRAINT fk_pm_product FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS quantity_slabs (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  product_id  INT UNSIGNED NOT NULL,
  min_qty     INT UNSIGNED NOT NULL,
  max_qty     INT UNSIGNED NULL,           -- NULL = open-ended
  unit_price  DECIMAL(12,2) NULL,
  carton_price DECIMAL(12,2) NULL,
  sort_order  INT NOT NULL DEFAULT 0,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_qs_product (product_id),
  CONSTRAINT fk_qs_product FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS coupons (
  id               INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  code             VARCHAR(40) NOT NULL,
  description      VARCHAR(255) NULL,
  discount_type    VARCHAR(10) NOT NULL DEFAULT 'percent',   -- percent | flat
  discount_value   DECIMAL(12,2) NOT NULL,
  min_order_amount DECIMAL(12,2) NOT NULL DEFAULT 0,
  max_uses         INT UNSIGNED NULL,
  used_count       INT UNSIGNED NOT NULL DEFAULT 0,
  valid_from       DATE NULL,
  valid_until      DATE NULL,
  is_active        TINYINT(1) NOT NULL DEFAULT 1,
  created_at       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_coupon_code (code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS carts (
  id         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id    BIGINT UNSIGNED NOT NULL,
  coupon_id  INT UNSIGNED NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_cart_user (user_id),
  CONSTRAINT fk_cart_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_cart_coupon FOREIGN KEY (coupon_id) REFERENCES coupons(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS cart_items (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  cart_id       BIGINT UNSIGNED NOT NULL,
  product_id    INT UNSIGNED NOT NULL,
  bottle_size_id INT UNSIGNED NULL,
  design_id     BIGINT UNSIGNED NULL,
  qty           INT UNSIGNED NOT NULL DEFAULT 1,
  label_type    VARCHAR(60) NULL,          -- plain | custom_label
  unit_price_snapshot DECIMAL(12,2) NULL,
  notes         VARCHAR(400) NULL,
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_ci_cart (cart_id),
  CONSTRAINT fk_ci_cart FOREIGN KEY (cart_id) REFERENCES carts(id) ON DELETE CASCADE,
  CONSTRAINT fk_ci_product FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
  CONSTRAINT fk_ci_size FOREIGN KEY (bottle_size_id) REFERENCES bottle_sizes(id) ON DELETE SET NULL,
  CONSTRAINT fk_ci_design FOREIGN KEY (design_id) REFERENCES custom_designs(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS favourites (
  id         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id    BIGINT UNSIGNED NOT NULL,
  product_id INT UNSIGNED NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_fav_user_product (user_id, product_id),
  CONSTRAINT fk_fav_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_fav_product FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
