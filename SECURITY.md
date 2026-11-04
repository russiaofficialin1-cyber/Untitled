# Security

## Implemented controls

| Area | Control |
| --- | --- |
| Passwords | bcrypt hashing; never logged or stored in plaintext |
| Sessions | Signed httpOnly SameSite=Lax cookies, `saveUninitialized: false`, regenerated on login |
| Email OTP | Single-use codes, expiry, per-address rate limit (5/hour default) |
| Password reset | Random 64-hex token with expiry, delivered only to the verified address |
| CSRF | Double-submit cookie `kfy_csrf`; validated on `/api/*` and `/admin/*` mutations via header, body or query token |
| XSS | EJS escaping, strict CSP (`script-src 'self'`), no inline handlers |
| Headers | helmet: nosniff, frame-ancestors, referrer policy, etc. |
| SQL injection | Parameterised queries through a single pooled data layer |
| Brute force | Separate limiters: customer login 10/15 min, admin login 10/15 min, OTP 5/hour, enquiries 20/15 min, API 300/min |
| Uploads | Extension + MIME + size validation, randomised filenames, no execution, safe serving headers |
| Authorisation | Server-side RBAC per admin module; super-admin wildcard only for the seeded account |
| Admin 2FA | Optional TOTP, no paid SMS |
| Audit | `admin_activity_logs`, `audit_logs`, `error_logs`, `email_logs` (no secrets recorded) |
| Secrets | `.env` only, git-ignored, excluded from app archives; production refuses the default session secret |
| Recovery | Verified backups, retention policy, restored-into-scratch drill |

## Preview framing scope

The cloud preview panel embeds the site in an iframe, so development responses carry
`frame-ancestors 'self' https://*.style.dev http://*.style.dev` (extendable with `PREVIEW_FRAME_ANCESTORS`)
and omit `X-Frame-Options`. **Production is unaffected:** it sends `frame-ancestors 'none'` and
`X-Frame-Options: SAMEORIGIN`, so the live site cannot be framed at all. Keep those two branches
separate when editing `src/app.js`; `tests/12-frontend-assets.test.js` asserts both properties.

## Operator responsibilities

- Give every administrator a named account with the minimum role; no shared logins.
- Enable TOTP for all admin accounts.
- Keep `.env` readable only by the service account; store a copy in a password manager.
- Keep MySQL bound to localhost, remote root disabled, and grants limited to the project schemas.
- Review `npm audit` before each deploy and keep the lockfile committed.
- Copy backups off the machine and test a restore at least quarterly.
- Rotate SMTP credentials and any future gateway keys on staff changes.
- Do not paste secrets into chat, tickets, commits or documentation.

## Reporting

Security issues: support@kryofalcon.com (published support address; phone contacts are managed in the
admin panel). Never publish exploit details before a fix is available.

## Known scope limits

- No payment gateway is active; PayPal integration is prepared but disabled until the owner supplies
  credentials and explicitly approves activation.
- No SMS/WhatsApp/Maps/AI third-party services are used, which removes a class of credential-leak and
  billing risks but also means no automated phone verification or route calculation.
- Application-level controls do not replace server hardening, TLS, firewalling and monitoring.
