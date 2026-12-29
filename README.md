# Fox Printing — 3D Printing Portfolio

A static portfolio site for Fox Printing (3D printing services). Plain
HTML/CSS/JS — no framework, no build step, no third-party scripts, fonts,
or embeds. Works fully with JavaScript disabled.

**Live site:** Cloudflare Pages — <https://fox-printing.pages.dev>
(project name chosen at one-time setup; custom domain `foxprinting.xyz`
connects at publish time — see [PUBLISHING.md](PUBLISHING.md))

## The site in one paragraph

Two sides — **Aesthetic** (cosplay, multicolour prints) and **Practical**
(car parts, drone frames) — toggled by a switch fixed at the bottom of the
page; the choice is remembered between visits. Project tiles link to
per-project detail pages with photo carousels and lightboxes. Every asset is
local, the page never scrolls horizontally, and the layout degrades
gracefully without JS.

## Repository layout

```
site/                          the website source — this is what gets published
  index.html                   single-page portfolio (hero, Aesthetic, Practical, Commissions)
  projects/                    one detail page per project tile
  css/  js/  assets/           styling, interactivity, images (all EXIF-stripped)
  404.html  500.html            custom error pages (Cloudflare Pages serves 404.html natively)
  _headers                      edge security headers + cache rules (PUBLISHED - Cloudflare reads it)
  .htaccess                     Apache-only hardening (not published; inert on Cloudflare)
tools/build_dist.py            stages the clean public output into dist/ (excludes internal files)
tests/smoke_test.py            quick suite: console errors, horizontal overflow, tile navigation
tests/audit_full.py            deep suite: 38 checks (links, a11y, motion, performance, touch)
tests/capture_transition.py    frame-by-frame transition contact sheets (dev tool)
PUBLISHING.md                   Cloudflare Pages publish runbook (setup, previews, rollback, domain)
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
```

## Deployment

The site publishes from this repo to **Cloudflare Pages** (Git integration):
every push to `main` builds and deploys production; pushes to other branches
get throwaway preview URLs. Cloudflare runs `python3 tools/build_dist.py`
(Python 3.13 build image) and serves the staged `dist/` output.

One-time project setup, the day-to-day flow, rollback, and the custom-domain
(`foxprinting.xyz`) runbook live in **[PUBLISHING.md](PUBLISHING.md)**.

Only the staged output is published: internal files (`README.md`,
`SECURITY.md`, `.htaccess`) never reach the live site. `_headers` **is**
published — Cloudflare Pages reads it to apply edge security headers and
cache rules.

## Security posture

- Strict Content-Security-Policy as a `<meta>` tag on **every** page; the
  site uses no inline scripts or styles, so nothing needs `'unsafe-inline'`.
- Zero third-party requests: no analytics, no fonts, no embeds, no cookies.
- All published images are EXIF/GPS-stripped (verified).
- No forms, no database, no dynamic output — a static site removes whole
  classes of vulnerability.
- `site/SECURITY.md` carries the full hardening checklist. Cloudflare Pages
  applies `site/_headers` at the edge, so the server-level items (HSTS,
  `X-Frame-Options`, caching, CSP) are actually enforced on this host; the
  per-page meta CSP remains as defense in depth.

## License

No license has been selected yet — by default, all rights are reserved.
Contact the repository owner about reuse terms.
