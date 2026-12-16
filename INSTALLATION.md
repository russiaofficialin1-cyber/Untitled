# Installation

## Prerequisites

| Requirement | Minimum | Notes |
| --- | --- | --- |
| Node.js | 20 LTS | Tested on Node 26 |
| MySQL | 8.0 | Tested on 8.4; InnoDB required |
| OS | Any modern Linux or Windows | Windows uses the `.bat` command files |
| RAM | 1 GB dev / 4 GB production | MySQL plus the Node process |

## 1. Get the code

```bash
git clone <private-repo-url> KRYOFALCON
cd KRYOFALCON
```

## 2. Install dependencies

```bash
npm ci          # uses package-lock.json; add --include=dev for tests and doc generation
```

## 3. Configure the environment

```bash
cp .env.example .env
```

| Variable | Required | Meaning |
| --- | --- | --- |
| `NODE_ENV` | yes | `development` or `production` |
| `PORT` | yes | HTTP port (default 3000) |
| `APP_URL` | yes | Public origin used in emails and links |
| `APP_NAME` | no | Brand name (KRYOFALCON) |
| `SESSION_SECRET` | **yes in production** | Long random string; start-up refuses the dev default in production |
| `DB_HOST` / `DB_PORT` | yes | MySQL address |
| `DB_NAME` / `DB_USER` / `DB_PASSWORD` | yes | Application database and account |
| `TEST_DB_NAME` | no | Test schema (default `kryofalcon_test_db`) |
| `UPLOAD_DIR` / `MAX_UPLOAD_MB` | no | Upload location and size cap (default 5 MB) |
| `EMAIL_PROVIDER` | no | `smtp` or `log` (log writes to `email_logs` only) |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_SECURE` / `SMTP_USER` / `SMTP_PASS` | for email | Provider credentials |
| `EMAIL_FROM` / `SUPPORT_EMAIL` | no | Sender and published support address |
| `BACKUP_DIR` / `BACKUP_RETENTION_DAYS` | no | Backup location and retention (default 30 days) |
| `OTP_MAX_PER_HOUR` / `LOGIN_MAX_PER_15MIN` | no | Rate-limit thresholds |

Never commit `.env`. In production keep it readable only by the service account.

## 4. Database

```bash
npm run db:setup     # creates the schema if absent, applies migrations, seeds reference data
```

The setup never drops or renames an existing database. See `DATABASE_SETUP.md`.

## 5. Administrator account

```bash
node scripts/set-admin-password.js            # prompts for email and password
```

Then sign in at `/admin/login`. Enable TOTP in the admin security settings for real deployments.

## 6. Verify

```bash
npm test                       # automated suite on the test database
npm start                      # then open http://localhost:3000/health
```

## Windows

Double-click `KRYOFALCON_SETUP.bat`. It checks Node/npm, creates `.env` from the example, installs
dependencies, verifies the database connection and runs the setup. Use `KRYOFALCON_START.bat` and
`KRYOFALCON_STOP.bat` afterwards.

## Linux

```bash
./KRYOFALCON_SETUP.sh
./KRYOFALCON_START.sh      # writes logs/server.pid, logs to logs/server.log
./KRYOFALCON_STOP.sh
```

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| `DATABASE ERROR: ECONNREFUSED` | MySQL not running, or wrong `DB_HOST`/`DB_PORT` |
| `ER_ACCESS_DENIED_ERROR` | Wrong `DB_USER`/`DB_PASSWORD`, or missing grants |
| Start-up refuses the session secret | Set a real `SESSION_SECRET` in `.env` for production |
| Uploads rejected | File over `MAX_UPLOAD_MB` or not an allowed image/PDF type |
| OTP email not received | `EMAIL_PROVIDER=log` writes to `email_logs`; configure SMTP for real delivery |
