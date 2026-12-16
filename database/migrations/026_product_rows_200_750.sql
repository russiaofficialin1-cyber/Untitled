-- =============================================================
-- KRYOFALCON migration 026: catalogue rows for the 200 ml and 750 ml sizes
-- The two sizes existed only as bottle sizes, so the catalogue had no product
-- to price or to show in the shop. These rows are DRAFT on purpose:
-- price, carton quantity and minimum order stay unset until the owner supplies
-- them in Admin → Catalogue / Pricing. carton_qty = 0 and moq_units = 0 mean
-- "not configured yet" and the website says so instead of showing a made-up number.
-- =============================================================

INSERT INTO products (category_id, bottle_size_id, name, slug, product_kind, sku, short_desc,
                      material, moq_units, carton_qty, unit_label, price_status, price_note,
                      is_available, in_stock, is_featured, sort_order)
SELECT NULL, bs.id, 'KRYOFALCON Packaged Drinking Water 200 ml', 'kryofalcon-water-200ml', 'filled', NULL,
       'Compact 200 ml food-grade PET bottle with the fitted KRYOFALCON label.',
       'Food-grade PET', 0, 0, 'bottle', 'draft',
       'Carton quantity, minimum order and price are pending owner confirmation.',
       1, 1, 0, 4
FROM bottle_sizes bs
WHERE bs.volume_ml = 200 AND bs.name = '200 ml' AND bs.deleted_at IS NULL
  AND NOT EXISTS (SELECT 1 FROM products p WHERE p.bottle_size_id = bs.id AND p.deleted_at IS NULL);

INSERT INTO products (category_id, bottle_size_id, name, slug, product_kind, sku, short_desc,
                      material, moq_units, carton_qty, unit_label, price_status, price_note,
                      is_available, in_stock, is_featured, sort_order)
SELECT NULL, bs.id, 'KRYOFALCON Packaged Drinking Water 750 ml', 'kryofalcon-water-750ml', 'filled', NULL,
       'Large 750 ml food-grade PET bottle with the fitted KRYOFALCON label.',
       'Food-grade PET', 0, 0, 'bottle', 'draft',
       'Carton quantity, minimum order and price are pending owner confirmation.',
       1, 1, 0, 5
FROM bottle_sizes bs
WHERE bs.volume_ml = 750 AND bs.name = '750 ml' AND bs.deleted_at IS NULL
  AND NOT EXISTS (SELECT 1 FROM products p WHERE p.bottle_size_id = bs.id AND p.deleted_at IS NULL);
