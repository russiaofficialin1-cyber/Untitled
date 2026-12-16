-- =============================================================
-- KRYOFALCON migration 016: company profile versioning for labels
-- Additive only. The profile itself lives in system_settings
-- ('company_profile'); every saved revision is kept here so an approved
-- label can be traced back to the exact company details it was printed with.
-- =============================================================

CREATE TABLE IF NOT EXISTS company_profile_history (
  id           BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  profile_json JSON NOT NULL,
  action       VARCHAR(30) NOT NULL DEFAULT 'save',   -- save | verify
  actor_id     INT UNSIGNED NULL,
  created_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_cph_created (created_at),
  CONSTRAINT fk_cph_admin FOREIGN KEY (actor_id) REFERENCES admins(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Which company-information revision a saved label artwork used.
ALTER TABLE design_versions
  ADD COLUMN profile_version_id BIGINT UNSIGNED NULL AFTER artwork_file,
  ADD KEY idx_dv_profile (profile_version_id);
