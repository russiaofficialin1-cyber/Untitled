-- =============================================================
-- KRYOFALCON migration 010: distributors, dealers, territories
-- Dealer registration never grants admin privileges.
-- =============================================================

CREATE TABLE IF NOT EXISTS distributors (
  id            INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  business_name VARCHAR(190) NOT NULL,
  owner_name    VARCHAR(160) NOT NULL,
  email         VARCHAR(190) NOT NULL,
  phone         VARCHAR(25) NOT NULL,
  address       VARCHAR(400) NULL,
  city          VARCHAR(120) NULL,
  state         VARCHAR(120) NOT NULL DEFAULT 'Uttar Pradesh',
  pincode       VARCHAR(6) NULL,
  gstin         VARCHAR(20) NULL,
  status        VARCHAR(20) NOT NULL DEFAULT 'enquiry',  -- enquiry | approved | active | suspended | rejected
  credit_terms  VARCHAR(120) NULL,
  notes         TEXT NULL,
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at    DATETIME NULL,
  KEY idx_dist_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS dealer_applications (
  id             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id        BIGINT UNSIGNED NULL,
  distributor_id INT UNSIGNED NULL,
  business_name  VARCHAR(190) NOT NULL,
  owner_name     VARCHAR(160) NOT NULL,
  email          VARCHAR(190) NOT NULL,
  phone          VARCHAR(25) NOT NULL,
  city           VARCHAR(120) NOT NULL,
  pincode        VARCHAR(6) NULL,
  area_interest VARCHAR(190) NULL,
  business_type  VARCHAR(80) NULL,        -- retailer | wholesaler | institutional
  monthly_capacity VARCHAR(80) NULL,
  message        TEXT NULL,
  status         VARCHAR(20) NOT NULL DEFAULT 'submitted', -- submitted | under_review | approved | rejected
  admin_note     TEXT NULL,
  decided_by     INT UNSIGNED NULL,
  decided_at     DATETIME NULL,
  created_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_da_status (status),
  CONSTRAINT fk_da_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_da_distributor FOREIGN KEY (distributor_id) REFERENCES distributors(id) ON DELETE SET NULL,
  CONSTRAINT fk_da_decider FOREIGN KEY (decided_by) REFERENCES admins(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS dealer_documents (
  id             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  distributor_id INT UNSIGNED NULL,
  application_id BIGINT UNSIGNED NULL,
  doc_type       VARCHAR(60) NOT NULL,   -- gstin | shop_establishment | agreement | aadhaar | other
  file_path      VARCHAR(255) NOT NULL,
  original_name  VARCHAR(255) NULL,
  verification_status VARCHAR(20) NOT NULL DEFAULT 'pending', -- pending | verified | rejected
  created_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_dd_dist (distributor_id),
  KEY idx_dd_app (application_id),
  CONSTRAINT fk_dd_dist FOREIGN KEY (distributor_id) REFERENCES distributors(id) ON DELETE CASCADE,
  CONSTRAINT fk_dd_app FOREIGN KEY (application_id) REFERENCES dealer_applications(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS territory_assignments (
  id             INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  distributor_id INT UNSIGNED NOT NULL,
  zone_id        INT UNSIGNED NULL,
  area_name      VARCHAR(190) NOT NULL,
  pincode_from   VARCHAR(6) NULL,
  pincode_to     VARCHAR(6) NULL,
  is_exclusive   TINYINT(1) NOT NULL DEFAULT 0,
  assigned_from  DATE NULL,
  assigned_to    DATE NULL,
  notes          VARCHAR(400) NULL,
  created_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_ta_dist (distributor_id),
  CONSTRAINT fk_ta_dist FOREIGN KEY (distributor_id) REFERENCES distributors(id) ON DELETE CASCADE,
  CONSTRAINT fk_ta_zone FOREIGN KEY (zone_id) REFERENCES delivery_zones(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
