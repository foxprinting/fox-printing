# Security checklist

Every line of the `SECURITY:` section of `Website Specs.txt`, with its status.

- **[x] In files** - already implemented in this repository.
- **[ ] Hosting task** - cannot be done from static files; do it in the hosting control panel / CDN / registrar and tick it off.
- **[N/A]** - not applicable to a static, no-login, no-database site; re-check if that ever changes.

This site is deliberately a pure static portfolio: no CMS, no database, no user accounts, no form backend. That removes whole classes of risk (SQLi, auth bypass, plugin CVEs) instead of defending against them.

---

## Transport & Encryption

- [x] **HTTPS everywhere** - [ ] hosting task: terminate TLS 1.2+ at the host/CDN; all asset URLs here are relative, so no mixed content is possible once the page itself is HTTPS.
- [x] **HTTP -> HTTPS 301 on all domain variants** - done at the Cloudflare edge: plain HTTP upgrades to HTTPS and `www.` 301s to the apex. The `.htaccess` templates stay for Apache portability.
- [x] **HSTS** `max-age=63072000; includeSubDomains; preload` - sent by `.htaccess`; only submit to the preload list once HTTPS is live and stable.
- [x] **No mixed content** - no absolute HTTP URLs anywhere in the source.
- [ ] **Certificate auto-renewal + expiry monitoring** - [ ] hosting task: enable auto-renewal (Let's Encrypt/ACME) and an expiry alert (e.g. 30/14/7 days).
- [x] **Complete certificate chain** - done 2026-12-30: verified served chain leaf (CN=foxprinting.xyz, Google Trust Services WE6) -> GTS Root R4, verify return code 0; SAN covers apex + www + *.www; 90-day cert, auto-renewed by Cloudflare.

## Security Headers

All sent by `.htaccess` (Apache) and documented below for nginx; the `<meta http-equiv>` CSP in each HTML file is defence-in-depth only (it cannot enforce `frame-ancestors`).

- [x] **CSP** - `default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; upgrade-insecure-requests`. No inline scripts/styles are used, so nothing needs `'unsafe-inline'`. `upgrade-insecure-requests` upgrades any stray HTTP subresource request to HTTPS as belt-and-braces for the no-mixed-content rule.
- [x] **X-Content-Type-Options: nosniff**
- [x] **X-Frame-Options: DENY** (plus CSP `frame-ancestors 'none'` at the header level)
- [x] **Referrer-Policy: strict-origin-when-cross-origin**
- [x] **Permissions-Policy** - camera, microphone, geolocation, payment, USB, serial, display-capture, screen-wake-lock, FLoC all disabled; add more if a feature is ever used.
- [x] **COOP `same-origin` + COEP `require-corp`** - note: if you ever embed a cross-origin iframe (e.g. a Turnstile widget or a video), that embed will need CORP/CSP `frame-src` exceptions; revisit this line when adding embeds.

## Authentication & Access Control

- [N/A] MFA/2FA, password policy, hashing, rate limiting on logins, lockouts, session timeouts, secure cookie flags, least privilege, default admin usernames, ex-contractor accounts, password manager - **no authentication exists on this site** (static files only). If a CMS or admin panel is ever added, apply this whole block there (FIDO2/WebAuthn preferred over SMS) and update this file.
- [ ] **Hosting control panel / registrar / SSH accounts:** [ ] hosting task: unique strong passwords (15+ chars) in a password manager, MFA on hosting, SFTP/SSH keys only, and remove any shared or agency-held credentials.

## Input Validation & Data Protection

- [x] Server-side validation on the one dynamic surface - `POST /api/commission` (`worker/index.js`) re-checks every field the client sends: category allowlist, name/email/description lengths, email shape, the budget cross-check, image count/size/MIME, model extension/size, and a total-upload cap under the mail platform's limit. Nothing is stored server-side (the email is the record), so there are no queries to parameterise and nothing at rest to encrypt; the client-side checks in `site/js/commissions.js` are UX only and never trusted.
- [x] Output encoding where it matters: the endpoint HTML-escapes every submitted value before it lands in the notification email (and the no-JS fallback page escapes too).
- [x] CSRF posture: the endpoint takes no credentials and sets no cookies (the site has none), requires a same-origin POST (CSP `form-action 'self'`), and its only side effect is one email to the owner - a forged request is spam at worst, caught by the honeypot below.
- [ ] If a CMS or stored-data feature is ever added: parameterized queries or a sanitising backend, CSRF tokens on every state-changing request, storage outside the web root, malware scan on uploads, and encryption at rest.
- [x] **Data minimisation** - the site collects and stores nothing about visitors; no analytics, no cookies.

## Software & Dependencies

- [x] **Zero runtime dependencies** - no npm/composer packages, no plugins, no themes; nothing to audit, abandon, or leave unpatched. `js/main.js` is ~30 lines of vanilla JS.
- [ ] **If dependencies are ever added:** [ ] hosting task - lock versions, run `npm audit` / Dependabot / Snyk in CI, keep the runtime (PHP/Node/Python) on a supported branch, avoid components with 12+ months without updates.

## Network & Infrastructure

- [x] **WAF (managed ruleset via CDN, e.g. Cloudflare)** - done 2026-12-30: Cloudflare Managed **Free** Ruleset deployed to the zone's `http_request_firewall_managed` entrypoint (the full Managed Ruleset is not entitled on the free plan); entrypoint ruleset `f1dab7ab`, one `execute` rule, expression `true`.
- [ ] **Server firewall: close unused ports** - [ ] hosting task.
- [ ] **Isolated hosting account** - [ ] hosting task: this site gets its own account, separate from any other site you run.
- [x] **SFTP/SSH only, no plain FTP** - deploy over SFTP/SSH; nothing here uses FTP.
- [x] **Directory listing disabled** - `Options -Indexes` in `.htaccess`.
- [x] **Hide server version** - `ServerSignature Off` + `Header unset X-Powered-By` here; set `ServerTokens Prod` in the server config and mask the `Server` header at the CDN/nginx level.
- [N/A] Block unused endpoints (XML-RPC etc.) - none exist; re-check if a CMS is added.

## File & Directory Protection

- [x] `.env`, dotfiles and dot-directories (except `.well-known`), `*.bak`, `*.sql`, `*.ini`, `*.log`, `composer.json`, `package.json` blocked via `FilesMatch`/`RewriteRule` in `.htaccess`. Server-side script extensions (`php`, `phar`, `phtml`, `cgi`, `pl`, `py`, `sh`) are denied too - this is a static site, so anything executable should 403/404 (this also covers `wp-config.php`-style files if one ever landed here by accident).
- [x] **No debug files in production** - none exist; keep it that way.
- [x] **No source maps** - none shipped; if a build step is added later, disable `.map` output in production.
- [x] **Debug off** - no server-side code here; for any future backend set `APP_DEBUG=false` / `display_errors=Off`.

## Backups & Recovery

- [ ] **Daily automated backups** of the site folder - [ ] hosting task or scheduled job (the whole site is a folder; a zip/rsync per day is enough).
- [ ] **3-2-1 rule** - [ ] hosting task: 3 copies, 2 storage types, 1 off-hosting-account (e.g. local + cloud storage bucket + off-site).
- [ ] **30 days of history** - [ ] hosting task: keep at least 30 days of restore points.
- [ ] **Tested restores every 6 months** - [ ] hosting task: calendar reminder; restore to a staging URL and check headers + pages.

## Monitoring & Alerting

- [ ] **Uptime monitoring with alerts** - built 2026-12-31 (checklist D1): a cron on the site's own Worker checks the homepage every 10 minutes and mails the owner on transitions. Goes live with the next deploy; tick this line once that deploy is confirmed.
- [ ] **Security alerts: file changes, new accounts, login spikes** - [ ] hosting task: file-integrity monitoring on the served folder; hosting auth logs if any panel exists.
- [ ] **Log retention 90+ days, off-server** - [ ] hosting task: ship access/auth/error logs off the web server, keep 90 days.
- [ ] **Periodic log review** - [ ] hosting task: monthly look for 404 spikes, brute-force bursts, odd geo traffic.
- [ ] **Google Search Console** - [ ] hosting task: the verification TXT is live in the zone (checklist D4); owner verifies the domain property in GSC and enables malware/manual-action alerts.
- [ ] **Malware / file-integrity scanning on a schedule** - [ ] hosting task.
- [ ] **Dependency vulnerability alerts** - [N/A] no dependencies today; enable Dependabot/GitHub security alerts the moment one is added.

## Domain & DNS

- [ ] **Registrar transfer lock** - [ ] hosting task.
- [ ] **Auto-renewal with a valid payment method** - [ ] hosting task.
- [ ] **2FA on registrar and DNS provider accounts** - [ ] hosting task: FIDO2/WebAuthn keys preferred.
- [ ] **SPF, DKIM, DMARC (at minimum monitoring)** - [ ] hosting task: publish SPF + DKIM (from the email provider) and a DMARC record at `p=none` first, move to `p=quarantine/reject` once reports look clean.
- [x] **CAA records matching the CAs used** - done 2026-12-30: `issue "pki.goog"`, `issuewild "pki.goog"` (cert issuer is Google Trust Services; SAN includes a wildcard) + `iodef "mailto:business.foxprinting@gmail.com"`.
- [x] **DNSSEC if supported** - done 2026-12-30: enabled at Cloudflare (zone signing live, status pending until the DS is published); OWNER still owes the registrar side: add DS `2371 13 2 225A8D2BB486DA73FEBEB22321565E7B8CCF1A0D6697671383128E6825313681` (key tag 2371, ECDSAP256SHA256).
- [ ] **No dangling DNS records** - [ ] hosting task: audit at the provider; remove anything pointing at decommissioned services.
- [ ] **Domain registered to you, not an agency/shared account** - [ ] hosting task.

## Form & Spam Protection

- [x] The commissions form (`site/commissions.html`) carries a server-side **honeypot** (`company`, display:none): a filled value is answered as a success and never mailed.
- [x] Upload restrictions: reference images capped at 4 files / 5 MB each with an image MIME + extension allowlist; one model file, 10 MB, CAD/mesh extension allowlist; 15 MB total - all enforced again in the Worker, not just the browser.
- [x] **Rate limiting on the endpoint** - live 2026-12-31 (checklist B4): a Cloudflare rate-limit rule answers more than 100 POSTs per 10 minutes from one IP to `/api/commission` with a 429; the same rule keeps Cloudflare's leaked-credential check. Documented in `PUBLISHING.md` → "Rate limiting".
- [ ] Not yet: Cloudflare Turnstile or reCAPTCHA (owner's call; an embedded widget would need a CSP `frame-src` exception — see the COEP/COEP line above). Data minimisation holds: name, email, project description, budget numbers and attachments - nothing else.

## Third-Party & Script Management

- [x] **Inventory of third-party code: empty.** No analytics, no embeds, no web fonts, no widgets, no CDN requests. Fonts are the OS system stack.
- [x] **SRI hashes** - N/A while the inventory stays empty; add `integrity="..." crossorigin="anonymous"` to any third-party script/style introduced later.
- [x] **CSP restricts script/style/frame origins** - see Security Headers above.
- [ ] **Quarterly review** - [ ] hosting task: calendar reminder to re-inventory third-party scripts and services.

## Error Handling & Information Disclosure

- [x] **Generic errors** - `404.html` / `500.html` are wired through `ErrorDocument`; they reveal no framework, server or path details.
- [x] **Verbose output suppressed** - no server-side code; for any future backend set `display_errors=Off`, `APP_DEBUG=false`.
- [x] **Custom 404/500** - in this repo.

## Regular Auditing & Maintenance

- [ ] **Monthly automated vulnerability scans** - [ ] hosting task: OWASP ZAP baseline scan against the live site, monthly.
- [ ] **Quarterly review of plugins/dependencies/permissions** - [ ] hosting task: N/A until dependencies exist; review access then.
- [ ] **Annual penetration test or manual audit** - [ ] hosting task: calendar it.
- [ ] **Incident response plan** - [ ] hosting task: document who does what if compromised - take offline / snapshot for forensics, restore from clean backup, rotate all credentials, review logs, notify. Write the one-pager before you need it.
- [ ] **Update cadence documented** - [ ] hosting task: name the person who applies OS/runtime/CDN updates and how often (suggest monthly).

---

## nginx equivalent (if not using Apache)

```
server {
  listen 443 ssl http2;
  server_name foxprinting.example;

  add_header Strict-Transport-Security "max-age=63072000; includeSubDomains; preload" always;
  add_header Content-Security-Policy "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; upgrade-insecure-requests" always;
  add_header X-Content-Type-Options "nosniff" always;
  add_header X-Frame-Options "DENY" always;
  add_header Referrer-Policy "strict-origin-when-cross-origin" always;
  add_header Permissions-Policy "camera=(), microphone=(), geolocation=(), payment=(), usb=(), serial=(), display-capture=(), screen-wake-lock=(), interest-cohort=()" always;
  add_header Cross-Origin-Opener-Policy "same-origin" always;
  add_header Cross-Origin-Embedder-Policy "require-corp" always;
  server_tokens off;

  location = /404.html { internal; }
  error_page 404 /404.html;
  error_page 500 502 503 504 /500.html;

  location ~ /\. { deny all; }
  location ~* \.(bak|sql|ini|log|map)$ { deny all; }
}
server {
  listen 80;
  server_name foxprinting.example www.foxprinting.example;
  return 301 https://foxprinting.example$request_uri;
}
```
