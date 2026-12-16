-- =============================================================
-- KRYOFALCON migration 008: manufacturing & inventory
-- =============================================================

CREATE TABLE IF NOT EXISTS inventory_categories (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  name        VARCHAR(120) NOT NULL,
  slug        VARCHAR(140) NOT NULL,
  unit        VARCHAR(30) NOT NULL DEFAULT 'pcs',  -- pcs | kg | litre | sheet | roll
  description VARCHAR(300) NULL,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_inv_cat_slug (slug)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS suppliers (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  name        VARCHAR(190) NOT NULL,
  contact_person VARCHAR(160) NULL,
  phone       VARCHAR(25) NULL,
  email       VARCHAR(190) NULL,
  address     VARCHAR(400) NULL,
  gstin       VARCHAR(20) NULL,
  supplies    VARCHAR(255) NULL,
  is_active   TINYINT(1) NOT NULL DEFAULT 1,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at  DATETIME NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS inventory_items (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  category_id INT UNSIGNED NULL,
  supplier_id INT UNSIGNED NULL,
  name        VARCHAR(190) NOT NULL,
  sku         VARCHAR(80) NULL,
  unit        VARCHAR(30) NOT NULL DEFAULT 'pcs',
  opening_stock DECIMAL(12,2) NOT NULL DEFAULT 0,
  current_stock DECIMAL(12,2) NOT NULL DEFAULT 0,
  reorder_level DECIMAL(12,2) NOT NULL DEFAULT 0,
  bottle_size_id INT UNSIGNED NULL,
  is_active   TINYINT(1) NOT NULL DEFAULT 1,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at  DATETIME NULL,
  UNIQUE KEY uq_sku (sku),
  KEY idx_inv_category (category_id),
  CONSTRAINT fk_inv_category FOREIGN KEY (category_id) REFERENCES inventory_categories(id) ON DELETE SET NULL,
  CONSTRAINT fk_inv_supplier FOREIGN KEY (supplier_id) REFERENCES suppliers(id) ON DELETE SET NULL,
  CONSTRAINT fk_inv_size FOREIGN KEY (bottle_size_id) REFERENCES bottle_sizes(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS stock_movements (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  item_id     INT UNSIGNED NOT NULL,
  direction   VARCHAR(10) NOT NULL,             -- in | out
  qty         DECIMAL(12,2) NOT NULL,
  reason      VARCHAR(60) NOT NULL,             -- purchase | production | wastage | rejection | adjustment | dispatch
  reference   VARCHAR(120) NULL,                -- batch no / order no / purchase no
  production_order_id BIGINT UNSIGNED NULL,
  note        VARCHAR(400) NULL,
  moved_by    INT UNSIGNED NULL,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_sm_item (item_id, created_at),
  KEY idx_sm_reference (reference),
  CONSTRAINT fk_sm_item FOREIGN KEY (item_id) REFERENCES inventory_items(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS purchase_records (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  supplier_id   INT UNSIGNED NULL,
  item_id       INT UNSIGNED NULL,
  po_number     VARCHAR(60) NULL,
  qty           DECIMAL(12,2) NOT NULL,
  unit_price    DECIMAL(12,2) NULL,
  total_amount  DECIMAL(12,2) NULL,
  received_at   DATETIME NULL,
  invoice_no    VARCHAR(80) NULL,
  notes         VARCHAR(400) NULL,
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_pr_supplier (supplier_id),
  CONSTRAINT fk_pr_supplier FOREIGN KEY (supplier_id) REFERENCES suppliers(id) ON DELETE SET NULL,
  CONSTRAINT fk_pr_item FOREIGN KEY (item_id) REFERENCES inventory_items(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS production_orders (
  id             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  order_id       BIGINT UNSIGNED NOT NULL,        -- linked sales order (must have verified advance)
  planned_qty    INT UNSIGNED NOT NULL,
  produced_qty   INT UNSIGNED NOT NULL DEFAULT 0,
  rejected_qty   INT UNSIGNED NOT NULL DEFAULT 0,
  wastage_qty    INT UNSIGNED NOT NULL DEFAULT 0,
  status         VARCHAR(30) NOT NULL DEFAULT 'planned',
                 -- planned | in_progress | completed | on_hold | cancelled
  priority       VARCHAR(10) NOT NULL DEFAULT 'normal',
  planned_start  DATETIME NULL,
  planned_end    DATETIME NULL,
  started_at     DATETIME NULL,
  completed_at   DATETIME NULL,
  notes          TEXT NULL,
  created_by     INT UNSIGNED NULL,
  created_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_po_order (order_id),
  KEY idx_po_status (status),
  CONSTRAINT fk_po_order FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
  CONSTRAINT fk_po_admin FOREIGN KEY (created_by) REFERENCES admins(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Master stage template (seeded: filling, capping, QC, packaging...)
CREATE TABLE IF NOT EXISTS production_stages (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  name        VARCHAR(120) NOT NULL,
  slug        VARCHAR(140) NOT NULL,
  description VARCHAR(400) NULL,
  sort_order  INT NOT NULL DEFAULT 0,
  is_active   TINYINT(1) NOT NULL DEFAULT 1,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_stage_slug (slug)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS production_stage_history (
  id                 BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  production_order_id BIGINT UNSIGNED NOT NULL,
  stage_id           INT UNSIGNED NOT NULL,
  from_status        VARCHAR(20) NULL,           -- pending | in_progress | done | skipped
  to_status          VARCHAR(20) NOT NULL,
  qty_affected       INT UNSIGNED NULL,
  note               VARCHAR(400) NULL,
  actor_id           INT UNSIGNED NULL,
  created_at         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_psh_order (production_order_id),
  CONSTRAINT fk_psh_po FOREIGN KEY (production_order_id) REFERENCES production_orders(id) ON DELETE CASCADE,
  CONSTRAINT fk_psh_stage FOREIGN KEY (stage_id) REFERENCES production_stages(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
