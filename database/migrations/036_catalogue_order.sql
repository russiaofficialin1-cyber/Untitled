-- The custom-label bottle is an add-on to the five sizes, so it lists after
-- them rather than first.
UPDATE products
   SET sort_order = 1100
 WHERE deleted_at IS NULL
   AND slug = 'customised-filled-bottle';
