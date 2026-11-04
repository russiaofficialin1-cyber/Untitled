# Deployment

Summary of the production setup; the full walkthrough is `docs/KRYOFALCON_DEPLOYMENT_GUIDE.pdf`.

## Target

Single VPS: 2 vCPU / 4 GB RAM / 40 GB SSD, Ubuntu 22.04/24.04 LTS, Node.js 20+, MySQL 8, nginx
terminating TLS. This comfortably serves launch volumes (tens of thousands of page views, hundreds of
orders per month). It is not sized for millions of concurrent users.

## Steps

```bash
# 1. Code and dependencies
git clone <private-repo-url> /var/www/kryofalcon && cd /var/www/kryofalcon
npm ci --omit=dev

# 2. Environment
cp .env.example .env      # DB_*, SESSION_SECRET, APP_URL=https://kryofalcon.com, SMTP_*

# 3. Database
npm run db:setup

# 4. Admin account
node scripts/set-admin-password.js

# 5. Service (systemd) — see docs/KRYOFALCON_DEPLOYMENT_GUIDE.pdf for the unit file
systemctl enable --now kryofalcon

# 6. TLS + proxy (nginx) — proxy / to 127.0.0.1:3000, keep client_max_body_size 8m
certbot --nginx -d kryofalcon.com -d www.kryofalcon.com
```

## Health and logs

```bash
curl -fsS http://127.0.0.1:3000/health
journalctl -u kryofalcon -f
tail -f logs/server.log
```

## Backups (required before go-live)

```bash
15 2 * * *  cd /var/www/kryofalcon && npm run backup        >> logs/backup.log 2>&1
45 2 * * 0  cd /var/www/kryofalcon && npm run backup -- --app >> logs/backup.log 2>&1
```

Copy dumps off the server (rsync/rclone). Never serve `backups/` publicly.

## Cost estimate (INR / month)

| Item | Estimate |
| --- | --- |
| VPS 2 vCPU / 4 GB | ₹700 – ₹1,000 |
| Domain (annual, separate budget) | ≈ ₹2,000 / year |
| Transactional email | ₹0 – ₹400 |
| Off-site backup storage | ₹0 – ₹150 |
| Paid APIs (SMS, WhatsApp, Maps, AI, gateway) | ₹0 — not used at launch |

Realistic launch total: **under ₹1,000–1,500/month**. Growth requires managed MySQL, object storage
for uploads, multiple app processes and a CDN — budget for those when traffic demands them.

## Go-live checklist

- TLS with HSTS, HTTP redirected, `APP_URL` set to the https origin.
- Strong `SESSION_SECRET`, real DB password, SMTP credentials verified with a test OTP.
- Named admin accounts with least-privilege roles and TOTP enabled.
- MySQL not exposed publicly; remote root disabled.
- Daily backup cron plus one rehearsed restore.
- `/health` monitored; disk and log rotation configured.
