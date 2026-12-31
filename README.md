# Fox Printing — 3D Printing Portfolio

A static portfolio site for Fox Printing (3D printing services). Plain
HTML/CSS/JS — no framework, no build step, no third-party scripts, fonts,
or embeds. Works fully with JavaScript disabled.

**Live site:** <https://foxprinting.xyz> — served by Cloudflare Workers
static assets; publishing, previews and rollback live in
[PUBLISHING.md](PUBLISHING.md)

## The site in one paragraph

Two sides — **Aesthetic** (cosplay, multicolour prints) and **Practical**
(car parts, drone frames) — toggled by a switch fixed at the bottom of the
page; the choice is remembered between visits. Project tiles link to
per-project detail pages with photo carousels and lightboxes. The same
switch on the **commissions page** picks the category of a commission
request, which posts to one Worker endpoint and reaches the owner by email;
switching sides there warns before wiping a started request. Every asset is
local, the page never scrolls horizontally, and the layout degrades
gracefully without JS.

## Repository layout

```
site/                          the website source — this is what gets published
  index.html                   single-page portfolio (hero, Aesthetic, Practical, Commissions)
  commissions.html             the commission request forms (Aesthetic + Practical sides)
  projects/                    one detail page per project tile
  css/  js/  assets/           styling, interactivity, images (all EXIF-stripped)
  404.html  500.html            custom error pages (Workers serves 404.html via wrangler.jsonc)
  _headers                      edge security headers + cache rules (PUBLISHED - Cloudflare reads it)
  .htaccess                     Apache-only hardening (not published; inert on Cloudflare)
worker/index.js                the site's only script: POST /api/commission (validated, emailed)
tools/build_dist.py            stages the clean public output into dist/ (excludes internal files)
tests/smoke_test.py            quick suite: console errors, horizontal overflow, tile navigation
tests/audit_full.py            deep suite: 57 checks (links, a11y, motion, performance, touch)
tests/commission_form.py       the commissions page: wipe warnings, pickers, submit flow
tests/worker_unit.mjs          the endpoint's validation/negotiation, mocked in Node
tests/capture_transition.py    frame-by-frame transition contact sheets (dev tool)
tools/bump_version.py          syncs footer stamp + changelog popover from CHANGELOG.md
PUBLISHING.md                   Cloudflare Workers publish runbook (setup, previews, rollback, domain)
CHANGELOG.md                    version history in the owner's X.Y.Z nomenclature
package.json                    marks the repo's JavaScript as ES modules (test runner only)
```

Originals (raw photos, specs, internal notes) are kept in a separate
**private** repository — this public repo contains only what the site needs.

## Run it locally

```
python -m http.server 8000 --directory site
```

then open <http://localhost:8000>. Opening `site/index.html` directly also
works. (Some editor preview panes inject their own inline script, which the
site's Content-Security-Policy blocks — that is the CSP doing its job.)

## Tests

The suites use [Playwright for Python](https://playwright.dev/python/)
(+ Pillow) and drive a headless browser against a local server. They were
written against Microsoft Edge; if you don't have Edge, switch the browser
channel in the test files to `chromium` (after `python -m playwright install chromium`).

```
python tests/smoke_test.py
python tests/audit_full.py
python tests/commission_form.py     # needs the mock endpoint it serves itself
node tests/worker_unit.mjs          # Node 22+, no dependencies, no network
```

The commission form talks to `POST /api/commission`, which only exists in a
Worker runtime. The form suite serves `site/` behind a mock of that endpoint
and records what the page sends; the worker suite imports `worker/index.js`
with a mocked email binding. For the real thing end to end, run
`npx wrangler dev` from the repo root (it emulates the email binding too).

## Deployment

The site publishes from this repo to **Cloudflare Workers static assets**
(Workers Builds): every push to `main` runs `python3 tools/build_dist.py`
(Python 3.13 build image) and deploys the staged `dist/` as production;
pushes to other branches get throwaway previews behind Zero Trust. The
Worker's runtime config (name, assets directory, 404 handling) lives in
`wrangler.jsonc`.

One-time project setup, the day-to-day flow, rollback, and the custom-domain
(`foxprinting.xyz`) runbook live in **[PUBLISHING.md](PUBLISHING.md)**.

Only the staged output is published: internal files (`README.md`,
`SECURITY.md`, `.htaccess`) never reach the live site. `_headers` **is**
published — the host reads it to apply edge security headers and cache rules.

## Security posture

- Strict Content-Security-Policy as a `<meta>` tag on **every** page; the
  site uses no inline scripts or styles, so nothing needs `'unsafe-inline'`.
- Zero third-party requests: no analytics, no fonts, no embeds, no cookies.
- All published images are EXIF/GPS-stripped (verified).
- One dynamic surface: `POST /api/commission`, and only on that path — every
  other request is served from static assets without invoking the script.
  It validates every field and file server-side (counts, sizes, types, the
  model-or-tick rule), keeps a honeypot trap, stores nothing (the email *is*
  the record), and holds no secrets: the addresses are plain wrangler vars.
- `site/SECURITY.md` carries the full hardening checklist. The host applies
  `site/_headers` at the edge, so the server-level items (HSTS,
  `X-Frame-Options`, caching, CSP) are actually enforced; the per-page meta
  CSP remains as defense in depth.

## License

The site carries no copyright stamp — per the owner, its content is not
claimed as copyrighted work. Repository code has no selected license yet;
contact the owner about reuse terms.
