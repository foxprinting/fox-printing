# Fox Printing — v1.0.0 Release Checklist

> **For AI assistants reading this in a fresh session:** this file is self-contained.
> It is the whole context you need — no prior conversation required. It records what
> stands between the current site (v0.8.0, live) and the v1.0.0 release, verified
> against the repo and the live site on 2026-12-30. Work from this checklist;
> do not re-derive it from scratch, and do not redo items in the "verified-complete
> baseline" section.

## Ground rules

1. **Never invent content** (owner rule, `Website Specs.txt`): no fabricated project
   names, photos, descriptions, catchphrases or URLs. Unknowns wait for the owner or
   ship as dashed `[PLACEHOLDER: ...]` boxes.
2. **Never spend money:** Cloudflare stays on the free tier; no purchases of any kind
   without explicit owner approval.
3. **Version nomenclature** (owner-set; see the header of `CHANGELOG.md`): `X.Y.Z`;
   `X` stays 0 until the owner declares 1.0.0; `Y` = visitor-visible batches;
   `Z` = backend/fix batches. Minor visual updates get no version and no entry.
4. **Side labels** are **Aesthetic** and **Practical** (the specs' "Colorful"/
   "Strong" name their looks — light rainbow / dark blueprint — not the labels).
5. **Out of scope by owner decision:** a gallery scroll auto-swap (and scroll-up
   swap-back) feature existed in an earlier draft but was dropped. Do **not**
   re-implement it or list it as a release blocker.
6. **Preview:** a local server runs at http://127.0.0.1:8734 serving `site/`.
   Leave it running between tasks; do not stop it when a task finishes.
7. **Publishing:** Cloudflare Workers static assets (`wrangler.jsonc`; runbook in
   `PUBLISHING.md`). Pushing to `main` deploys production; `tools/build_dist.py`
   stages only `site/` into `dist/` and excludes internal files.

## Verified-complete baseline (2026-12-30)

Do not re-audit or rework any of this unless an item below changes it:

- Live at https://foxprinting.xyz at **v0.8.0**; HTTP→HTTPS and www→apex redirects;
  custom 404; internal files (`README.md`, `SECURITY.md`, `_headers`, `.htaccess`,
  tools, tests) not served — `python check_live.py` → 13/13 PASS.
- `python tests/smoke_test.py` PASS; `python tests/audit_full.py` → **57/57**.
- Security headers live and correct (HSTS, CSP, nosniff, X-Frame-Options,
  Referrer-Policy, Permissions-Policy, COOP/COEP); zero third-party requests;
  all published JPGs EXIF-stripped; ~3.6 MB total image weight.
- Both sides fully themed (light-rainbow Aesthetic / dark-blueprint Practical);
  mode dock with persistence, hash deep links, no-JS fallback, aria + reduced
  motion; page-transition theater; carousel + lightbox; changelog popover;
  versioned asset URLs; `tools/bump_version.py` keeps every stamp in sync.
- No TODO/FIXME markers remain anywhere under `site/`.

## A. Content — owner must supply (the long pole; nothing here may be invented)

- [x] **A1 · External commissions URL.** Resolved by the owner's decision to
  go on-site instead: `site/commissions.html` is a real page (v0.9.0) and
  every CTA points there; the external-URL placeholder is retired. The
  homepage commissions band itself was later removed (v0.10.0) - the hero
  CTA and the top-bar button carry the path to the form.
- [ ] **A2 · Aesthetic 04 + 05.** Empty cards in `site/index.html` (`[ADD: project
  name]` / `[ADD: one or two sentences ...]`) and empty detail pages
  `site/projects/aesthetic-04.html`, `site/projects/aesthetic-05.html`. Per
  project the owner must supply: photos (800×600 card, 1600×900 slides, 2400px
  zoom originals, EXIF-stripped), name, 1–2 sentence summary, spec chips
  (material / print time / weight). No source material exists in `Projects/` yet
  (only Aesthetic 01–03). Follow the "Adding a project" section of
  `site/README.md` for the asset pipeline and page template. Update (v0.10.0):
  the empty 04/05 *cards* were trimmed from the homepage (three tiles per side
  for now); the stub detail pages remain for when the owner supplies content.
- [ ] **A3 · Practical 01–05.** The entire Practical side is placeholders: five
  empty cards + five empty pages `site/projects/practical-01..05.html`, zero
  images. Either the owner supplies content, or the owner approves cutting the
  slot count (e.g. ship 3+3 and delete the empty cards/pages). An all-placeholder
  half-site is the largest remaining polish gap — resolve one way or the other
  before v1.0.0. Update (v0.10.0): the owner chose to show three tiles per
  side - cards 04/05 are trimmed from the homepage; the five stub pages remain
  for future content.
- [ ] **A4 · Sitemap.** `site/sitemap.xml` lists all ten project URLs including the
  empty ones; trim it to match whatever survives A2/A3.

## B. Code polish (optional, small)

- [ ] **B1 ·** `site/assets/img/favicon.ico` is 48×48 only — consider a 16/32/48
  multi-size ICO.
- [ ] **B2 ·** Verify `og:image` resolves to a real social-preview image on
  https://foxprinting.xyz (check with any og: preview tool).

## C. Documentation hygiene

- [ ] **C1 ·** `site/README.md` is stale: "The current stamp `v0.7.5`" and the Y/Z
  tally below it predate v0.8.0 — refresh to match `CHANGELOG.md`.
- [ ] **C2 ·** Root `README.md` says the audit suite is "55 checks" — it is 57.
- [ ] **C3 ·** `Website Specs.txt` → "Content & placeholders (as built)" still lists
  contact email, social links and production domain as open placeholders; they are
  filled (email `business.foxprinting@gmail.com`, Instagram `fox_printing.3mf`,
  domain `foxprinting.xyz`). Update those bullets.

## D. Hosting / ops (free tier only — Cloudflare, registrar, DNS)

Every item here is an open `[ ] hosting task` in `site/SECURITY.md`; tick them off
there as they are done.

- [ ] **D1 ·** Uptime monitoring + alerts on https://foxprinting.xyz (Cloudflare or
  any free external checker).
- [ ] **D2 ·** SSL Labs check of the certificate chain (leaf + intermediates
  complete). Cloudflare renews automatically — this is verification only.
- [ ] **D3 ·** Enable the Cloudflare WAF managed ruleset (free tier).
- [ ] **D4 ·** Google Search Console: verify the domain, submit `sitemap.xml`,
  enable malware/manual-action alerts.
- [ ] **D5 ·** DNS: add a CAA record and enable DNSSEC (both verified absent on
  2026-12-30). SPF/DKIM/DMARC are N/A (contact mail is Gmail, not domain mail);
  optional `p=none` DMARC only if the owner wants monitoring.
- [ ] **D6 ·** Registrar: transfer lock on; 2FA on the registrar and DNS-provider
  accounts (FIDO2/WebAuthn preferred over SMS).
- [ ] **D7 ·** Backups: document a 3-2-1 rhythm (GitHub repo + local zip + one
  off-hosting copy) and perform one tested restore to a staging preview.
- [ ] **D8 ·** Decide on HSTS preload submission (hstspreload.org). One-way door;
  deliberately deferred — needs an explicit owner decision at release time.

## E. Release steps (only after A–D are done; the declaration is the owner's)

1. [ ] Owner confirms the site is feature-complete and graphically polished —
   per the nomenclature, 1.0.0 is reserved for exactly that, declared by the owner.
2. [ ] Add `## v1.0.0 - <date> [release]` to `CHANGELOG.md` and the matching
   plain-language entry to `CHANGELOG-SITE.md` (same version headers in both; the
   bump tool refuses to run if the two files' version lists drift).
3. [ ] Run `python tools/bump_version.py` — propagates the footer stamp, the
   changelog window and the `?v=` asset URLs to every footered page (index + the
   ten project pages).
4. [ ] Re-run `python tests/smoke_test.py`, `python tests/audit_full.py` and
   `python check_live.py` — all must pass.
5. [ ] Commit and push to `main` (the Workers build deploys production), verify
   live with `check_live.py`, then tag the repo `v1.0.0`.

## Quick reference

| What | Where |
|---|---|
| Site source (what gets published) | `site/` |
| Live site | https://foxprinting.xyz (Cloudflare Workers, `wrangler.jsonc`) |
| Publish runbook | `PUBLISHING.md` |
| Version history | `CHANGELOG.md` (technical) + `CHANGELOG-SITE.md` (visitor copy) |
| Security checklist | `site/SECURITY.md` (maps every spec line to files / hosting / N-A) |
| Tests | `tests/smoke_test.py`, `tests/audit_full.py`, `check_live.py` |
| Project source material | `Projects/Aesthetic 01..03/` (details .txt + raw photos) |
| Build/stage tool | `tools/build_dist.py` → `dist/` |
| Version sync tool | `tools/bump_version.py` |
