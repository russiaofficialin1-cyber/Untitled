-- =============================================================
-- KRYOFALCON migration 028: real 250 ml and 500 ml bottle photos
-- Owner uploaded KRYOFALCON-PRODUCT-BOTTLE-250ML.png.jpeg and
-- KRYOFALCON-PRODUCT-BOTTLE-500ML.png.jpeg (commit 70868ae).
-- Both are real JPEG files (896x1120) of KRYOFALCON bottles; the label
-- badges read "250ml" and "500ml", so the mapping is confirmed by eye.
-- The files are copied byte-for-byte to public/media/products/ with a
-- .jpg extension so the browser serves them as JPEG. The owner copies
-- stay untouched in the repository root.
-- All five sizes now carry a verified product photograph.
-- =============================================================

UPDATE bottle_sizes
SET image_path = '/media/products/KRYOFALCON-PRODUCT-BOTTLE-250ML.jpg',
    image_status = 'verified',
    image_verified_at = UTC_TIMESTAMP()
WHERE volume_ml = 250 AND name = '250 ml' AND deleted_at IS NULL;

UPDATE bottle_sizes
SET image_path = '/media/products/KRYOFALCON-PRODUCT-BOTTLE-500ML.jpg',
    image_status = 'verified',
    image_verified_at = UTC_TIMESTAMP()
WHERE volume_ml = 500 AND name = '500 ml' AND deleted_at IS NULL;
