-- =============================================================
-- KRYOFALCON migration 041: remove the unwanted studio announcement
-- Removes only the seeded white promotional banner text/row. The
-- Design Studio page, navigation item and functionality stay intact.
-- Also removes stale logo paths from the saved brand settings.
-- =============================================================

DELETE FROM announcements
WHERE title = 'Custom Bottle Design Studio — now live'
  AND link_url = '/studio';

UPDATE system_settings
SET setting_value = JSON_REMOVE(
      setting_value,
      '$.emblemPath',
      '$.logoWhitePath',
      '$.faviconPath',
      '$.socialImagePath',
      '$.introFalconPath'
    )
WHERE setting_key = 'site_brand'
  AND JSON_VALID(setting_value)
  AND JSON_CONTAINS_PATH(setting_value, 'one', '$.emblemPath', '$.logoWhitePath', '$.faviconPath', '$.socialImagePath', '$.introFalconPath');
