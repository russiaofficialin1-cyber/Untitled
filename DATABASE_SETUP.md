# Database setup

## Schemas

| Schema | Purpose |
| --- | --- |
| `kryofalcon_db` | Development / production application data |
| `kryofalcon_test_db` | Automated tests only — created from the same migrations |

Both are owned by the dedicated account `kryofalcon_user`. No other project shares this account, and
the test suite forces `DB_NAME=kryofalcon_test_db` before configuration loads, so tests cannot reach
development data.

## Creating the database

```bash
npm run db:setup
```

Runs, in order: schema creation (if absent) → migrations → seeds. Existing databases are never
dropped or renamed. Individual steps:

```bash
npm run migrate    # apply pending migrations only
npm run seed       # reference data only
```

## Conventions

- Engine InnoDB, charset utf8mb4/utf8mb4_unicode_ci.
- Money as `DECIMAL`, never floating point.
- Timestamps stored in UTC (`DATETIME`), rendered per the viewer's locale.
- Surrogate primary keys (`BIGINT UNSIGNED AUTO_INCREMENT`); natural keys carry `UNIQUE` indexes
  (email, slug, code, order number).
- Foreign keys on every relationship with `RESTRICT`/`SET NULL` for business records and `CASCADE`
  only for dependent child rows.
- Soft delete (`deleted_at`) for recoverable business records; audit/activity logs record who
  changed what.
- Reference data (roles, permissions, bottle sizes, templates, delivery zones, CMS pages, policies)
  is seeded, never hard-coded in the application.

## Seeded reference data

Products (250 ml, 500 ml, 1 L), 168 design templates in 24 categories, 22 delivery cities with PIN
codes and 4 zones, roles and permissions, CMS pages with policy text, FAQs and site settings.

## Creating the test schema

```bash
node -e "process.env.DB_NAME='kryofalcon_test_db'; require('./database/setup')"
npm test
```

## Restore drill

Restoring into a scratch schema proves the dump before it is trusted:

```bash
npm run backup -- --db kryofalcon_db
npm run backup -- --restore backups/<dump>.sql --into kryofalcon_restore_check --yes
# verify a login/order against the scratch schema, then drop it
```

The automated suite performs this drill (`tests/10-backup.test.js`), including a row created through
the HTTP API, and drops the scratch schema afterwards.

## Grants

```sql
CREATE USER 'kryofalcon_user'@'127.0.0.1' IDENTIFIED BY '<strong-password>';
GRANT ALL PRIVILEGES ON kryofalcon_db.*      TO 'kryofalcon_user'@'127.0.0.1';
GRANT ALL PRIVILEGES ON kryofalcon_test_db.* TO 'kryofalcon_user'@'127.0.0.1';
```

Do not grant global privileges and do not reuse credentials from another project.
