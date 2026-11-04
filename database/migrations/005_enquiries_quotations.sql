-- =============================================================
-- KRYOFALCON migration 005: enquiries & quotations
-- =============================================================

CREATE TABLE IF NOT EXISTS enquiries (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id       BIGINT UNSIGNED NULL,           -- optional: guests may enquire
  category_id   INT UNSIGNED NULL,              -- customer category (hospital, hotel...)
  type          VARCHAR(40) NOT NULL DEFAULT 'general',
                -- general | distributor | dealer | bulk | sample | support | callback
  subject       VARCHAR(255) NOT NULL,
  message       TEXT NOT NULL,
  contact_name  VARCHAR(160) NOT NULL,
  contact_email VARCHAR(190) NOT NULL,
  contact_phone VARCHAR(25) NULL,
  company       VARCHAR(190) NULL,
  city          VARCHAR(120) NULL,
  pincode       VARCHAR(6) NULL,
  quantity_hint VARCHAR(120) NULL,
  status        VARCHAR(30) NOT NULL DEFAULT 'new',
                -- new | in_progress | quoted | converted | closed | spam
  priority      VARCHAR(10) NOT NULL DEFAULT 'normal',
  assigned_to   INT UNSIGNED NULL,
  source        VARCHAR(60) NULL,
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_enq_status (status, created_at),
  KEY idx_enq_user (user_id),
  KEY idx_enq_type (type),
  CONSTRAINT fk_enq_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_enq_category FOREIGN KEY (category_id) REFERENCES customer_categories(id) ON DELETE SET NULL,
  CONSTRAINT fk_enq_admin FOREIGN KEY (assigned_to) REFERENCES admins(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS enquiry_messages (
  id         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  enquiry_id BIGINT UNSIGNED NOT NULL,
  sender_type VARCHAR(20) NOT NULL,            -- customer | admin | system
  sender_id  BIGINT UNSIGNED NULL,
  message    TEXT NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_em_enquiry (enquiry_id),
  CONSTRAINT fk_em_enquiry FOREIGN KEY (enquiry_id) REFERENCES enquiries(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS enquiry_attachments (
  id         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  enquiry_id BIGINT UNSIGNED NOT NULL,
  file_path  VARCHAR(255) NOT NULL,
  original_name VARCHAR(255) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_ea_enquiry (enquiry_id),
  CONSTRAINT fk_ea_enquiry FOREIGN KEY (enquiry_id) REFERENCES enquiries(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS quotations (
  id             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  quote_number   VARCHAR(40) NOT NULL,
  enquiry_id     BIGINT UNSIGNED NULL,
  user_id        BIGINT UNSIGNED NULL,
  design_id      BIGINT UNSIGNED NULL,
  status         VARCHAR(30) NOT NULL DEFAULT 'draft',
                 -- draft | sent | viewed | accepted | rejected | expired | converted
  valid_until    DATE NULL,
  currency       CHAR(3) NOT NULL DEFAULT 'INR',
  subtotal       DECIMAL(12,2) NOT NULL DEFAULT 0,
  discount_type  VARCHAR(10) NOT NULL DEFAULT 'percent',  -- percent | flat
  discount_value DECIMAL(12,2) NOT NULL DEFAULT 0,
  discount_amount DECIMAL(12,2) NOT NULL DEFAULT 0,
  freight        DECIMAL(12,2) NOT NULL DEFAULT 0,
  other_charges  DECIMAL(12,2) NOT NULL DEFAULT 0,
  other_charges_label VARCHAR(120) NULL,
  tax_rate       DECIMAL(5,2) NOT NULL DEFAULT 0,
  tax_amount     DECIMAL(12,2) NOT NULL DEFAULT 0,
  total          DECIMAL(12,2) NOT NULL DEFAULT 0,
  terms          TEXT NULL,
  notes          TEXT NULL,
  revision       INT UNSIGNED NOT NULL DEFAULT 1,
  sent_at        DATETIME NULL,
  responded_at   DATETIME NULL,
  created_by     INT UNSIGNED NULL,
  created_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at     DATETIME NULL,
  UNIQUE KEY uq_quote_number (quote_number),
  KEY idx_quote_status (status),
  KEY idx_quote_user (user_id),
  CONSTRAINT fk_q_enquiry FOREIGN KEY (enquiry_id) REFERENCES enquiries(id) ON DELETE SET NULL,
  CONSTRAINT fk_q_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_q_design FOREIGN KEY (design_id) REFERENCES custom_designs(id) ON DELETE SET NULL,
  CONSTRAINT fk_q_admin FOREIGN KEY (created_by) REFERENCES admins(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS quotation_items (
  id           BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  quotation_id BIGINT UNSIGNED NOT NULL,
  bottle_size_id INT UNSIGNED NULL,
  description  VARCHAR(255) NOT NULL,
  label_type   VARCHAR(80) NULL,
  quantity     INT UNSIGNED NOT NULL DEFAULT 1,
  unit         VARCHAR(30) NOT NULL DEFAULT 'bottle',
  unit_price   DECIMAL(12,2) NOT NULL DEFAULT 0,
  amount       DECIMAL(12,2) NOT NULL DEFAULT 0,
  sort_order   INT NOT NULL DEFAULT 0,
  created_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_qi_quotation (quotation_id),
  CONSTRAINT fk_qi_quotation FOREIGN KEY (quotation_id) REFERENCES quotations(id) ON DELETE CASCADE,
  CONSTRAINT fk_qi_size FOREIGN KEY (bottle_size_id) REFERENCES bottle_sizes(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS quotation_revisions (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  quotation_id  BIGINT UNSIGNED NOT NULL,
  revision      INT UNSIGNED NOT NULL,
  snapshot      JSON NOT NULL,
  reason        VARCHAR(400) NULL,
  created_by    INT UNSIGNED NULL,
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_qr_quotation (quotation_id),
  CONSTRAINT fk_qr_quotation FOREIGN KEY (quotation_id) REFERENCES quotations(id) ON DELETE CASCADE,
  CONSTRAINT fk_qr_admin FOREIGN KEY (created_by) REFERENCES admins(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
