-- Public product collection: only the five real KRYOFALCON bottle sizes
-- (200 ml, 250 ml, 500 ml, 750 ml, 1 litre) are sold as products.
-- 1. Hide the three "Bottle Shape" studio references and the custom-label
--    add-on from the public catalogue. Their rows stay in the database so the
--    Design Studio and Admin keep working.
-- 2. Keep their categories available in Admin, but the public products page
--    only lists categories that have an available product.
UPDATE products
   SET is_available = 0
 WHERE deleted_at IS NULL
   AND (product_kind = 'bottle_design' OR slug = 'customised-filled-bottle');

-- Make sure the five real sizes are public and in size order.
UPDATE products p
  JOIN bottle_sizes bs ON bs.id = p.bottle_size_id
   SET p.is_available = 1,
       p.category_id = (SELECT id FROM product_categories WHERE slug = 'packaged-drinking-water' LIMIT 1),
       p.sort_order = bs.volume_ml
 WHERE p.deleted_at IS NULL
   AND bs.volume_ml IN (200, 250, 500, 750, 1000);
