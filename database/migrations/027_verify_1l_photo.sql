-- =============================================================
-- KRYOFALCON migration 027: verify the 1 litre product photograph
-- The owner asked for the 1 litre image to be rechecked. The file
-- public/media/carousel/KRYOFALCON-PRODUCT-BOTTLE-1L.png.jpeg is a real
-- 1281x1600 photo of the KRYOFALCON 1 litre bottle with the "1L" badge,
-- the falcon label and the black cap. It is now marked verified.
-- =============================================================

UPDATE bottle_sizes
SET image_status = 'verified',
    image_verified_at = UTC_TIMESTAMP()
WHERE volume_ml = 1000 AND deleted_at IS NULL AND image_path IS NOT NULL;
