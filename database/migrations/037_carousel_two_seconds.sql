-- One complete carousel photograph at a time, two seconds each.
-- Guarded and repeatable: it only rewrites the one configuration row.
SET @cfg := (SELECT setting_value FROM system_settings WHERE setting_key = 'carousel_config');

UPDATE system_settings
   SET setting_value = JSON_OBJECT(
         'autoplay', COALESCE(JSON_EXTRACT(@cfg, '$.autoplay'), CAST('true' AS JSON)),
         'interval', 2000
       )
 WHERE setting_key = 'carousel_config';

INSERT INTO system_settings (setting_key, setting_value, value_type, group_name, description)
SELECT 'carousel_config', '{"autoplay":true,"interval":2000}', 'json', 'website', 'Photo carousel settings'
 WHERE NOT EXISTS (SELECT 1 FROM system_settings WHERE setting_key = 'carousel_config');
