-- =============================================================
-- KRYOFALCON migration 018: Website films (advert videos)
-- Admin-managed video sections separate from the intro film.
-- Additive only; no existing table is changed.
-- =============================================================

CREATE TABLE IF NOT EXISTS site_videos (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  title       VARCHAR(160) NOT NULL,
  subtitle    VARCHAR(400) NULL,
  section_key VARCHAR(60) NOT NULL DEFAULT 'general',
  file_path   VARCHAR(255) NOT NULL,
  poster_path VARCHAR(255) NULL,
  caption     VARCHAR(400) NULL,
  sort_order  INT NOT NULL DEFAULT 0,
  is_active   TINYINT(1) NOT NULL DEFAULT 1,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_site_video_path (file_path),
  KEY idx_site_video_place (section_key, is_active, sort_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
