-- =============================================================
-- KRYOFALCON migration 025: real 200 ml and 750 ml bottle photos
-- Owner uploaded KRYOFALCON-PRODUCT-BOTTLE-200ML.png.jpeg and
-- KRYOFALCON-PRODUCT-BOTTLE-750ML.png.jpeg to the GitHub repository.
-- Both files are real JPEG images (896x1120) of KRYOFALCON bottles with
-- the correct "200ml" and "750ml" badges. They were copied unchanged to
-- public/media/products/ with a .jpg extension so browsers serve them as
-- JPEG. The originals stay in the repository root.
-- =============================================================

UPDATE bottle_sizes
SET image_path = '/media/products/KRYOFALCON-PRODUCT-BOTTLE-200ML.jpg',
    image_status = 'verified',
    image_verified_at = UTC_TIMESTAMP()
WHERE volume_ml = 200 AND name = '200 ml' AND deleted_at IS NULL;

UPDATE bottle_sizes
SET image_path = '/media/products/KRYOFALCON-PRODUCT-BOTTLE-750ML.jpg',
    image_status = 'verified',
    image_verified_at = UTC_TIMESTAMP()
WHERE volume_ml = 750 AND name = '750 ml' AND deleted_at IS NULL;
