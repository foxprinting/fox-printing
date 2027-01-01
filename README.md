# Fox Printing - 3D Printing Portfolio

A static portfolio site for Fox Printing (3D printing services). Plain
HTML/CSS/JS, no framework, no build step, nothing loads from a third party.
The site works fully with JavaScript off.

**Live site:** <https://foxprinting.xyz>, on Cloudflare Workers static
assets. How publishing works, previews included: [PUBLISHING.md](PUBLISHING.md)

## The site

Two sides: **Aesthetic** (cosplay, multicolour prints) and **Practical**
(car parts, drone frames). A switch fixed at the bottom of the page flips
between them and remembers the pick for next visit. Project tiles link to
detail pages with photo carousels and lightboxes.

The commissions page carries the same switch, and it sets which side a
request goes to. The form posts to one Worker endpoint and the request
reaches the owner by email. Switch sides mid-request and the page warns
before wiping what was typed. All assets are local, nothing scrolls
sideways, and the layout holds up without JS.

## Repository layout

```
LICENSE                        GNU General Public License v3 (code only)
site/                          the website itself; this is what gets published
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

Originals (raw photos, specs, internal notes) live in a separate **private**
repository. This public repo only holds what the site needs.

## Run it locally

```
python -m http.server 8000 --directory site
```

then open <http://localhost:8000>. Opening `site/index.html` directly works
too. One heads-up: some editor preview panes inject their own inline script,
which the site's Content-Security-Policy blocks. That is the CSP doing its
job, not a bug.

## Tests

The suites use [Playwright for Python](https://playwright.dev/python/)
(+ Pillow) and drive a headless browser against a local server. They were
written against Microsoft Edge; no Edge? Switch the browser channel in the
test files to `chromium` (after `python -m playwright install chromium`).

```
python tests/smoke_test.py
python tests/audit_full.py
python tests/commission_form.py     # needs the mock endpoint it serves itself
node tests/worker_unit.mjs          # Node 22+, no dependencies, no network
```

The commission form talks to `POST /api/commission`, which only exists in a
Worker runtime. The form suite serves `site/` behind a mock of that endpoint
and records what the page sends. The worker suite imports `worker/index.js`
with a mocked email binding. To run the real thing end to end, use
`npx wrangler dev` from the repo root; it emulates the email binding too.

## Deployment

The site publishes from this repo to **Cloudflare Workers static assets**
(Workers Builds): every push to `main` runs `python3 tools/build_dist.py`
(Python 3.13 build image) and deploys the staged `dist/` as production.
Pushes to other branches get throwaway previews behind Zero Trust. The
Worker's runtime config (name, assets directory, 404 handling) lives in
`wrangler.jsonc`.

One-time setup, the day-to-day flow, rollback and the `foxprinting.xyz`
domain runbook: **[PUBLISHING.md](PUBLISHING.md)**.

Only the staged output goes out. Internal files (`README.md`,
`SECURITY.md`, `.htaccess`) never reach the live site. `_headers` **is**
published; the host reads it to apply the edge security headers and cache rules.

## Security

- Strict Content-Security-Policy as a `<meta>` tag on every page. The site
  uses no inline scripts or styles, so nothing needs `'unsafe-inline'`.
- Zero third-party requests: no analytics, no fonts, no embeds, no cookies.
- Every published image has its EXIF/GPS data stripped (verified).
- One dynamic surface: `POST /api/commission`, and only on that path.
  Every other request is served from static assets and never invokes the
  script. The endpoint validates every field and file server-side (counts,
  sizes, types, the model-or-tick rule), keeps a honeypot trap, stores
  nothing (the email *is* the record) and holds no secrets; the addresses
  are plain wrangler vars.
- `site/SECURITY.md` carries the full hardening checklist. The host applies
  `site/_headers` at the edge, so HSTS, `X-Frame-Options`, caching and the
  CSP are actually enforced there. The per-page meta CSP is the backup if
  that ever stops applying.

## License

The code in this repository - the site markup, styles, scripts, the Worker
endpoint, the tools and the tests - is free software: you can redistribute
it and/or modify it under the terms of the GNU General Public License as
published by the Free Software Foundation, version 3 of the License. Full
text in [LICENSE](LICENSE). Copyright (C) 2026 Fox Printing.

Code only: the Fox Printing name, the logo and the project images are
separate copyrights of Fox Printing, and this license grants no right to
them.

## AI DISCLAIMER

Elements of this site were created using a Local AI Model. No Cloud models
were used in the creation of this site, and any generated content has been
thoroughly audited by humans.

**WHAT IS HUMAN MADE:**

- The site specifications (design guidelines, security requirements and
  content rules, etc)
- The architecture and design logic (page structure, Aesthetic/Practical
  switch, single-endpoint rule for the only dynamic surface, no-JS fallback,
  etc)
- Every non-obvious structural change (changelog window, cache policy,
  rate-limit rule, backup and restore drill, uptime monitor, etc)
- The keep-or-cut curation across every version, v0.1.0 through v0.7.4
  (latest)
- All facts on the site (project names, descriptions, materials, prices and
  specs, the hero bio, etc)
- The project photographs, project details, and the Fox Printing logo
- The review, audit and acceptance of every change before it gets committed
  or pushed

**WHAT IS AI GENERATED:**

- The HTML, CSS, Python, and JavaScript of every page
- The Cloudflare Worker endpoint
- The build, version-bump and test tooling
