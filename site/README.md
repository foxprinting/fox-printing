# Fox Printing - 3D Printing Portfolio

A static portfolio site built from `Website Specs.txt` in the parent folder.

- **Purpose:** show print projects to potential customers; commissions are handled on an external page.
- **Two sides, treated like two separate websites:** `Aesthetic` (aesthetic work: cosplay, multicolor prints) and `Practical` (practical work: custom car parts, drone frames). A switch fixed at the bottom of the page moves between them; only one side is on screen at a time.
- **Tone:** friendly, matter-of-fact.
- **Stack:** plain HTML/CSS/JS. No framework, no build step, no third-party scripts, fonts, or embeds.

## Layout

```
site/
  index.html            single-page portfolio (hero, Aesthetic, Practical, Commissions)
  projects/              one detail page per tile (aesthetic-01..05, practical-01..05);
                         each locks its theme via data-side on <html>
  404.html              custom, generic 404 page
  500.html              custom, generic 500 page
  css/style.css          all styling (palette from the logo: #FF8404 / #FFD6AC / black)
  js/boot.js             synchronous head script: puts the remembered side on <html> and marks JS availability before first paint
  js/main.js             mode-switch interactivity, footer year, scroll reveal (page works fully without JS)
  assets/img/            logo derivatives + favicons (derived from Fox Printing Logo V3.png):
                         logo.png 1000px master, logo-500.png hero (2x of the 250px slot),
                         logo-100.png header mark (2x of 44px)
  .htaccess              Apache hardening: headers, error pages, dotfile blocking, caching
  robots.txt
  SECURITY.md            security checklist: what is done in files vs. what hosting/DNS must do
  README.md              this file
```

The page is designed never to scroll horizontally. Two guards back that up: the root sets `overflow-x: clip` (with a `hidden` fallback for engines without it), and the hero clips its own decorative overflow, so the entrance glow-burst's `scale(1.12)` can't add horizontal scrollable area. Content is fluid end to end (`.wrap` is `min(1080px, 100% - 2.5rem)`, grid columns are `minmax(255px, 1fr)`), so on any viewport the page simply fits.

## Preview locally

From the folder containing `site/`:

```
python -m http.server 8000 --directory site
```

then open <http://localhost:8000>. Opening `site/index.html` directly also works; the real security headers in `.htaccess` only apply when served by Apache/nginx.

> Note: the studio file-preview pane shows `index.html` as blank. That pane injects its own inline script, which the site's Content-Security-Policy blocks - i.e. the CSP is doing its job. Use the local server above, or open the file in a real browser.

## The mode switch

The pill at the bottom of the page is a two-position switch (`Aesthetic` | `Practical`). Whichever side the thumb sits on is the only side the visitor sees:

- only that side's project grid is in the page, and the side just activated fades gently into place (opacity only - a clean cross-fade, no upward motion);
- the nav links and the browser tab title follow the active side, so each side reads like its own little site; the hero's single "Start a commission" button is side-independent (the gallery is one scroll down, so per-side hero buttons were redundant and removed);
- the choice is remembered in `localStorage` (`foxprint-mode`) and restored on the next visit;
- without JavaScript the dock is hidden and both sides show stacked, so nothing is ever unreachable - and because every page ships its side's `data-mode` on `<html>`, even a JS-off visitor opens the site in the correct theme;
- hash deep links (`/#aesthetic`, `/#practical`) are honoured on load and on back/forward, so a link to a side the switch would otherwise hide still lands the visitor on it;
- mode switches are announced to assistive tech through a visually-hidden `role="status"` live region.

The thumb colour follows the side: fox orange on Aesthetic, peach on Practical. Motion is disabled under `prefers-reduced-motion`.

## Side aesthetics

The DESIGN section of the specs describes the two sides as "more aesthetic projects" (Aesthetic) and "more practical projects" (Practical), so each side gets its own visual language, derived from those words:

**Naming (recorded decision):** the site's canonical labels for the two sides are **Aesthetic** and **Practical** - in the nav, the switch labels, the section headings and the browser tab titles (`Fox Printing - Aesthetic` / `Fox Printing - Practical`). The specs' Purpose section calls these sides "Colorful" and "Strong"; those words name the *look* (the light rainbow side, the dark blueprint side), not the labels, which are taken from the specs' own descriptions. Where the specs' as-built addendum quotes tab titles as "Fox Printing - Colorful" / "- Strong", the shipped titles above supersede them; this README is the record of the naming.

- **Aesthetic side** - light mode + rainbow gradients (owner direction): warm paper-white background with light chrome (`color-scheme: light`), a rainbow-gradient headline and rainbow underline rule, pastel rainbow washes in the hero, shelf and commissions band, rainbow diagonal texture on empty project slots, rainbow ring around the switch thumb on this side, and a pink glow on card hover.
- **Practical side** - precise and industrial: a blueprint grid behind the hero and empty slots, hard 3px underline rule, peach thumb/underline/hover accents, and a tighter hairline card border that lights up on hover. Focus rings stay brand orange on both sides (spec: orange is the constant accent).
- **Shared by both sides (owner preference):** the same font family and treatment, the same font sizes (card titles at Practical's .92rem), and the same corner rounding (Aesthetic's: 22px cards, pill buttons, nav and switch). The two sides differ in colour, texture and accent - not in type or rounding.

The brand palette from the logo (orange, peach) stays as the constant accent on both sides - buttons, focus rings, the nav CTA - while each side's surface language above owns the rest of its colours. Everything is keyed off the `data-mode` custom properties on `<html>`, so the light/dark inversion is one theme swap. Every content page ships its side's `data-mode` on `<html>` (the index defaults to Aesthetic), so even with JavaScript off the page opens in the right theme; `boot.js` upgrades it to the visitor's remembered side before first paint, and the rules that hide the inactive side are gated on `html.js` - a class `boot.js` also adds in `<head>` - so with JavaScript off nothing is hidden and both sides still stack.

## Motion & polish

- **Reactive controls, everywhere:** every button and nav pill reacts to the pointer - hover lifts it (`translateY`) with a brand-tinted glow, `:active` presses it down with a 70 ms scale, focus keeps the global orange ring. The brand fox tilts on hover, dock options tint on hover, and project photos breathe in (`scale(1.04)`) when their card is hovered.
- **One motion vocabulary:** `--ease-out`, `--ease-spring` and `--dur-1/2/3` in `:root` drive every transition and entrance, so hovers, theme morphs and load effects share one set of curves and durations. The Aesthetic <-> Practical flip fades surfaces together through those tokens, so the swap reads as one morph instead of a snap.
- **Load choreography (hero):** the header drops in, the logo springs up (overshoot curve) through a one-shot radial glow burst behind it (orange on Aesthetic, peach on Practical), the headline resolves out of a blur, the lede rises, the hero CTA pops in and the mode dock rises last - about 1.7 s end to end, pure CSS, so it plays even with JavaScript off.
- **Scroll reveal:** grid cards cascade via `nth-child` transition delays; once an element's entrance has played, `main.js` drops its `.reveal`/`.in` classes so the stagger delay never lingers on hover states.
- **Tab-to-tab swaps are one clean fade:** the `side-in` keyframes are opacity-only and uniform - the incoming side cross-fades as a single piece, with no upward motion and no piece-by-piece stagger on the tiles. `main.js` tags `<body>` with `.switch-fade` for ~1 s around a swap, flattening the scroll-reveal rise so tiles fade in place, never rise. Scrolling reveals keep their gentle rise everywhere else.
- **The project row is one row - and it loops:** wide screens show five equal columns (`grid-auto-flow: column`). Below 1100px the same row becomes a swipeable carousel: fixed 240px tiles, native touch momentum + snap, hidden scrollbar, an edge-fade hint, and mouse drag-scroll. It loops back around forever: `main.js` appends five hidden clones per grid (revealed only in carousel mode), so the wrap-around jump lands on identical content and reads seamless.
- **Side-specific page theater (the veil):** a plain left-click fades the body behind a side-keyed cover - warm paper grid on Aesthetic, blueprint grid on Practical (same structure, different theme). The gridlines fade in coarse, resize and lock into the 34px rhythm (`--pt-fade`/`--pt-resize`), and navigation fires on `--pt-show-total`. Before the show paints, `main.js` clears any skeleton the arrival cover left in the veil, so a return trip plays this same grid-only show instead of flashing the previous page's rectangles over the exiting one. The skeleton cascade lives on the ARRIVAL cover: `boot.js` measures the landing page's real info pieces (h1, lede, media, each spec chip, back link) and drops one rectangle exactly over each - built through CSSOM because the CSP makes inline style attributes inert - staggered in behind the content they stand for. When the cover lifts, the content is revealed in the very boxes the skeleton filled: exact matchup on every page, every copy, every viewport. The return trip gets the same treatment: a project page's back link carries the section hash, so `boot.js` jumps to the anchor position first (the stylesheet's `scroll-padding-top` keeps the section clear of the sticky header, and the page's smooth-scroll is suspended for the cover's duration), then matches the cover to the section head, lede and card row - the page arrives already positioned instead of scrolling after it loads. Arrivals with no hash get the grid-only cover. The cover is keyed to the landing page's side (derived from the clicked link); reduced motion collapses it to a cut.
- **Page-to-page fade:** a plain left-click on an internal `.html` link (a tile, or a detail page's back button) fades `<body>` out on the shared curve (`--dur-2`), then navigates; `boot.js` reads the `sessionStorage` flag it leaves and fades the landing page back in (`--dur-3`) instead of popping. Modified clicks, external links and reduced motion go straight through; bfcache restores un-fade via `pageshow`. The exit grid show is the breathing room: navigation waits for `--pt-show-total` (grid lock + breath, ~1.1s), then the landing cover plays the measured skeleton cascade (~1.4s, breath included). The lift is staged: the gridlines - the blueprint the page was built from - dissolve first (`html.pt-lift`), and the skeleton rectangles then fade into the arriving content, so the grid reads as fading into the page itself rather than cutting away.
- **Project photos - carousel and zoom:** when a project carries more than one photo its media slot becomes a scroll-snap carousel (native touch momentum and trackpad scroll, plus arrows, dots and arrow keys; the controls only appear with 2+ slides, `main.js` tags `.carousel-live`). Clicking a photo opens a lightbox at the project's full-resolution original (`-full-N.jpg`, EXIF-stripped, prefetched on idle unless save-data), click again to magnify around the click point, drag to pan, Esc/backdrop/button to close. The spec chips below are pills at the same height as the cover rectangles they align with (`--skel-chip-h`), clarifier labels bolded.
- **Reduced motion & no-JS:** the `prefers-reduced-motion` override (`* { transition/animation: none !important }`) switches all of the above off, and entrances use `backwards` fill only - the resting state is always the plain, fully visible one. With JavaScript off the page simply loads complete.

### Reload, back/forward

- **Full reload (F5, Ctrl+R, address bar):** the whole load choreography replays from zero - every entrance is a CSS animation on a fresh document, so nothing carries over except the remembered side (`localStorage`) and the browser's scroll restoration. Repeated reloads replay identically; nothing accumulates or sticks.
- **Scroll restoration on reload:** content at the restored position cascade-reveals through the scroll observer exactly as it would mid-session; anything above the restored position stays hidden until scrolled back to, by design.
- **Back/forward (bfcache):** the DOM is frozen and restored as-is - no replay, no re-cascade, no re-run timers; the page is instantly at rest.
- **No theme flash on load:** `js/boot.js` runs synchronously in `<head>` and puts the remembered side on `<html>` before the stylesheet is even applied, so the first paint already matches; the dock thumb starts in its correct position with no slide-in artifact. With JavaScript off no attribute is set at all, and the page falls back to the dark base theme with both sides stacked.
- **Mode persistence:** the switch choice survives reloads via `localStorage` (`foxprint-mode`); the thumb and tab title follow the restored side from the first paint.

## Placeholders still to fill in

Nothing was invented for this site. Every unknown is marked on the page with a dashed `[PLACEHOLDER: ...]` box and in the source with an HTML comment:

| # | Placeholder | Where |
|---|-------------|-------|
| 1 | Aesthetic project entries (entries 01-03 fully populated - cards, slides and zoom originals in `assets/img/projects/`; entries 04-05 pending) | `index.html`, `#aesthetic` grid - see the commented card template - plus `projects/aesthetic-0*.html` |
| 2 | Practical project entries (photo, name, description) | `index.html`, `#practical` grid - plus `projects/practical-0*.html` |

Filled since this table was first written: contact email (`business.foxprinting@gmail.com`),
the social link (Instagram, `fox_printing.3mf`), the production domain
(`foxprinting.xyz` - canonical/`og:url`/`og:image`, `sitemap.xml` and the DNS
records are all live; see `PUBLISHING.md`), and the external commissions URL -
resolved by the owner as an on-site page instead of a link out (see below). The footer's old copyright line was
replaced at the owner's direction by a version stamp in the owner's nomenclature
`X.Y.Z` - `X` major overhauls only, `Y` visitor-visible changes, `Z` backend
fixes; minor updates get no version and no entry. The site is not in its
finalized state, so `X` is still 0 and `1.0.0` is reserved for the
owner-declared feature-complete form. The current stamp `v0.8.0` counts:

- `Y=9` visitor-visible milestones: the original build (the foundation counts
  as the first); interactive polish + hero entrance; frosted texture + pastel
  palette; transition-choreography rework; mobile & foldable scaling + footer
  identity; Aesthetic 02/03 content + header/footer consistency; the
  liquid-glass changelog popover; the full plain-language changelog window;
  the on-site commissions page.
  The full history lives in `CHANGELOG.md` at the repo root.
- `Z=5` backend batches: Cloudflare Workers migration; custom-domain wiring +
  staging retirement + runbook; repo hygiene + zoom-original recompression;
  the device-adaptive changelog window; the stale-asset cache fix.

The stamp is a button that opens the popover; `tools/bump_version.py` rewrites
stamp + popover on every footered page from CHANGELOG.md's newest entry, so
the two never desync.

## The commissions page and its endpoint

`site/commissions.html` is the site's one interactive surface. Its two forms
(Aesthetic / Practical) live inside ordinary side showcases, so the bottom
dock, the theme swap and the side-in fade behave exactly as on the index;
the difference is `site/js/commissions.js`, which stands in front of the dock:
switching sides - or leaving the page - with a started request opens a glass
warning, and only a confirmed switch wipes the form. The forms post to
`POST /api/commission`, the repo's only Worker script (`worker/index.js`,
routed by `wrangler.jsonc` with `assets.run_worker_first` so no other request
ever invokes it). The endpoint validates everything server-side, emails the
request to the owner through Cloudflare Email Sending (attachments included;
`Reply-To` is the requester, so ordinary replies reach them), stores nothing,
and answers JSON to the page's fetch or a small HTML page to a no-JS form
POST. Until the owner's mail relay is onboarded and the recipient verified,
the endpoint answers with a friendly error pointing at the direct email -
see `PUBLISHING.md` for the go-live steps.

Bump `Y` on visible batches, `Z` on backend batches, `X` only for a major
overhaul; the digits are plain decimal counters (see `CHANGELOG.md`).

### Adding a project

Every tile links to its own detail page, so adding a project is two edits:

1. Duplicate a card `<li class="card">` in the right grid on `index.html` and point its title link (`a.card-link`, stretched over the whole tile) at the new page.
2. Copy a sibling page from `projects/` (e.g. `aesthetic-06.html`) and replace its placeholders: project name (`<title>`, `<h1>`, meta description), the lede sentence, the hero photo, and the material / print time / weight chips.

Drop photos in `assets/img/projects/`. Conventions: grid card `-card.jpg` at 800x600 (4:3, the grid crops to 4:3); carousel slides `-slide-N.jpg` (and `-hero.jpg` for the lit shot) at 1600x900 (the detail page crops to 16:9); zoom originals `-full-N.jpg` at the source resolution (EXIF stripped - they only load on click, prefetched on idle).

## Deployment notes

- The site is built to be served from the **domain root** (`/`). `404.html` / `500.html` reference their assets with root-absolute URLs (`/css/style.css`, `/assets/img/logo.png`, ...) because Apache serves them via `ErrorDocument` at whatever request path triggered the error (e.g. `/foo/bar`); relative URLs would resolve against `/foo/` and render unstyled. If the site ever moves into a sub-path, switch those back to relative.
- `.htaccess` blocks dot-segments with `RewriteRule ^\.(?!well-known/) - [F]`. In per-directory (.htaccess) context the pattern is matched against the path relative to the directory *without* a leading slash - an anchor of `(^/)` would never match.
- Copy follows the spec's tone brief (friendly, matter-of-fact, "you're in good hands"). Nothing factual was invented: no claims about pricing, turnaround, materials or quality - add those only from your own knowledge.
- Open Graph / Twitter cards and the absolute-URL tags (`canonical`, `og:url`, `og:image`, `sitemap.xml`) are live against `https://foxprinting.xyz`.
- `@media print` prints the whole portfolio (both sides, no chrome, no motion); on-screen switching is unaffected.

## Security

See `SECURITY.md` for the full checklist from the spec, item by item: what is already implemented in these files, what is a hosting/DNS/registrar task, and what is not applicable to a static site (with the reason).
