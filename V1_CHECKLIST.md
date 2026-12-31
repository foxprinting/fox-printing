# Fox Printing — v1.0.0 Release Checklist

> **For AI assistants reading this in a fresh session:** this file is self-contained.
> It is the whole context you need — no prior conversation required. It records what
> stands between the current site (**v0.10.1, live**) and the v1.0.0 release,
> verified against the repo and the live site on **2026-12-31**. Work from this
> checklist; do not re-derive it from scratch, and do not redo items in the
> "verified-complete baseline" section.

## Ground rules

1. **Never invent content** (owner rule, `Website Specs.txt`): no fabricated project
   names, photos, descriptions, catchphrases or URLs. Unknowns wait for the owner or
   ship as dashed `[PLACEHOLDER: ...]` boxes.
2. **Never spend money:** Cloudflare stays on the free tier; no purchases of any kind
   without explicit owner approval.
3. **Version nomenclature** (owner-set, re-keyed 2026-12-31; see the header of
   `CHANGELOG.md`): `X.Y.Z` where `X` = major overhauls, `Y` = **big** improvements,
   `Z` = **small** ones. `X` stays 0 until the owner declares 1.0.0. The digits are
   plain decimal counters, not positions: a small-only batch adds to `Z`
   (0.10.1 -> 0.10.2), a batch with a big improvement adds to `Y` and resets `Z`
   (0.10.4 -> 0.11.0), and a mixed batch adds each count in turn. A batch counts
   once, as the size its headline change is; secondary changes ride along without
   bumping. No retroactive renumbering of earlier entries.
4. **Side labels** are **Aesthetic** and **Practical** (the specs' "Colorful"/
   "Strong" name their looks — light rainbow / dark blueprint — not the labels).
5. **Out of scope by owner decision:** a gallery scroll auto-swap (and scroll-up
   swap-back) feature existed in an earlier draft but was dropped. Do **not**
   re-implement it or list it as a release blocker.
6. **Preview:** a local server runs at http://127.0.0.1:8734 serving `site/`.
   Leave it running between tasks; do not stop it when a task finishes.
7. **Publishing:** Cloudflare Workers static assets (`wrangler.jsonc`; runbook in
   `PUBLISHING.md`). Pushing to `main` deploys production; `tools/build_dist.py`
   stages only `site/` into `dist/` (gitignored build output) and excludes internal
   files. The one Worker script (`worker/index.js`) serves `POST /api/commission`
   and nothing else.
8. **Green before every push** — four host-agnostic suites, all runnable locally:
   `python tests/smoke_test.py` · `python tests/audit_full.py` (57 checks) ·
   `python tests/commission_form.py` (31) · `node tests/worker_unit.mjs` (30).
   After a deploy, also `python check_live.py` (13).

## Verified-complete baseline (2026-12-31, live at v0.10.1)

Do not re-audit or rework any of this unless an item below changes it:

- Live at https://foxprinting.xyz at **v0.10.1**; HTTP→HTTPS and www→apex redirects;
  custom 404; internal files (`README.md`, `SECURITY.md`, `_headers`, `.htaccess`,
  tools, tests) not served — `python check_live.py` → 13/13 PASS.
- All four suites green on 2026-12-31: smoke PASS, audit **57/57**, commissions
  **31/31**, worker **30/30**.
- **Commission pipeline** (`site/commissions.html` + `worker/index.js` +
  `POST /api/commission`): two-tab form with the wipe-on-switch confirm dialog,
  honeypot, no-JS fallback page, client-side caps mirrored and re-checked
  server-side, every submitted value HTML-escaped into the notification mail,
  `Reply-To` set to the requester, nothing stored server-side (the email is the
  record).
- **Email path proven up to the binding:** the `cf-bounce.foxprinting.xyz` sending
  subdomain reads DNS status **ready** (MX + SPF + DKIM + `_dmarc` `p=reject`,
  re-checked through the API on 2026-12-31), `business.foxprinting@gmail.com` is a
  verified destination, and a REST-relay test delivered on 2026-12-30. The
  `send_email` binding attached with the v0.10.1 deploy; only a live end-to-end
  send is untested (**B5**).
- Security headers live and correct (HSTS, CSP, nosniff, X-Frame-Options,
  Referrer-Policy, Permissions-Policy, COOP/COEP); zero third-party requests; all
  published JPGs EXIF-stripped.
- Both sides fully themed (light-rainbow Aesthetic / dark-blueprint Practical);
  mode dock with persistence, hash deep links, no-JS fallback, aria + reduced
  motion; page-transition theater (the commissions arrival cover boxes the title,
  the blurb and the form's content box as three blocks); carousel + lightbox;
  changelog popover; versioned asset URLs; `tools/bump_version.py` keeps the stamp
  and popover in sync across all **12** footered pages.
- Hosting verifications closed on 2026-12-30: multi-size favicon (16/32/48),
  complete SSL chain (leaf → GTS Root R4, verify code 0, SAN covers apex + www),
  homepage `og:image` resolves (200, `image/png`, 1000×1000), Cloudflare's free WAF
  managed ruleset on the zone.
- No TODO/FIXME markers remain anywhere under `site/`. The 65 `[ADD: ...]` markers
  that do remain are intentional content placeholders (section A), not debt.

## A. Content — owner must supply (the long pole; nothing here may be invented)

- [x] **A1 · External commissions URL.** Resolved by the owner's decision to
  go on-site instead: `site/commissions.html` is a real page (v0.9.0) and
  every CTA points there; the external-URL placeholder is retired. The
  homepage commissions band itself was later removed (v0.10.0) - the hero
  CTA and the top-bar button carry the path to the form.
- [ ] **A2 · Aesthetic 04 + 05.** Empty detail pages
  `site/projects/aesthetic-04.html`, `site/projects/aesthetic-05.html`
  (`[ADD: project name]`, photo, summary, spec chips). Per project the owner
  must supply: photos (800×600 card, 1600×900 slides, 2400px zoom originals,
  EXIF-stripped), name, 1–2 sentence summary, spec chips (material / print time /
  weight). No source material exists in `Projects/` yet (only Aesthetic 01–03).
  Follow the "Adding a project" section of `site/README.md` for the asset pipeline
  and page template. The empty *cards* were trimmed from the homepage in v0.10.0
  (three tiles per side); the stub pages wait for content.
- [ ] **A3 · Practical 01–05.** Five placeholder cards on the homepage **and** five
  empty pages `site/projects/practical-01..05.html`, zero images. Either the owner
  supplies content, or the owner approves cutting the slot count (ship 3+3 and
  delete the stubs). An all-placeholder half-site is the largest remaining polish
  gap — resolve one way or the other before v1.0.0.
- [ ] **A4 · Sitemap.** `site/sitemap.xml` lists 12 URLs, including all ten project
  pages — the empty stubs among them. Trim it to match whatever survives A2/A3,
  and add whatever new pages ship.

## B. Code & product polish

- [x] **B1 ·** Favicon rebuilt as a true multi-size ICO (16/32/48) — 2026-12-30.
- [x] **B2 ·** Homepage `og:image` verified resolving to a real 1000×1000 PNG.
- [ ] **B3 · Project pages carry no social tags.** All ten `site/projects/*.html`
  have zero `og:`/`twitter:` tags (the homepage has five), so a shared project link
  renders with no preview card. This waits on A2/A3 by design — a default card
  would mean inventing imagery — but it must not be forgotten when the projects
  land.
- [ ] **B4 · Abuse controls on the public endpoint.** `POST /api/commission` is open
  to the internet; today its only defences are the honeypot and the zone's WAF
  managed ruleset. Before v1.0.0 decide whether to add a free Cloudflare rate-limit
  rule on that path (and/or a Turnstile widget — note `site/SECURITY.md`'s COEP/CSP
  line would need a `frame-src` exception for an embedded widget).
- [ ] **B5 · End-to-end delivery test (needs the owner).** Submit a real test
  request through the live form and confirm it arrives at
  `business.foxprinting@gmail.com` with attachments intact, and that a reply from
  that inbox reaches the requester. This is the only unproven link in the
  commission pipeline and the site's single dynamic feature — treat it as a release
  blocker.

## C. Documentation hygiene

- [x] **C1 ·** `site/README.md` stamp/tally — refreshed, then simplified on
  2026-12-31: the stale `v0.8.0` Y/Z tally is gone (it duplicated `CHANGELOG.md`
  and had drifted two versions behind) in favour of the nomenclature sentence and
  a pointer to the changelog.
- [x] **C2 ·** Root `README.md` audit count — 57, correct.
- [x] **C3 ·** `Website Specs.txt` → "Content & placeholders" — contact email,
  social link and production domain moved out of the open list (filled since).
- [x] **C4 ·** `PUBLISHING.md` — its Email Sending section still read "wired,
  pending deploy"; updated 2026-12-31 to record that the binding shipped with
  v0.10.1 and that only the end-to-end test (B5) remains. Its test list now names
  all four suites.
- [ ] **C5 ·** Keep `site/SECURITY.md`'s open `[ ] hosting task` lines in step with
  section D — they track the same work in two places, and both must be ticked
  together as items close.

## D. Hosting / ops (free tier only — Cloudflare, registrar, DNS)

Every item here is an open `[ ] hosting task` in `site/SECURITY.md`; tick them off
there as they are done.

- [ ] **D1 ·** Uptime monitoring + alerts on https://foxprinting.xyz (Cloudflare or
  any free external checker).
- [x] **D2 ·** SSL chain — verified complete 2026-12-30 (leaf + GTS intermediate,
  verify code 0). Optional remainder in `SECURITY.md`: an expiry alert; Cloudflare
  renews automatically.
- [x] **D3 ·** WAF — Cloudflare's free Managed Ruleset deployed to the zone's
  `http_request_firewall_managed` entrypoint (ruleset `f1dab7ab`), 2026-12-30.
- [ ] **D4 ·** Google Search Console: verify the domain, submit `sitemap.xml`,
  enable malware/manual-action alerts. Do this *after* A4 trims the sitemap.
- [ ] **D5 ·** DNS: add a CAA record and enable DNSSEC (both verified absent on
  2026-12-30). **Updated 2026-12-31:** mail records are no longer N/A — Email
  Sending put `cf-bounce` MX/SPF/DKIM and `_dmarc` (`p=reject`) in the zone. Review
  the whole set together when adding CAA/DNSSEC so the mail path is not broken by
  an over-tight record.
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
   changelog window and the `?v=` asset URLs to all 12 footered pages (index +
   commissions + the ten project pages).
4. [ ] Re-run all four suites and `python tools/build_dist.py` (stage + leak-check);
   every one must pass.
5. [ ] Commit and push to `main` (the Workers build deploys production), verify live
   with `python check_live.py`, then tag the repo `v1.0.0`.

## Quick reference

| What | Where |
|---|---|
| Site source (what gets published) | `site/` |
| Live site | https://foxprinting.xyz (Cloudflare Workers, `wrangler.jsonc`) |
| Publish runbook | `PUBLISHING.md` |
| Version history | `CHANGELOG.md` (technical) + `CHANGELOG-SITE.md` (visitor copy) |
| Security checklist | `site/SECURITY.md` (maps every spec line to files / hosting / N-A) |
| Tests | `tests/smoke_test.py`, `tests/audit_full.py`, `tests/commission_form.py`, `tests/worker_unit.mjs`, `check_live.py` |
| Commission endpoint | `worker/index.js` (routes: `POST /api/commission` only) |
| Project source material | `Projects/Aesthetic 01..03/` (details .txt + raw photos) |
| Build/stage tool | `tools/build_dist.py` → `dist/` |
| Version sync tool | `tools/bump_version.py` |
