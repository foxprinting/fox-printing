# Changelog

Fox Printing portfolio site. Version nomenclature (owner-set): `X.Y.Z` -
`X` is major overhauls only, and `1.0.0` is reserved for the feature-
complete, graphically flawless site, declared as such by the owner, so `X`
stays 0 until then. `Y` counts big improvements; `Z` counts small ones.
(Re-keyed by the owner on 2026-12-31, second pass: the history is told as
visitor-facing milestone batches - v0.1.0 through v0.6.1 build the site
out, v0.6.2 through v0.6.4 add and polish the changelog footer, v0.7.0
through v0.7.2 add and polish the commissions page, and v0.7.3 carries
the v1.0-checklist polish and backend prep - v0.7.3 is the current
version. Earlier working numbers are folded into these milestones; the
git history keeps the original commit stamps.) The digits
are plain decimal counters, not positions: a batch of small improvements
adds to `Z` (0.7.2 -> 0.7.3), a batch with a big improvement adds to `Y`
and resets `Z` (0.7.4 -> 0.8.0), and a batch of both adds each count in
turn. Version numbers mark milestones, not deployments: a batch counts
once, as the size its headline change is, and secondary changes ride along
without bumping. Entries newest
first; work predating the first commit (2026-12-27) is dated at week level.
The footer stamp on every page always matches the newest entry.

## v0.7.3 - 2026-12-31 [polish + backend]

- Miscellaneous polish, mostly visitor-invisible: the model-upload limit
  aligned end to end to the platform's real capacity - hint, client cap
  and Worker all read 18 MB now (a 20 MB hint had been sitting over 30 MB
  enforcement, and the Practical side's hint still said 30), with the
  per-file ceiling matched to the 18 MiB raw total so a model-only
  submission still fits
- The unused 04/05 stub pages are cut and the sitemap trimmed to the eight
  URLs that exist - the 3+3 layout stands until new work lands
- D1 - uptime monitoring: the Worker carries a `scheduled` handler on a
  `*/10 * * * *` cron - fetches the site's own URL with a 15s timeout
  bypassing the edge cache, treats a 200 missing the "Fox Printing" marker
  as down, keeps one KV key (`UPTIME_KV`) for transition state and mails on
  down/recover (naming the outage length) plus a six-hour nudge; 14 unit
  checks cover it
- B4 - abuse control: the zone's `http_ratelimit` entry point throttles
  `POST /api/commission` to 30 posts / 10 s per IP - a superset of
  Cloudflare's auto-generated leaked-credential check, which it replaces;
  verified against a live labelled submission
- D7 - backups: dated full-project zips in `backups/` and
  `tests/restore_drill.py`, which extracts the newest zip, serves its
  `site/` and byte-compares every page against the working tree - proven
  on the 2026-12-31 archive
- D5 - DNS hardening: CAA records live in the zone (Google Trust Services
  + iodef mailto); DNSSEC signing enabled at Cloudflare with the DS record
  submitted to the registry (propagation pending; resolution unaffected
  either way)
- Docs and tests synced to the new reality: PUBLISHING.md records the
  shipped email binding and the B5 end-to-end proof; the checklist's
  D-items carry dated status; the arrival-cover check follows the
  three-block skeleton

## v0.7.2 - 2026-12-31 [aesthetic]

- The hero's copy reads as prose: the two lede paragraphs sit flush left
  inside the centered column instead of center-aligned (scoped to `.hero` -
  the 404/500 pages reuse `.lede` and stay centered)
- The commission form's gradient accent line no longer overhangs the panel's
  rounded corners: the 3px strip's own corner radius was clamped to ~3px by
  CSS radius-overlap scaling, so it could not trace the panel's 22px curve;
  the panel now clips its content (`overflow: hidden`), tucking the line
  inside the border-box curve on both sides
- The transition onto the commissions page now skeletons three blocks - the
  title, the subtitle, and the form's content box as one rectangle - instead
  of the per-field cascade v0.7.1 introduced
- Skeleton rectangles are placed at float precision instead of rounded pixel
  coordinates: the form's 1px border and the page's fractional layout land
  its box on subpixel coordinates, and rounding drifted the rectangle up to
  1px off the box it covered

## v0.7.1 - 2026-12-30 [aesthetic + backend]

- Owner polish pass on the commissions form: the intro bar is gone - the page
  opens straight onto the form, with the h1 kept visually hidden for the
  document outline - field hints are cut to one line or removed, the
  two-number budget collapses into a single "What is your budget?" field,
  and the model box becomes "3D model (if you have one)" with a 30 MB cap
  plus a "Model it for me" tick: a request must attach a model or tick the
  box, enforced client-side and in the Worker, with the NOTE that modeling
  services are added to the quote
- The switch warning is re-worded to the owner's copy ("WARNING: This
  submission was started on the ... side. ... Are you sure you want to
  switch?"); the homepage hero carries new owner copy in two beats; the
  side taglines become "Fun and Colorful" / "No-nonsense and Built Tough"
  on both pages
- Homepage: the bottom commissions band is removed (hero + top-bar CTAs
  remain) and the project rows drop from five tiles to three per side while
  content populates - the stub detail pages and sitemap entries stay for the
  planned expansion back to five
- The footer contact email is removed site-wide to keep the address out of
  scrapers; the Worker keeps it only as a last-resort relay-failure fallback
  in server-generated errors, never in shipped assets
- Depth pass against the flat look, scoped to the commissions page: corner
  glows layered under both sides' section washes, a gradient panel with a
  rainbow/peach top edge behind the form, and tinted input gradients via a
  new --field-grad token; site-wide, the primary buttons and nav CTA wear a
  subtle diagonal orange gradient and the Practical heading rule becomes a
  peach-to-orange gradient
- The arrival cover on the commissions page skeletons the visible form
  itself - heading, blurb, every field, the submit row - instead of an
  outline per field; boot.js gains a commissions branch
- Attachment caps: model 10 -> 30 MB per file (owner copy), raw total
  15 -> 18 MiB (the platform's 25 MiB message ceiling minus base64
  headroom); over-limit errors keep the cloud-link advice
- Email Sending go-live prerequisites verified complete: the foxprinting.xyz
  sending subdomain is onboarded (DNS status ready) and the recipient
  address is verified; a relay test message queued without a bounce. The
  binding itself deploys with this milestone
- Tests: commission_form.py re-points at the single budget field and the
  model-or-tick rule and gains an arrival-cover check (every form piece
  gets a rectangle); worker_unit.mjs mirrors the new validation; the
  audit's footer check flips to "no contact email"; smoke expects 6 tiles

## v0.7.0 - 2026-12-30 [feature]

- Commission requests are on-site now: `commissions.html` carries the two
  category forms (Aesthetic / Practical) inside ordinary side showcases, so
  the dock, the theme swap and the side-in fade behave exactly as on the
  index - the dock there picks the request category. Switching sides (or
  leaving the page) with a started request opens the glass warning dialog;
  only a confirmed switch wipes the form, cancel keeps everything
- The forms collect name/nickname, email, project description, reference
  images (up to 4, 5 MB each; drag-and-drop plus a chip list with per-file
  rejects), a two-number budget ("no-brainer" + maximum, cross-checked),
  an optional existing 3D model (extension allowlist, the "we can model it,
  it costs more" note lives in the hint) and free-form notes; a display:none
  honeypot traps naive bots
- New Worker endpoint `POST /api/commission` (`worker/index.js`, the repo's
  only script): re-validates every field and file server-side, emails the
  request through Cloudflare Email Sending with attachments and `Reply-To`
  set to the requester, and stores nothing (the email is the record). It
  answers JSON to the page's fetch and a small standalone HTML page to a
  no-JS native form POST. `wrangler.jsonc` gains `main`, the assets binding,
  `run_worker_first: ["/api/commission"]` (every other request is still
  served from static assets without invoking the script), the `send_email`
  binding and the `COMMISSION_TO` / `COMMISSION_FROM` vars
- Every commission CTA (index nav + hero + band, all ten project pages,
  404/500) points at the real page; the external-URL placeholder is retired
  and `commissions.html` joins the sitemap
- Tests: new `tests/commission_form.py` (29 checks: the warning dialog,
  cancel/confirm wipes, pickers and rejects, the budget cross-check, the
  submitted payload and sent state, beforeunload) and `tests/worker_unit.mjs`
  (30 checks against the endpoint with a mocked email binding); the page
  joins the smoke and audit crawls; `bump_version.py` learns the new page
  and script
- Go-live gate, documented in PUBLISHING.md: Email Sending onboarding for
  the zone plus a verified recipient address. Until then the endpoint
  answers with a friendly error pointing at the direct email, and nothing
  about the site breaks

## v0.6.4 - 2026-12-30 [aesthetic]

- The popover now carries the full changelog instead of only the newest
  entry, worded for lay readers via a parallel source of truth
  (`CHANGELOG-SITE.md`: same version headers, plain-language bullets);
  `bump_version.py` propagates the whole window and refuses to run when the
  two files' version lists drift, so the visitor-facing copy can differ in
  tone but never in versions
- Window restructured: a "Changelog" head, one section per version, dashed
  side-ink separators between entries, the newest version wearing the
  side's accent; headings carry bare version numbers (the technical record
  keeps its dates), and the dead `.changelog-pop-tag` / `.changelog-pop-date`
  rules went with the single-entry fragment
- The changelog itself was curated to the milestone narrative: minor
  updates get no version and no entry, and the sequence was renumbered to
  a plain decimal-counter progression - versions mark milestones, not
  deployments
- Audit: +1 check that the window lists every version in the source file

## v0.6.3 - 2026-12-30 [backend]

- The changelog window now adapts to the device it opens on: its height
  tracks the viewport that is visible right now (`dvh`, `vh` kept as a
  fallback), so a phone's URL bar, a rotation or a folded screen can never
  leave it overflowing the space actually on offer
- Its width and viewport clamps respect the safe-area insets (notch, home
  indicator) and can no longer invert off-screen on very small viewports;
  it re-anchors live while open - rotation, URL-bar collapse, split-screen
  and pinch re-place the window instead of letting it drift out of view
- Popover race fixes: settling wheel momentum could slam a freshly opened
  window shut (wheel timestamps survived open/close cycles; now reset on
  open), and clicking the stamp mid-close is no longer swallowed by the
  guard - it cancels the exit and reopens, with the interrupted close's
  animationend listener disarmed
- Stylesheet and scripts are now requested with a version query
  (`css/style.css?v=X.Y.Z`), rewritten on every release by
  `bump_version.py` across every page: HTML revalidates on every visit
  while the cache policy keeps css/js for up to 30 days, so an unversioned
  URL could pair new markup with stale CSS/JS - the fingerprint being a
  version stamp rendered as a plain boxed button with a dead popover.
  Versioned URLs make the mismatch impossible, and browsers holding stale
  assets self-heal on their next visit
- Audit: +1 re-anchor check; dismissal checks poll instead of fixed waits

## v0.6.2 - 2026-12-30 [aesthetic + backend]

- Version stamp gains the `v` prefix and becomes a button: it opens a
  liquid-glass changelog window (frosted, saturated, one-shot sheen) showing
  the newest entry's changes; warm rainbow glass on Aesthetic, dark
  blueprint glass on Practical; its scrollbar wears the side's ink -
  hairline-thin on a transparent track - instead of the stock one that
  broke the glass illusion
- The window hides on outside tap, user-initiated page scroll, Escape or its
  close button, and returns focus to the stamp; it stays open (re-anchored)
  across Aesthetic/Practical switches; without JS the stamp degrades to
  plain text
- Open and close animate on the site's shared motion curve at ~0.2s /
  0.15s - the page-transition vocabulary, quicker because it is a minor
  detail; the sheen sweeps on a non-scrolling glass frame with a parked
  rest position, so nothing snaps when the sweep ends and nothing drifts
  over the text when the pane scrolls
- `tools/bump_version.py` propagates stamp + popover fragment to every
  footered page from CHANGELOG.md's newest entry - no hand-syncing copies
  again
- Audit suite: version regex follows the `v` prefix; five new
  popover-behavior checks

## v0.6.1 - 2026-12-30 [backend]

- Repo hygiene: ad-hoc diagnostics/watches/logs and regenerable artifacts
  (stale `dist/`, test screenshots) cleared; `.gitignore` consolidated to
  grouped patterns; stale doc refs fixed (host naming, check counts, the
  done HTTP->HTTPS redirect item); one dead CSS selector removed
- Zoom originals recompressed to 2400px wide (same frames, EXIF still
  stripped): lightbox zoom is unchanged in practice and the idle prefetch
  that warms them dropped from ~20 MB to ~2 MB; with the scratch cleared,
  the tracked tree went from ~22 MB to ~4 MB

## v0.6.0 - 2026-12-30 [aesthetic]

- Aesthetic 02 populated: **The Not-Green Boat** - index card and detail
  page carry name, owner summary and real spec chips (Translucent PLA, 4
  hours, 111 g); dashed placeholders removed from that page. (Its
  EXIF-stripped photos landed one batch earlier, with the responsive pass,
  when the details file was still empty.)
- Aesthetic 03 added: **Full-Color Lithophane** - index card, two-slide
  carousel (workshop shot + backlit glow shot) with arrows/dots/lightbox,
  five EXIF-stripped assets (800x600 card, 1600x900 slides, full-res zoom
  originals), spec chips (Translucent PLA, 26 hours, 78 g)
- "Start a commission" CTA now in the top bar of **every** page: project
  pages' per-side back-link replaced by it (the page-bottom ghost button
  remains the way back), and 404/500 - which had no chrome at all - gained
  a top bar (brand + CTA to `/#commissions`)
- Version stamp moved onto this nomenclature; audit suite's version check
  updated to match `X.Y.Z`

## v0.5.0 - 2026-12-30 [aesthetic + backend]

- Mobile & foldable scaling: one-row sticky header on phones (brand falls
  back to the logo mark below 340px), compact hero on short viewports so
  the CTA clears the fixed dock at rest, two-up carousel tiles on foldable
  inner screens (640-1099px), 44px coarse-pointer hit areas,
  `viewport-fit=cover` + safe-area insets on dock/header/footer/lightbox,
  side-aware `theme-color` meta
- Aesthetic 02's photos arrive (card, slide and full-res, EXIF-stripped,
  single-slide carousel + lightbox); the details file was still empty, so
  its text placeholders stand until v0.6.0
- Top bar trimmed to logo + commission CTA (Aesthetic/Practical nav links
  and their hide-rule removed; side switching lives in the bottom dock)
- Footer identity: contact email (`business.foxprinting@gmail.com`) and
  Instagram link added; copyright line replaced by the version stamp
- Backend: Cloudflare Web Analytics auto-injection switched off at the zone
  (it injected a CSP-blocked beacon into every HTML response - the source
  of two browser-audit errors), edge cache purged, audit suite hardened

## v0.4.0 - 2026-12-28..30 [backend]

- Publishing migrated from GitHub Pages to Cloudflare Workers static
  assets; `wrangler.jsonc` in the repo root is the runtime config source
  of truth
- Custom domain `foxprinting.xyz` wired end to end (canonical/og tags,
  `sitemap.xml`, www redirect), unauthenticated workers.dev staging
  retired, publishing runbook aligned with verified Workers reality

## v0.3.0 - Dec 2026, pre-repo [aesthetic]

- Page-transition choreography rework: the return trip mirrors the outbound
  show, arrival skeletons match the landing page's content exactly, and the
  gridlines fade into the page instead of cutting

## v0.2.0 - Dec 2026, pre-repo [aesthetic]

- Interactive polish pass: every button reactive, one cohesive motion
  vocabulary (shared curves/durations), dramatic hero load-in
- Frosted-glass texture on the chrome surfaces; rainbow palette softened to
  pastels - the visual identity, settled and codified (aesthetic-only pass)

## v0.1.0 - 2026-12-27 [aesthetic/foundation]

- Inception: spec-driven portfolio - Aesthetic/Practical sides with a
  persistent mode switch, project tiles with per-project detail pages and
  photo carousels/lightboxes, dashed placeholders for every unknown, and
  the security-header baseline (CSP, nosniff, frame/COOP/COEP, HSTS)
- First project posted: **Majora's Mask** (Aesthetic 01) - card, detail
  page and two-slide carousel with the backlit hero shot, EXIF-stripped
  from the first commit; the only populated side at launch, every other
  slot a dashed placeholder
