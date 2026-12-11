-- =============================================================
-- KRYOFALCON migration 021: DB-backed website photo carousel
-- =============================================================

CREATE TABLE IF NOT EXISTS carousel_items (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  title       VARCHAR(160) NOT NULL,
  alt_text    VARCHAR(190) NULL,
  file_path   VARCHAR(255) NOT NULL,
  link_url    VARCHAR(255) NULL,
  sort_order  INT NOT NULL DEFAULT 0,
  is_active   TINYINT(1) NOT NULL DEFAULT 1,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at  DATETIME NULL,
  UNIQUE KEY uq_carousel_path (file_path),
  KEY idx_carousel_active (is_active, sort_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

INSERT INTO system_settings (setting_key, setting_value, value_type, group_name, description)
VALUES ('carousel_config',
        '{"autoplay":true,"interval":5000,"visible_desktop":5,"visible_tablet":3,"visible_mobile":1}',
        'json', 'website', 'Photo carousel autoplay, rotation interval and visible image counts')
ON DUPLICATE KEY UPDATE setting_key = setting_key;
