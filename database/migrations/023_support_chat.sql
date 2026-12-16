-- =============================================================
-- KRYOFALCON migration 023: website-only support chat + film playback
-- Additive only. No existing record is changed or removed.
-- =============================================================

CREATE TABLE IF NOT EXISTS support_conversations (
  id             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  ticket_number  VARCHAR(40) NOT NULL,
  user_id        BIGINT UNSIGNED NULL,
  guest_name     VARCHAR(120) NULL,
  guest_email    VARCHAR(190) NULL,
  guest_phone    VARCHAR(25) NULL,
  subject        VARCHAR(190) NULL,
  status         VARCHAR(20) NOT NULL DEFAULT 'open',
  last_message_at DATETIME NULL,
  created_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_support_ticket (ticket_number),
  KEY idx_support_user (user_id, created_at),
  KEY idx_support_status (status, last_message_at),
  CONSTRAINT fk_support_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS support_messages (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  conversation_id BIGINT UNSIGNED NOT NULL,
  sender_type     VARCHAR(12) NOT NULL,
  sender_id       INT UNSIGNED NULL,
  body            TEXT NOT NULL,
  is_read         TINYINT(1) NOT NULL DEFAULT 0,
  created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_support_msg (conversation_id, id),
  CONSTRAINT fk_support_msg_conv FOREIGN KEY (conversation_id) REFERENCES support_conversations(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS support_settings (
  id           TINYINT UNSIGNED NOT NULL PRIMARY KEY DEFAULT 1,
  display_name VARCHAR(120) NOT NULL DEFAULT 'KRYOFALCON Support',
  country_code VARCHAR(8) NOT NULL DEFAULT '+91',
  phone        VARCHAR(25) NULL,
  hours        VARCHAR(190) NULL,
  welcome_text VARCHAR(400) NOT NULL DEFAULT 'Ask us about bottle sizes, custom labels, cartons and delivery.',
  phone_enabled TINYINT(1) NOT NULL DEFAULT 0,
  updated_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

INSERT IGNORE INTO support_settings (id, display_name, phone_enabled)
VALUES (1, 'KRYOFALCON Support', 0);

ALTER TABLE site_videos
  ADD COLUMN autoplay TINYINT(1) NOT NULL DEFAULT 1 AFTER is_active,
  ADD COLUMN loop_video TINYINT(1) NOT NULL DEFAULT 1 AFTER autoplay,
  ADD COLUMN muted TINYINT(1) NOT NULL DEFAULT 1 AFTER loop_video;
