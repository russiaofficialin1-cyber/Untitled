-- Public catalogue clean-up.
-- 1. The three "Bottle Shape — …" rows are internal studio options, not products
--    a customer can order. Hide them from the public catalogue; keep the rows.
-- 2. The 200 ml and 750 ml products belong to the Packaged Drinking Water
--    category and must sort with the other three sizes.
-- 3. MOQ and carton quantities for the new sizes stay at 0 until the owner
--    confirms them; the pages now say so instead of printing "0".
UPDATE products
   SET is_available = 0
 WHERE deleted_at IS NULL
   AND name LIKE 'Bottle Shape%';

UPDATE products
   SET category_id = (SELECT id FROM product_categories WHERE slug = 'packaged-drinking-water' LIMIT 1)
 WHERE deleted_at IS NULL
   AND bottle_size_id IN (SELECT id FROM bottle_sizes WHERE volume_ml IN (200, 750));

UPDATE products p
  JOIN bottle_sizes bs ON bs.id = p.bottle_size_id
   SET p.sort_order = bs.volume_ml
 WHERE p.deleted_at IS NULL
   AND bs.volume_ml IN (200, 250, 500, 750, 1000);
