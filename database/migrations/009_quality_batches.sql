-- =============================================================
-- KRYOFALCON migration 009: batches, quality, complaints, recall
-- =============================================================

CREATE TABLE IF NOT EXISTS production_batches (
  id                 BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  batch_number       VARCHAR(60) NOT NULL,
  production_order_id BIGINT UNSIGNED NULL,
  bottle_size_id     INT UNSIGNED NULL,
  quantity_produced  INT UNSIGNED NOT NULL DEFAULT 0,
  quantity_rejected  INT UNSIGNED NOT NULL DEFAULT 0,
  manufactured_on    DATE NULL,
  best_before        DATE NULL,
  status             VARCHAR(20) NOT NULL DEFAULT 'open',  -- open | released | quarantined | recalled
  source_note        VARCHAR(255) NULL,
  notes              TEXT NULL,
  created_at         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_batch_number (batch_number),
  KEY idx_batch_po (production_order_id),
  CONSTRAINT fk_pb_po FOREIGN KEY (production_order_id) REFERENCES production_orders(id) ON DELETE SET NULL,
  CONSTRAINT fk_pb_size FOREIGN KEY (bottle_size_id) REFERENCES bottle_sizes(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS batch_order_links (
  id         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  batch_id   BIGINT UNSIGNED NOT NULL,
  order_id   BIGINT UNSIGNED NOT NULL,
  qty        INT UNSIGNED NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_batch_order (batch_id, order_id),
  CONSTRAINT fk_bol_batch FOREIGN KEY (batch_id) REFERENCES production_batches(id) ON DELETE CASCADE,
  CONSTRAINT fk_bol_order FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS quality_checks (
  id                 BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  production_order_id BIGINT UNSIGNED NULL,
  batch_id           BIGINT UNSIGNED NULL,
  check_type         VARCHAR(60) NOT NULL,     -- raw_water | in_process | finished | periodic_micro
  parameters         JSON NULL,               -- [{parameter, result, unit, pass}]
  result             VARCHAR(20) NOT NULL DEFAULT 'pass',  -- pass | fail | conditional
  checked_on         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  checked_by         VARCHAR(160) NULL,
  lab_name           VARCHAR(190) NULL,
  report_file        VARCHAR(255) NULL,
  remarks            TEXT NULL,
  created_at         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_qc_po (production_order_id),
  KEY idx_qc_batch (batch_id),
  CONSTRAINT fk_qc_po FOREIGN KEY (production_order_id) REFERENCES production_orders(id) ON DELETE SET NULL,
  CONSTRAINT fk_qc_batch FOREIGN KEY (batch_id) REFERENCES production_batches(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS laboratory_reports (
  id           BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  batch_id     BIGINT UNSIGNED NULL,
  lab_name     VARCHAR(190) NOT NULL,
  report_number VARCHAR(120) NULL,
  tested_on    DATE NULL,
  result_summary VARCHAR(500) NULL,
  is_passed    TINYINT(1) NOT NULL DEFAULT 1,
  file_path    VARCHAR(255) NULL,
  created_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_lr_batch (batch_id),
  CONSTRAINT fk_lr_batch FOREIGN KEY (batch_id) REFERENCES production_batches(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS product_complaints (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id       BIGINT UNSIGNED NULL,
  order_id      BIGINT UNSIGNED NULL,
  batch_id      BIGINT UNSIGNED NULL,
  complaint_no  VARCHAR(40) NOT NULL,
  category      VARCHAR(60) NOT NULL DEFAULT 'product',  -- product | delivery | service | billing
  subject       VARCHAR(255) NOT NULL,
  description   TEXT NOT NULL,
  status        VARCHAR(30) NOT NULL DEFAULT 'open',     -- open | investigating | resolved | rejected
  resolution    TEXT NULL,
  decided_by    INT UNSIGNED NULL,
  resolved_at   DATETIME NULL,
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_complaint_no (complaint_no),
  KEY idx_complaint_user (user_id),
  CONSTRAINT fk_pc_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_pc_order FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE SET NULL,
  CONSTRAINT fk_pc_batch FOREIGN KEY (batch_id) REFERENCES production_batches(id) ON DELETE SET NULL,
  CONSTRAINT fk_pc_admin FOREIGN KEY (decided_by) REFERENCES admins(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS recall_records (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  batch_id      BIGINT UNSIGNED NULL,
  title         VARCHAR(255) NOT NULL,
  reason        TEXT NOT NULL,
  scope         VARCHAR(400) NULL,
  initiated_by  INT UNSIGNED NULL,
  status        VARCHAR(20) NOT NULL DEFAULT 'initiated',  -- initiated | notified | completed
  notified_at   DATETIME NULL,
  completed_at  DATETIME NULL,
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_rr_batch (batch_id),
  CONSTRAINT fk_rr_batch FOREIGN KEY (batch_id) REFERENCES production_batches(id) ON DELETE SET NULL,
  CONSTRAINT fk_rr_admin FOREIGN KEY (initiated_by) REFERENCES admins(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
