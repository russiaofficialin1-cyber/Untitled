-- =============================================================
-- KRYOFALCON migration 032: show three carousel photos at a time
-- The owner asked for a five-photo slider that visibly changes every
-- two seconds. Showing all five at once made the rotation invisible on a
-- desktop. With three in view the track advances every 2 s, wraps back to
-- the first photo and never duplicates an image.
-- Guarded: only changes the old 5 / 3 values, so an Admin choice is kept.
-- =============================================================

UPDATE system_settings
   SET setting_value = REPLACE(REPLACE(setting_value,
         '"visible_desktop":5', '"visible_desktop":3'),
         '"visible_tablet":3', '"visible_tablet":2')
 WHERE setting_key = 'carousel_config'
   AND setting_value LIKE '%"visible_desktop":5%'
   AND setting_value LIKE '%"visible_tablet":3%';
