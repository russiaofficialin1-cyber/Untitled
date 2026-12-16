-- =============================================================
-- KRYOFALCON migration 011: website CMS (pages, menus, media)
-- Every frontend section has an admin-managed record here.
-- =============================================================

CREATE TABLE IF NOT EXISTS website_pages (
  id               INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  title            VARCHAR(190) NOT NULL,
  slug             VARCHAR(220) NOT NULL,
  template         VARCHAR(60) NOT NULL DEFAULT 'cms',   -- home | cms | products | contact ...
  summary          VARCHAR(400) NULL,
  content          MEDIUMTEXT NULL,
  hero_title       VARCHAR(190) NULL,
  hero_subtitle    VARCHAR(400) NULL,
  hero_image       VARCHAR(255) NULL,
  meta_title       VARCHAR(190) NULL,
  meta_description VARCHAR(300) NULL,
  meta_keywords    VARCHAR(300) NULL,
  og_image         VARCHAR(255) NULL,
  status           VARCHAR(20) NOT NULL DEFAULT 'published', -- published | draft | scheduled
  publish_at       DATETIME NULL,
  unpublish_at     DATETIME NULL,
  sort_order       INT NOT NULL DEFAULT 0,
  show_in_footer   TINYINT(1) NOT NULL DEFAULT 0,
  show_in_sitemap  TINYINT(1) NOT NULL DEFAULT 1,
  view_count       INT UNSIGNED NOT NULL DEFAULT 0,
  created_at       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at       DATETIME NULL,
  UNIQUE KEY uq_page_slug (slug),
  KEY idx_page_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Generic ordered content blocks inside a page (features, steps, cards...)
CREATE TABLE IF NOT EXISTS website_sections (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  page_id    INT UNSIGNED NOT NULL,
  key_name   VARCHAR(80) NOT NULL,        -- hero | features | process | gallery | cta ...
  title      VARCHAR(190) NULL,
  subtitle   VARCHAR(400) NULL,
  body       MEDIUMTEXT NULL,
  media      JSON NULL,                   -- [{type, src, alt, caption}]
  meta       JSON NULL,                   -- flexible per-section settings
  sort_order INT NOT NULL DEFAULT 0,
  is_active  TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_ws_page (page_id, sort_order),
  CONSTRAINT fk_ws_page FOREIGN KEY (page_id) REFERENCES website_pages(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS navigation_menus (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  location   VARCHAR(30) NOT NULL DEFAULT 'header',  -- header | footer | mobile
  label      VARCHAR(80) NOT NULL,
  url        VARCHAR(255) NOT NULL,
  page_id    INT UNSIGNED NULL,
  parent_id  INT UNSIGNED NULL,
  position   VARCHAR(30) NULL,           -- left | center | right
  sort_order INT NOT NULL DEFAULT 0,
  is_active  TINYINT(1) NOT NULL DEFAULT 0,
  open_new   TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_nav_location (location, sort_order),
  CONSTRAINT fk_nav_page FOREIGN KEY (page_id) REFERENCES website_pages(id) ON DELETE SET NULL,
  CONSTRAINT fk_nav_parent FOREIGN KEY (parent_id) REFERENCES navigation_menus(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS banners (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  title       VARCHAR(190) NOT NULL,
  subtitle    VARCHAR(400) NULL,
  image_desktop VARCHAR(255) NULL,
  image_mobile  VARCHAR(255) NULL,
  link_url    VARCHAR(255) NULL,
  cta_label   VARCHAR(80) NULL,
  location    VARCHAR(60) NOT NULL DEFAULT 'home_hero',  -- home_hero | inner_hero | strip
  sort_order  INT NOT NULL DEFAULT 0,
  status      VARCHAR(20) NOT NULL DEFAULT 'published',
  publish_at  DATETIME NULL,
  expire_at   DATETIME NULL,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_banner_location (location, sort_order, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS posters (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  title       VARCHAR(190) NOT NULL,
  description VARCHAR(500) NULL,
  image_path  VARCHAR(255) NOT NULL,
  link_url    VARCHAR(255) NULL,
  placement   VARCHAR(60) NOT NULL DEFAULT 'gallery',  -- gallery | popup | offers | home
  sort_order  INT NOT NULL DEFAULT 0,
  status      VARCHAR(20) NOT NULL DEFAULT 'published',
  publish_at  DATETIME NULL,
  expire_at   DATETIME NULL,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_poster_placement (placement, sort_order, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS galleries (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  title      VARCHAR(190) NOT NULL,
  slug       VARCHAR(220) NOT NULL,
  description VARCHAR(500) NULL,
  sort_order INT NOT NULL DEFAULT 0,
  is_active  TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_gallery_slug (slug)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS gallery_images (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  gallery_id INT UNSIGNED NOT NULL,
  image_path VARCHAR(255) NOT NULL,
  caption    VARCHAR(255) NULL,
  alt_text   VARCHAR(190) NULL,
  sort_order INT NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_gi_gallery (gallery_id),
  CONSTRAINT fk_gi_gallery FOREIGN KEY (gallery_id) REFERENCES galleries(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS testimonials (
  id           INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  author_name  VARCHAR(160) NOT NULL,
  author_role  VARCHAR(160) NULL,
  company      VARCHAR(190) NULL,
  content      TEXT NOT NULL,
  rating       TINYINT NULL,
  photo_path   VARCHAR(255) NULL,
  sort_order   INT NOT NULL DEFAULT 0,
  status       VARCHAR(20) NOT NULL DEFAULT 'published',
  created_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS faqs (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  category    VARCHAR(120) NULL,
  question    VARCHAR(300) NOT NULL,
  answer      TEXT NOT NULL,
  sort_order  INT NOT NULL DEFAULT 0,
  status      VARCHAR(20) NOT NULL DEFAULT 'published',
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_faq_category (category, sort_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS founders (
  id           INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  name         VARCHAR(160) NOT NULL,
  designation  VARCHAR(160) NULL,
  description  TEXT NULL,
  photo_path   VARCHAR(255) NULL,
  sort_order   INT NOT NULL DEFAULT 0,
  status       VARCHAR(20) NOT NULL DEFAULT 'published',
  created_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at   DATETIME NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS offers (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  title       VARCHAR(190) NOT NULL,
  code        VARCHAR(60) NULL,
  description VARCHAR(500) NULL,
  discount_note VARCHAR(120) NULL,
  terms       VARCHAR(500) NULL,
  valid_from  DATE NULL,
  valid_until DATE NULL,
  status      VARCHAR(20) NOT NULL DEFAULT 'published',
  sort_order  INT NOT NULL DEFAULT 0,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS announcements (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  title       VARCHAR(190) NOT NULL,
  message     VARCHAR(500) NOT NULL,
  style       VARCHAR(20) NOT NULL DEFAULT 'info',  -- info | warning | success
  link_url    VARCHAR(255) NULL,
  status      VARCHAR(20) NOT NULL DEFAULT 'published',
  publish_at  DATETIME NULL,
  expire_at   DATETIME NULL,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS social_links (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  platform   VARCHAR(60) NOT NULL,
  url        VARCHAR(255) NOT NULL,
  icon       VARCHAR(60) NULL,
  sort_order INT NOT NULL DEFAULT 0,
  is_active  TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Contact numbers are NEVER hardcoded; admin adds/edits/hides/reorders at least 5.
CREATE TABLE IF NOT EXISTS contact_numbers (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  label      VARCHAR(80) NOT NULL,          -- Sales | Support | Bulk Orders | Dealer Enquiry | WhatsApp
  number     VARCHAR(30) NULL,             -- empty until the owner supplies real numbers
  whatsapp   VARCHAR(30) NULL,
  sort_order INT NOT NULL DEFAULT 0,
  is_active  TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
