-- =============================================================
-- KRYOFALCON migration 012: system settings, logs, notifications, CRM
-- =============================================================

CREATE TABLE IF NOT EXISTS system_settings (
  id            INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  setting_key   VARCHAR(80) NOT NULL,
  setting_value TEXT NULL,
  value_type    VARCHAR(20) NOT NULL DEFAULT 'text',  -- text | json | bool | secret
  group_name    VARCHAR(60) NOT NULL DEFAULT 'general',
  description   VARCHAR(300) NULL,
  updated_by    INT UNSIGNED NULL,
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_setting_key (setting_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS email_logs (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  recipient     VARCHAR(190) NOT NULL,
  subject       VARCHAR(300) NOT NULL,
  body_preview  TEXT NULL,
  status        VARCHAR(20) NOT NULL,       -- sent | simulated | failed
  provider      VARCHAR(30) NULL,
  error_message VARCHAR(500) NULL,
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_el_recipient (recipient),
  KEY idx_el_status (status, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS notifications (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id     BIGINT UNSIGNED NULL,
  admin_id    INT UNSIGNED NULL,
  title       VARCHAR(190) NOT NULL,
  body        VARCHAR(500) NULL,
  link        VARCHAR(255) NULL,
  is_read     TINYINT(1) NOT NULL DEFAULT 0,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_notif_user (user_id, is_read),
  KEY idx_notif_admin (admin_id, is_read),
  CONSTRAINT fk_notif_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_notif_admin FOREIGN KEY (admin_id) REFERENCES admins(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS support_requests (
  id           BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id      BIGINT UNSIGNED NULL,
  name         VARCHAR(160) NOT NULL,
  email        VARCHAR(190) NOT NULL,
  phone        VARCHAR(25) NULL,
  topic        VARCHAR(80) NOT NULL DEFAULT 'support', -- support | callback | complaint | feedback
  subject      VARCHAR(255) NOT NULL,
  message      TEXT NOT NULL,
  status       VARCHAR(20) NOT NULL DEFAULT 'open',    -- open | in_progress | resolved | closed
  assigned_to  INT UNSIGNED NULL,
  resolution   TEXT NULL,
  created_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_sr_status (status, created_at),
  CONSTRAINT fk_sr_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_sr_admin FOREIGN KEY (assigned_to) REFERENCES admins(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS file_records (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  category      VARCHAR(40) NOT NULL DEFAULT 'general',
  original_name VARCHAR(255) NOT NULL,
  stored_name   VARCHAR(255) NOT NULL,
  mime_type     VARCHAR(100) NOT NULL,
  size_bytes    INT UNSIGNED NOT NULL,
  owner_type    VARCHAR(20) NULL,
  owner_id      BIGINT UNSIGNED NULL,
  checksum      VARCHAR(64) NULL,
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  deleted_at    DATETIME NULL,
  KEY idx_fr_owner (owner_type, owner_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS backup_logs (
  id           BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  kind         VARCHAR(20) NOT NULL DEFAULT 'database',  -- database | application
  file_name    VARCHAR(255) NOT NULL,
  size_bytes   BIGINT UNSIGNED NULL,
  status       VARCHAR(20) NOT NULL DEFAULT 'success',   -- success | failed
  checksum     VARCHAR(64) NULL,
  note         VARCHAR(400) NULL,
  created_by   INT UNSIGNED NULL,
  created_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_bl_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS error_logs (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  level       VARCHAR(10) NOT NULL DEFAULT 'error',
  message     VARCHAR(500) NOT NULL,
  stack       TEXT NULL,
  url         VARCHAR(255) NULL,
  method      VARCHAR(10) NULL,
  ip_address  VARCHAR(60) NULL,
  user_ref    VARCHAR(60) NULL,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_el2_created (created_at, level)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS audit_logs (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  actor_type  VARCHAR(20) NOT NULL,        -- admin | customer | system
  actor_id    BIGINT UNSIGNED NULL,
  actor_email VARCHAR(190) NULL,
  action      VARCHAR(120) NOT NULL,
  entity      VARCHAR(80) NULL,
  entity_id   VARCHAR(60) NULL,
  summary     VARCHAR(500) NULL,
  ip_address  VARCHAR(60) NULL,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_audit_actor (actor_type, actor_id, created_at),
  KEY idx_audit_entity (entity, entity_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

/* ------------------------------ CRM ------------------------------ */

CREATE TABLE IF NOT EXISTS crm_leads (
  id           BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  enquiry_id   BIGINT UNSIGNED NULL,
  user_id      BIGINT UNSIGNED NULL,
  name         VARCHAR(160) NOT NULL,
  email        VARCHAR(190) NULL,
  phone        VARCHAR(25) NULL,
  company      VARCHAR(190) NULL,
  source       VARCHAR(60) NULL,
  category     VARCHAR(60) NULL,
  stage        VARCHAR(30) NOT NULL DEFAULT 'new',  -- new | contacted | qualified | quotation | won | lost
  value_estimate DECIMAL(12,2) NULL,
  assigned_to  INT UNSIGNED NULL,
  next_followup_at DATETIME NULL,
  notes        TEXT NULL,
  created_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_lead_stage (stage),
  KEY idx_lead_followup (next_followup_at),
  CONSTRAINT fk_lead_enquiry FOREIGN KEY (enquiry_id) REFERENCES enquiries(id) ON DELETE SET NULL,
  CONSTRAINT fk_lead_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_lead_admin FOREIGN KEY (assigned_to) REFERENCES admins(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS crm_notes (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  lead_id     BIGINT UNSIGNED NULL,
  customer_id BIGINT UNSIGNED NULL,
  admin_id    INT UNSIGNED NULL,
  note        TEXT NOT NULL,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_cn_lead (lead_id),
  KEY idx_cn_customer (customer_id),
  CONSTRAINT fk_cn_lead FOREIGN KEY (lead_id) REFERENCES crm_leads(id) ON DELETE CASCADE,
  CONSTRAINT fk_cn_customer FOREIGN KEY (customer_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_cn_admin FOREIGN KEY (admin_id) REFERENCES admins(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS crm_reminders (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  lead_id     BIGINT UNSIGNED NULL,
  customer_id BIGINT UNSIGNED NULL,
  admin_id    INT UNSIGNED NULL,
  remind_at   DATETIME NOT NULL,
  title       VARCHAR(190) NOT NULL,
  note        VARCHAR(500) NULL,
  status      VARCHAR(20) NOT NULL DEFAULT 'pending',  -- pending | done | cancelled
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_cr_due (status, remind_at),
  CONSTRAINT fk_cr_lead FOREIGN KEY (lead_id) REFERENCES crm_leads(id) ON DELETE CASCADE,
  CONSTRAINT fk_cr_customer FOREIGN KEY (customer_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_cr_admin FOREIGN KEY (admin_id) REFERENCES admins(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS customer_feedback (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id     BIGINT UNSIGNED NULL,
  order_id    BIGINT UNSIGNED NULL,
  rating      TINYINT NOT NULL,
  comment     TEXT NULL,
  is_published TINYINT(1) NOT NULL DEFAULT 0,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_cf_user (user_id),
  CONSTRAINT fk_cf_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_cf_order FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
