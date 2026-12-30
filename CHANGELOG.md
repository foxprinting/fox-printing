# Changelog

Fox Printing portfolio site. Version nomenclature (owner-set): `X.Y.Z` -
`X` major overhauls, `Y` aesthetic polishes, `Z` backend/stability updates.
The site is not in its finalized state, so `X` is still 0 and `1.0.0` is
reserved for the finished form. Each triple counts cumulative completed
milestones of its kind; a batch that does both kinds bumps both (hence jumps
like 0.4.2 -> 0.5.3). Entries newest first; work predating the first commit
(2026-12-27) is dated at week level. The footer stamp on every page always
matches the newest entry.

## 0.6.4 - 2026-12-30 [backend]

- Repo hygiene: ad-hoc diagnostics/watches/logs and regenerable artifacts
  (stale `dist/`, test screenshots) cleared; `.gitignore` consolidated to
  grouped patterns; stale doc refs fixed (host naming, check counts, the
  done HTTP->HTTPS redirect item); one dead CSS selector removed
- Zoom originals recompressed to 2400px wide (same frames, EXIF still
  stripped): lightbox zoom is unchanged in practice and the idle prefetch
  that warms them dropped from ~20 MB to ~2 MB

## 0.6.3 - 2026-12-30 [aesthetic]

- Aesthetic 02 populated: **The Not-Green Boat** - index card and detail page
  carry name, owner summary and real spec chips (Translucent PLA, 4 hours,
  111 g); dashed placeholders removed from that page
- Aesthetic 03 added: **Full-Color Lithophane** - index card, two-slide
  carousel (workshop shot + backlit glow shot) with arrows/dots/lightbox,
  five EXIF-stripped assets (800x600 card, 1600x900 slides, full-res zoom
  originals), spec chips (Translucent PLA, 26 hours, 78 g)
- "Start a commission" CTA now in the top bar of **every** page: project
  pages' per-side back-link replaced by it (the page-bottom ghost button
  remains the way back), and 404/500 - which had no chrome at all - gained a
  top bar (brand + CTA to `/#commissions`)
- Version stamp moved onto this nomenclature; audit suite's version check
  updated to match `X.Y.Z`

## 0.5.3 - 2026-12-30 [aesthetic + backend]

- Mobile & foldable scaling: one-row sticky header on phones (brand falls back
  to the logo mark below 340px), compact hero on short viewports so the CTA
  clears the fixed dock at rest, two-up carousel tiles on foldable inner
  screens (640-1099px), 44px coarse-pointer hit areas, `viewport-fit=cover`
  + safe-area insets on dock/header/footer/lightbox, side-aware
  `theme-color` meta
- Top bar trimmed to logo + commission CTA (Aesthetic/Practical nav links and
  their hide-rule removed; side switching lives in the bottom dock)
- Footer identity: contact email (`business.foxprinting@gmail.com`) and
  Instagram link added; copyright line replaced by the version stamp
- Backend: Cloudflare Web Analytics auto-injection switched off at the zone
  (it injected a CSP-blocked beacon into every HTML response - the source of
  two browser-audit errors), edge cache purged, audit suite hardened

## 0.4.2 - 2026-12-28..30 [backend]

- Custom domain `foxprinting.xyz` wired end to end (canonical/og tags,
  `sitemap.xml`, www redirect), unauthenticated workers.dev staging retired,
  publishing runbook aligned with verified Workers reality

## 0.4.1 - 2026-12-29 [backend]

- Publishing migrated from GitHub Pages to Cloudflare Workers static assets;
  `wrangler.jsonc` in the repo root is the runtime config source of truth

## 0.4.0 - Dec 2026, pre-repo [aesthetic]

- Page-transition choreography rework: the return trip mirrors the outbound
  show, arrival skeletons match the landing page's content exactly, and the
  gridlines fade into the page instead of cutting

## 0.3.0 - Dec 2026, pre-repo [aesthetic]

- Frosted-glass texture on the chrome surfaces; rainbow palette softened to
  pastels (aesthetic-only pass)

## 0.2.0 - Dec 2026, pre-repo [aesthetic]

- Interactive polish pass: every button reactive, one cohesive motion
  vocabulary (shared curves/durations), dramatic hero load-in

## 0.1.0 - 2026-12-27 [aesthetic/foundation]

- Inception: spec-driven portfolio - Aesthetic/Practical sides with a
  persistent mode switch, project tiles with per-project detail pages and
  photo carousels/lightboxes, dashed placeholders for every unknown, and the
  security-header baseline (CSP, nosniff, frame/COOP/COEP, HSTS)
