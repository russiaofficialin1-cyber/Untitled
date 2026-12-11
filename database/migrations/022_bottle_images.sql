-- =============================================================
-- KRYOFALCON migration 022: real bottle images and status
-- 200 ml and 750 ml are configurable but stay "awaiting_image"
-- until the owner supplies real photographs and print dimensions.
-- =============================================================

ALTER TABLE bottle_sizes
  ADD COLUMN description       VARCHAR(500) NULL AFTER badge_text,
  ADD COLUMN image_path        VARCHAR(255) NULL AFTER description,
  ADD COLUMN image_status      VARCHAR(20)  NOT NULL DEFAULT 'awaiting_image' AFTER image_path,
  ADD COLUMN image_verified_at DATETIME     NULL AFTER image_status,
  ADD COLUMN bottles_per_carton INT UNSIGNED NULL AFTER label_height_mm;

INSERT IGNORE INTO bottle_sizes (name, slug, volume_ml, badge_text, sort_order, is_active, image_status)
VALUES ('200 ml', '200ml', 200, '200ml', 5, 1, 'awaiting_image'),
       ('750 ml', '750ml', 750, '750ml', 25, 1, 'awaiting_image');

-- The 1 litre image is a real KRYOFALCON 1L product photo from the owner's
-- upload set. It is marked "uploaded", not "verified", until the owner confirms it.
UPDATE bottle_sizes
SET image_path = '/media/carousel/KRYOFALCON-PRODUCT-BOTTLE-1L.png.jpeg',
    image_status = 'uploaded'
WHERE volume_ml = 1000 AND image_path IS NULL;

-- Confirmed starting carton configuration: 1 litre = 12 bottles per carton.
-- Other sizes stay NULL until the owner supplies the real carton quantity.
UPDATE bottle_sizes SET bottles_per_carton = 12 WHERE volume_ml = 1000 AND bottles_per_carton IS NULL;
