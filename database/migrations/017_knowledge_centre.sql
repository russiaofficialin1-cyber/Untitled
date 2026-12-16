-- =============================================================
-- KRYOFALCON migration 017: Drinking Water Knowledge Centre
-- Educational articles with admin-managed categories. Additive only.
-- =============================================================

CREATE TABLE IF NOT EXISTS knowledge_categories (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  name        VARCHAR(120) NOT NULL,
  slug        VARCHAR(140) NOT NULL,
  description VARCHAR(400) NULL,
  sort_order  INT NOT NULL DEFAULT 0,
  is_active   TINYINT(1) NOT NULL DEFAULT 1,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_knowledge_cat_slug (slug),
  KEY idx_knowledge_cat_active (is_active, sort_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS knowledge_articles (
  id            INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  category_id   INT UNSIGNED NULL,
  slug          VARCHAR(190) NOT NULL,
  title         VARCHAR(190) NOT NULL,
  summary       VARCHAR(400) NULL,
  body          MEDIUMTEXT NULL,
  hero_image    VARCHAR(255) NULL,
  author_name   VARCHAR(120) NULL,
  read_minutes  TINYINT UNSIGNED NULL,
  meta_title    VARCHAR(190) NULL,
  meta_description VARCHAR(300) NULL,
  status        VARCHAR(20) NOT NULL DEFAULT 'draft',   -- published | draft | scheduled
  publish_at    DATETIME NULL,
  sort_order    INT NOT NULL DEFAULT 0,
  view_count    INT UNSIGNED NOT NULL DEFAULT 0,
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at    DATETIME NULL,
  UNIQUE KEY uq_knowledge_slug (slug),
  KEY idx_knowledge_publish (status, publish_at),
  KEY idx_knowledge_cat (category_id, sort_order),
  CONSTRAINT fk_knowledge_cat FOREIGN KEY (category_id) REFERENCES knowledge_categories(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
