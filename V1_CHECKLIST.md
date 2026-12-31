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
   `python tests/commission_form.py` (31) · `node tests/worker_unit.mjs` (44).
   After a deploy, also `python check_live.py` (13) and, when a backup exists to
   check, `python tests/restore_drill.py`.

## Verified-complete baseline (2026-12-31, live at v0.10.1)

Do not re-audit or rework any of this unless an item below changes it:

- Live at https://foxprinting.xyz at **v0.10.1**; HTTP→HTTPS and www→apex redirects;
  custom 404; internal files (`README.md`, `SECURITY.md`, `_headers`, `.htaccess`,
  tools, tests) not served — `python check_live.py` → 13/13 PASS.
- All four suites green on 2026-12-31: smoke PASS, audit **57/57**, commissions
  **31/31**, worker **44/44**.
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
- No TODO/FIXME markers remain anywhere under `site/`. The 33 `[ADD: ...]` markers
  that do remain are intentional content placeholders (section A), not debt —
  down from 65 when the 04/05 slots were cut on 2026-12-31.
- **Backups:** `backups/` (gitignored) holds a dated full-project zip; the newest
  one passed `python tests/restore_drill.py`, which extracts it, serves its
  `site/` and byte-compares every page against the working tree.

## A. Content — owner must supply (the long pole; nothing here may be invented)

- [x] **A1 · External commissions URL.** Resolved by the owner's decision to
  go on-site instead: `site/commissions.html` is a real page (v0.9.0) and
  every CTA points there; the external-URL placeholder is retired. The
  homepage commissions band itself was later removed (v0.10.0) - the hero
  CTA and the top-bar button carry the path to the form.
- [x] **A2 · Aesthetic 04 + 05.** **Closed by owner decision (2026-12-31): the
  Aesthetic side stays at three projects.** `aesthetic-04.html` and
  `aesthetic-05.html` are deleted; Aesthetic 01–03 (the only side with real
  content) stand as the shipped set. If projects are ever added, follow the
  "Adding a project" section of `site/README.md`: photos at 800×600 card,
  1600×900 slides and 2400px EXIF-stripped zoom originals, a name, a 1–2 sentence
  summary and the three spec chips, then a new `site/projects/aesthetic-0N.html`
  plus a card in `index.html` and a line in `sitemap.xml`.
- [x] **A3 · Practical slots.** **Closed by owner decision (2026-12-31): cut.**
  `practical-04.html` and `practical-05.html` are deleted, so both sides now run
  three slots (3+3) and the repo no longer carries five-slot scaffolding.
- [x] **A4 · Sitemap.** Trimmed to the eight URLs that exist: the homepage, the
  commissions page and the six surviving project pages. Any page added later
  needs its line here too.
- [x] **A5 · The three Practical placeholder cards.** **Closed by owner decision
  (2026-12-31): keep them.** Three tiles per side stay, placeholder or populated;
  the Practical placeholders are deliberate signposting until real work lands.
  **Owner's stated priority #1 is populating those tiles**, so the remaining
  content work is the intake itself, not the scaffolding: per project, photos at
  800×600 (card), 1600×900 (slides) and 2400px zoom originals, EXIF-stripped, plus
  a name, a 1–2 sentence summary and the three spec chips (material / print time /
  weight). Source material lands in `Projects/`, then the pipeline in
  `site/README.md` → "Adding a project" turns it into a card, a detail page and a
  sitemap line.

## B. Code & product polish

- [x] **B1 ·** Favicon rebuilt as a true multi-size ICO (16/32/48) — 2026-12-30.
- [x] **B2 ·** Homepage `og:image` verified resolving to a real 1000×1000 PNG.
- [ ] **B3 · Project pages carry no social tags.** All ten `site/projects/*.html`
  have zero `og:`/`twitter:` tags (the homepage has five), so a shared project link
  renders with no preview card. This waits on A2/A3 by design — a default card
  would mean inventing imagery — but it must not be forgotten when the projects
  land.
- [x] **B4 · Abuse controls on the public endpoint — rate-limit rule live
  2026-12-31.** One rule in the zone's `http_ratelimit` entry point (ruleset
  `09838568`, ref `b4-abuse-post-throttle`): more than 30 POSTs per 10 seconds
  from one IP to `/api/commission` — or any leaked-credential POST — gets a 429
  with a plain-text apology. The free plan caps that phase at one rule and only
  entitles period/mitigation 10 (seconds), so the rule replaces Cloudflare's
  auto-generated "Leaked credential check" (5/10s) with a superset that keeps
  that check and adds the commission throttle; documented in `PUBLISHING.md` →
  "Rate limiting".
  Verified live: a legitimate labelled submission still returns `{"ok": true}`
  after the rule went in. Remaining (optional, owner's call): a Turnstile
  widget — note `site/SECURITY.md`'s COEP/CSP line would need a `frame-src`
  exception for an embedded widget.
- [x] **B5 · End-to-end delivery test — passed 2026-12-31.** A labelled test
  submission went through the live endpoint (name "TEST - safe to delete", one
  generated PNG and one minimal STL attached so both attachment paths were
  exercised, requester set to `business.foxprinting+commission-test@gmail.com` so
  the Reply-To check stayed inside the owner's own mailbox). The Worker answered
  `{"ok": true}` and the owner confirmed the mail in the inbox: both attachments
  present, budget and Reply-To rendered correctly. The commission pipeline is
  proven end to end — no release blocker remains here.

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
- [x] **C5 ·** Keep `site/SECURITY.md`'s open `[ ] hosting task` lines in step with
  section D — they track the same work in two places, and both must be ticked
  together as items close. **Synced 2026-12-31:** SECURITY.md now carries the
  live rate-limit rule (Form & Spam), the CAA/DNSSEC status, and pointers for
  D1/D4; standing rule going forward — every D-item closure ticks its
  SECURITY.md line in the same commit.

## D. Hosting / ops (free tier only — Cloudflare, registrar, DNS)

Every item here is an open `[ ] hosting task` in `site/SECURITY.md`; tick them off
there as they are done.

- [ ] **D1 · Uptime monitoring + alerts** — *built 2026-12-31 on the owner's pick
  (option A); goes live with the next deploy.* The site's Worker now carries a
  `scheduled` handler on a `*/10 * * * *` cron: it fetches `UPTIME_URL` with a 15s
  timeout, bypassing the edge cache, and treats a 200 missing the "Fox Printing"
  marker as down. Alerts ride the Email Sending binding that already works — one
  mail when it goes down, one when it recovers (naming the outage length), a nudge
  only after six hours down, silence otherwise. State is one key in a new KV
  namespace (`fox-printing-uptime`, bound as `UPTIME_KV`) so transitions are told
  rather than every tick; without the binding it degrades to alerting on every
  failure. Covered by 14 new unit checks (worker suite is now 44), documented in
  `PUBLISHING.md` → "Uptime monitoring". Remaining: the push that attaches the
  cron trigger, then one look at the Cron logs to confirm the first tick.
- [x] **D2 ·** SSL chain — verified complete 2026-12-30 (leaf + GTS intermediate,
  verify code 0). Optional remainder in `SECURITY.md`: an expiry alert; Cloudflare
  renews automatically.
- [x] **D3 ·** WAF — Cloudflare's free Managed Ruleset deployed to the zone's
  `http_request_firewall_managed` entrypoint (ruleset `f1dab7ab`), 2026-12-30.
- [ ] **D4 · Google Search Console** — *DNS side done; verification retried,
  final confirmation is in the GSC UI.* The verification TXT is live in the
  zone at the apex (`google-site-verification=NvLL…`) and re-confirmed
  resolvable from Google (8.8.8.8), Cloudflare (1.1.1.1) and Comcast resolvers
  on 2026-12-31 08:40 UTC. The owner's first attempt used the GSC→Cloudflare
  **Authorize** flow and got **Unauthorized / Error 401** (stale Google session
  or refused Cloudflare grant — nothing wrong on the Cloudflare side, and the
  flow is unnecessary since the TXT was already published). **Update:** owner
  retried with the generic DNS-provider (manual TXT) option and saw no errors.
  Everything Google needs is verifiably in place; what's left is owner-side:
  confirm the property shows **Verified** in GSC (if it still says pending,
  click Verify once more — Google reads the live TXT), then submit
  `sitemap.xml` and switch on the malware/manual-action email alerts.
- [ ] **D5 ·** DNS: CAA + DNSSEC — **Cloudflare side done, one owner step left**
  (checked live 2026-12-31). CAA is in the zone and resolving publicly
  (`issue`/`issuewild "pki.goog"` + `iodef` mailto) — the cert issuer is Google
  Trust Services (live leaf verified GTS WE6, valid to 2027-03-30), and a
  DNS-only query to both Cloudflare nameservers confirms it. Note: `dig CAA`
  via public resolvers shows a larger set (~11 records) than the dashboard's 3 —
  the extra entries (letsencrypt.org, ssl.com, digicert.com, comodoca.com, +cx
  variants) are Cloudflare's **automatic** partner-CA records, added under
  Universal SSL so a CA change can never block renewal; they are documented
  behavior and deliberately invisible in the dashboard. Do not "clean them up."
  They are not zone records and cannot be removed from the zone anyway.
  DNSSEC is enabled at Cloudflare (zone signing live, `DNSKEY` serving) but
  still **pending at the registry**: the DS record is not yet published by the
  .xyz registry, so resolvers do not validate the zone — resolution is
  unaffected either way. **Owner:** at
  Porkbun → Domain Management → `foxprinting.xyz` → Details → edit **Registry
  DNSSEC** → add the DS record (Key tag `2371`, Algorithm `13` — ECDSA Curve
  P-256 with SHA-256, Digest type `2`, Digest
  `225A8D2BB486DA73FEBEB22321565E7B8CCF1A0D6697671383128E6825313681`), leaving
  keyData empty. Cloudflare flips to **active** on its own within ~24h once the
  parent publishes it. Mail path reviewed and unaffected: `cf-bounce` MX/SPF/
  DKIM and `_dmarc` (`p=reject`) are DNS-only records, which CAA does not
  govern, and DNSSEC signs (not hides) them.
  **Update 2026-12-31 08:40 UTC:** owner added the Registry DNSSEC data at
  Porkbun. Checked the registry directly — all four .xyz authoritative
  nameservers (generationxyz/x/y/z.nic.xyz, CentralNic) still answer with an
  authoritative *no DS record* (SOA negative), so the DS has not propagated
  there yet; registry sync can take a while, and after it lands, resolver
  negative caching adds up to ~1h (SOA minimum 3600). Cloudflare's side is
  independently re-verified: recomputing the DS from the served KSK (flags
  257) with dnspython yields exactly keytag `2371` / digest `225A8D…3681`, so
  the values above are correct as given. **Next:** re-check the registry in a
  few hours (query DS for foxprinting.xyz at any .xyz NS); if still absent by
  tomorrow, confirm in Porkbun that the DS is actually listed under Registry
  DNSSEC and re-enter it exactly as above (digest with no spaces). Cloudflare
  flips to **active** by itself once the parent publishes it.
- [ ] **D6 ·** Registrar: transfer lock on; 2FA on the registrar and DNS-provider
  accounts (FIDO2/WebAuthn preferred over SMS).
- [x] **D7 ·** Backups — **done 2026-12-31.** Owner's call was a local copy on
  this machine: `backups/fox-printing-local-backup-2026-12-31.zip` (68 entries,
  29.7 MB — site source, Worker, tools, tests, docs, logo original and the raw
  project photos; generated and scratch trees excluded). The rhythm is documented
  in `PUBLISHING.md` → "Backups", and the restore is proven by
  `python tests/restore_drill.py`, which extracts the newest zip, serves its
  `site/` and byte-compares every page against the working tree — it passed on
  the 2026-12-31 archive. Copies: GitHub repo + this zip + Cloudflare's retained
  Worker versions.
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
| Backup + restore drill | `backups/*.zip` (gitignored), `tests/restore_drill.py`, runbook in `PUBLISHING.md` |
| Commission endpoint | `worker/index.js` (routes: `POST /api/commission` only) |
| Project source material | `Projects/Aesthetic 01..03/` (details .txt + raw photos) |
| Build/stage tool | `tools/build_dist.py` → `dist/` |
| Version sync tool | `tools/bump_version.py` |
