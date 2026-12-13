-- =============================================================
-- KRYOFALCON migration 033: five sizes on the Design Studio page
-- Additive and guarded. The statement only rewrites the old three-size
-- list, so an Admin edit made later is never overwritten.
-- =============================================================

UPDATE website_pages
   SET content = REPLACE(content,
         '250 ml / 500 ml / 1 litre',
         '200 ml / 250 ml / 500 ml / 750 ml / 1 litre'),
       summary = REPLACE(summary, '250 ml / 500 ml / 1 litre', '200 ml / 250 ml / 500 ml / 750 ml / 1 litre')
 WHERE content LIKE '%250 ml / 500 ml / 1 litre%';
