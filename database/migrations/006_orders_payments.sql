-- =============================================================
-- KRYOFALCON migration 006: orders, payments, proof verification
-- Commercial rule: a production order cannot exist before the
-- 50% advance payment has been VERIFIED by an admin.
-- =============================================================

CREATE TABLE IF NOT EXISTS orders (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  order_number    VARCHAR(40) NOT NULL,
  user_id         BIGINT UNSIGNED NOT NULL,
  quotation_id    BIGINT UNSIGNED NULL,
  design_id       BIGINT UNSIGNED NULL,
  status          VARCHAR(40) NOT NULL DEFAULT 'enquiry',
                  -- enquiry | design_pending | design_review | customer_approval_pending |
                  -- quotation_pending | advance_payment_pending | advance_verified |
                  -- production_pending | production_started | filling | capping | quality_check |
                  -- packaging | dispatch_ready | dispatched | delivered | complaint | cancelled
  delivery_address JSON NULL,        -- snapshot of the address at order time
  delivery_zone_id INT UNSIGNED NULL,
  delivery_charge  DECIMAL(12,2) NOT NULL DEFAULT 0,
  transport_type   VARCHAR(40) NULL,
  urgent_delivery  TINYINT(1) NOT NULL DEFAULT 0,
  loading_unloading DECIMAL(12,2) NOT NULL DEFAULT 0,
  subtotal         DECIMAL(12,2) NOT NULL DEFAULT 0,
  discount_amount  DECIMAL(12,2) NOT NULL DEFAULT 0,
  tax_amount       DECIMAL(12,2) NOT NULL DEFAULT 0,
  other_charges    DECIMAL(12,2) NOT NULL DEFAULT 0,
  total            DECIMAL(12,2) NOT NULL DEFAULT 0,
  advance_percent  DECIMAL(5,2) NOT NULL DEFAULT 50.00,
  advance_amount   DECIMAL(12,2) NOT NULL DEFAULT 0,
  balance_amount   DECIMAL(12,2) NOT NULL DEFAULT 0,
  advance_verified_at DATETIME NULL,
  advance_verified_by INT UNSIGNED NULL,
  production_start_at DATETIME NULL,
  cancelled_at     DATETIME NULL,
  cancel_reason    VARCHAR(500) NULL,
  dispatch_at      DATETIME NULL,
  delivered_at     DATETIME NULL,
  notes            TEXT NULL,
  created_at       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at       DATETIME NULL,
  UNIQUE KEY uq_order_number (order_number),
  KEY idx_order_user (user_id, status),
  KEY idx_order_status (status),
  CONSTRAINT fk_o_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_o_quotation FOREIGN KEY (quotation_id) REFERENCES quotations(id) ON DELETE SET NULL,
  CONSTRAINT fk_o_design FOREIGN KEY (design_id) REFERENCES custom_designs(id) ON DELETE SET NULL,
  CONSTRAINT fk_o_admin_verify FOREIGN KEY (advance_verified_by) REFERENCES admins(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS order_items (
  id             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  order_id       BIGINT UNSIGNED NOT NULL,
  product_id     INT UNSIGNED NULL,
  bottle_size_id INT UNSIGNED NULL,
  design_id      BIGINT UNSIGNED NULL,
  description    VARCHAR(255) NOT NULL,
  quantity       INT UNSIGNED NOT NULL DEFAULT 1,
  cartons        INT UNSIGNED NOT NULL DEFAULT 0,
  unit_price     DECIMAL(12,2) NOT NULL DEFAULT 0,
  amount         DECIMAL(12,2) NOT NULL DEFAULT 0,
  created_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_oi_order (order_id),
  CONSTRAINT fk_oi_order FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
  CONSTRAINT fk_oi_product FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE SET NULL,
  CONSTRAINT fk_oi_size FOREIGN KEY (bottle_size_id) REFERENCES bottle_sizes(id) ON DELETE SET NULL,
  CONSTRAINT fk_oi_design FOREIGN KEY (design_id) REFERENCES custom_designs(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS order_status_history (
  id         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  order_id   BIGINT UNSIGNED NOT NULL,
  from_status VARCHAR(40) NULL,
  to_status  VARCHAR(40) NOT NULL,
  note       VARCHAR(500) NULL,
  actor_type VARCHAR(20) NOT NULL DEFAULT 'system',
  actor_id   BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_osh_order (order_id, created_at),
  CONSTRAINT fk_osh_order FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS order_cancellation_requests (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  order_id    BIGINT UNSIGNED NOT NULL,
  user_id     BIGINT UNSIGNED NOT NULL,
  reason      TEXT NOT NULL,
  status      VARCHAR(20) NOT NULL DEFAULT 'pending',  -- pending | approved | rejected
  admin_note  TEXT NULL,
  decided_by  INT UNSIGNED NULL,
  decided_at  DATETIME NULL,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_ocr_order (order_id),
  CONSTRAINT fk_ocr_order FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
  CONSTRAINT fk_ocr_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_ocr_admin FOREIGN KEY (decided_by) REFERENCES admins(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS payments (
  id           BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  order_id     BIGINT UNSIGNED NULL,
  user_id      BIGINT UNSIGNED NOT NULL,
  type         VARCHAR(30) NOT NULL DEFAULT 'advance',  -- advance | balance | full | other
  amount       DECIMAL(12,2) NOT NULL,
  method       VARCHAR(40) NULL,               -- bank_transfer | upi | cheque | cash | other
  reference_no VARCHAR(120) NULL,
  paid_at      DATETIME NULL,                  -- claimed payment date by customer
  status       VARCHAR(30) NOT NULL DEFAULT 'proof_submitted',
               -- proof_submitted | verified | rejected | refunded
  verified_by  INT UNSIGNED NULL,
  verified_at  DATETIME NULL,
  verify_note  VARCHAR(500) NULL,
  created_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_pay_order (order_id),
  KEY idx_pay_user (user_id, status),
  CONSTRAINT fk_pay_order FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE SET NULL,
  CONSTRAINT fk_pay_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_pay_admin FOREIGN KEY (verified_by) REFERENCES admins(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS payment_proofs (
  id         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  payment_id BIGINT UNSIGNED NOT NULL,
  file_path  VARCHAR(255) NOT NULL,
  original_name VARCHAR(255) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_pp_payment (payment_id),
  CONSTRAINT fk_pp_payment FOREIGN KEY (payment_id) REFERENCES payments(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Modular gateway architecture (inactive until the owner supplies & approves credentials)
CREATE TABLE IF NOT EXISTS payment_transactions (
  id             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  payment_id     BIGINT UNSIGNED NULL,
  order_id       BIGINT UNSIGNED NULL,
  provider       VARCHAR(40) NOT NULL DEFAULT 'manual',   -- manual | paypal (future)
  mode           VARCHAR(10) NOT NULL DEFAULT 'live',     -- sandbox | live
  external_id    VARCHAR(190) NULL,
  event_type     VARCHAR(60) NULL,
  idempotency_key VARCHAR(120) NULL,
  amount         DECIMAL(12,2) NULL,
  currency       CHAR(3) NOT NULL DEFAULT 'INR',
  status         VARCHAR(30) NOT NULL DEFAULT 'created',
  raw_payload    JSON NULL,
  created_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_idempotency (idempotency_key),
  KEY idx_pt_payment (payment_id),
  KEY idx_pt_external (external_id),
  CONSTRAINT fk_pt_payment FOREIGN KEY (payment_id) REFERENCES payments(id) ON DELETE SET NULL,
  CONSTRAINT fk_pt_order FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
