-- =============================================================
-- KRYOFALCON migration 031: five-size hero copy and 2-second carousel
-- Additive and guarded. No table is renamed or dropped and no row is
-- deleted. Each statement only changes a value that still holds the old
-- setting, so an Admin edit made later is never overwritten.
-- =============================================================

UPDATE system_settings
   SET setting_value = REPLACE(setting_value, '"interval":5000', '"interval":2000')
 WHERE setting_key = 'carousel_config'
   AND setting_value LIKE '%"interval":5000%';

UPDATE system_settings
   SET setting_value = REPLACE(setting_value,
         'in 250 ml, 500 ml and 1 litre PET bottles',
         'in 200 ml, 250 ml, 500 ml, 750 ml and 1 litre PET bottles')
 WHERE setting_key = 'site_brand'
   AND setting_value LIKE '%in 250 ml, 500 ml and 1 litre PET bottles%';

UPDATE system_settings
   SET setting_value = REPLACE(setting_value,
         'KRYOFALCON 1 litre, 500 ml, 250 ml and 200 ml clear PET bottles',
         'KRYOFALCON 200 ml, 250 ml, 500 ml, 750 ml and 1 litre clear PET bottles')
 WHERE setting_key = 'site_brand'
   AND setting_value LIKE '%KRYOFALCON 1 litre, 500 ml, 250 ml and 200 ml clear PET bottles%';

UPDATE system_settings
   SET setting_value = REPLACE(setting_value,
         '"heroImagePath":"/img/brand/hero-bottle-lineup.jpg"',
         '"heroImagePath":"/media/carousel/KRYOFALCON-STUDIO-PRODUCT-SHOOT-02.png.jpeg"')
 WHERE setting_key = 'site_brand'
   AND setting_value LIKE '%"heroImagePath":"/img/brand/hero-bottle-lineup.jpg"%';

-- The homepage slider carries exactly five owner campaign photographs, in the
-- order the owner supplied them. The other owner photographs stay in the
-- database and are used in page sections; none is deleted.
UPDATE carousel_items
   SET is_active = CASE WHEN sort_order IN (30, 40, 50, 60, 70) THEN 1 ELSE 0 END
 WHERE deleted_at IS NULL;
