-- =============================================================
-- KRYOFALCON migration 019: customer identity
-- Permanent UID (U#####M), optional username, profile photo and
-- structured address fields. Backward-compatible: every existing
-- user is backfilled with a unique UID; no record is deleted.
-- =============================================================

ALTER TABLE users
  ADD COLUMN uid      VARCHAR(7)  NULL AFTER id,
  ADD COLUMN username VARCHAR(40) NULL AFTER uid;

-- Deterministic, collision-free backfill for existing rows:
-- 7919 and 100000 are coprime, so (id*7919+48291) mod 100000 repeats
-- only after 100000 ids.
UPDATE users
SET uid = CONCAT('U', LPAD((id * 7919 + 48291) % 100000, 5, '0'), 'M')
WHERE uid IS NULL;

ALTER TABLE users
  ADD UNIQUE KEY uq_users_uid (uid),
  ADD UNIQUE KEY uq_users_username (username);

ALTER TABLE user_profiles
  ADD COLUMN first_name    VARCHAR(80)  NULL AFTER full_name,
  ADD COLUMN last_name     VARCHAR(80)  NULL AFTER first_name,
  ADD COLUMN country_code  VARCHAR(8)   NULL AFTER phone,
  ADD COLUMN avatar_path   VARCHAR(255) NULL AFTER website,
  ADD COLUMN address_line1 VARCHAR(255) NULL AFTER avatar_path,
  ADD COLUMN address_line2 VARCHAR(255) NULL AFTER address_line1,
  ADD COLUMN city          VARCHAR(120) NULL AFTER address_line2,
  ADD COLUMN state         VARCHAR(120) NULL AFTER city,
  ADD COLUMN country       VARCHAR(120) NULL AFTER state,
  ADD COLUMN pincode       VARCHAR(20)  NULL AFTER country;
