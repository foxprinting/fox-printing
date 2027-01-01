#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-only
"""Propagate the changelog to every footered page.

CHANGELOG.md is the single source of truth for the version; the
visitor-facing bullets come from CHANGELOG-SITE.md (same version list -
the tool refuses to run if the two drift). After adding a new entry at
the top of CHANGELOG.md, run this tool and it rewrites, on every page:

  - the css/js asset URLs  ->  ?v=X.Y.Z cache-buster (all HTML, 404/500 too)
  - the footer version stamp  ->  <button class="version-toggle">vX.Y.Z</button>
    (footered pages only)
  - the popover fragment between the changelog-pop markers - the whole
    plain-language history, one section per version

Entry headers may carry an optional date and tag: `## vX.Y.Z - date [tag]`
or the owner's cleaner `## vX.Y.Z [Tag]`. Dates live in the git history.

Idempotent: safe to re-run; old fragments are replaced, not duplicated.
Pages without a footer (404/500) keep the asset bump but no stamp.
"""
import html
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
PAGES = ([ROOT / "site" / "index.html", ROOT / "site" / "commissions.html"]
         + sorted((ROOT / "site" / "projects").glob("*.html")))

STAMP_RE = re.compile(r'<p class="footer-version">.*?</p>', re.S)
# css/js are requested with a version query (?v=X.Y.Z) rewritten here on every
# release: the cache policy (_headers) revalidates css/js on every visit, and
# the query is a second belt against any intermediary pairing new markup with
# stale assets. The optional group swallows a previous ?v=, keeping the tool
# idempotent. Covers all three reference forms used in the pages
# (css/style.css, /css/style.css, ../css/style.css and the js equivalents).
ASSET_RE = re.compile(
    r'(href="(?:\.\./|/)?css/style\.css|src="(?:\.\./)?js/(?:boot|main|commissions)\.js)(?:\?v=[^"]*)?"')
ALL_HTML = sorted((ROOT / "site").rglob("*.html"))
# The date is optional (owner's 2026-12-31 cleanup dropped it; the git
# history keeps the dates); the tag is optional and its case is preserved.
ENTRY_RE = re.compile(
    r"^## (v\d+\.\d+\.\d+)(?: - (.+?))?(?: \[([^\]]+)\])?\n(.*?)(?=^## |\Z)",
    re.S | re.M)
# the site copy keeps the same version headers but may drop the [tag]; the
# bump tool propagates this file's bullets (plain language) and never renders
# tags. SYNC: its version list must equal CHANGELOG.md's, checked below.
# the site copy's headers carry no date (the window renders bare version
# headings); a date or tag suffix is tolerated but never used
ENTRY_SITE_RE = re.compile(
    r"^## (v\d+\.\d+\.\d+)(?: - (.+?))?(?: \[([^\]]+)\])?\n(.*?)(?=^## |\Z)", re.S | re.M)
SITE_SOURCE = ROOT / "CHANGELOG-SITE.md"
START = "<!-- changelog-pop:start -->"
END = "<!-- changelog-pop:end -->"


def latest_entry():
    text = (ROOT / "CHANGELOG.md").read_text(encoding="utf-8")
    m = ENTRY_RE.search(text)
    if not m:
        sys.exit("bump_version: no '## vX.Y.Z' entry found in CHANGELOG.md "
                 "(optional ' - date [tag]' suffix accepted)")
    ver = m.group(1)
    date = (m.group(2) or "").strip()
    tag = (m.group(3) or "").strip()
    body = m.group(4)
    items, cur = [], None
    for line in body.splitlines():
        if line.startswith("- "):
            cur = [line[2:].strip()]
            items.append(cur)
        elif line.strip() and cur is not None:
            cur.append(line.strip())
        elif not line.strip():
            cur = None
    return ver, date, tag, [" ".join(i) for i in items]


def site_entries():
    """All plain-language entries, newest first, from the site copy."""
    if not SITE_SOURCE.exists():
        sys.exit("bump_version: %s missing - the site's changelog copy" % SITE_SOURCE.name)
    text = SITE_SOURCE.read_text(encoding="utf-8")
    entries = []
    for m in ENTRY_SITE_RE.finditer(text):
        body = m.group(4)
        items, cur = [], None
        for line in body.splitlines():
            if line.startswith("- "):
                cur = [line[2:].strip()]
                items.append(cur)
            elif line.strip() and cur is not None:
                cur.append(line.strip())
            elif not line.strip():
                cur = None
        entries.append((m.group(1), [" ".join(i) for i in items]))
    if not entries:
        sys.exit("bump_version: no '## vX.Y.Z - date' entries in %s" % SITE_SOURCE.name)
    # the visitor-facing copy may differ in tone but never in versions
    dev = [m.group(1) for m in ENTRY_RE.finditer((ROOT / "CHANGELOG.md").read_text(encoding="utf-8"))]
    site = [e[0] for e in entries]
    if dev != site:
        sys.exit("bump_version: version lists differ between CHANGELOG.md (%s...) and %s (%s...); "
                 "reconcile before propagating" % (dev[:2], SITE_SOURCE.name, site[:2]))
    return entries


def fragment(entries):
    # the glass frame and the scrolling pane are separate elements: the sheen
    # and border live on the frame (never scrolls), the scrollbar on the pane.
    # One section per version, newest first - the window carries the whole
    # history in plain language, not just the newest entry. No dates: the
    # visitor-facing copy renders bare version headings.
    secs = []
    for ver, items in entries:
        lis = "\n".join("        <li>%s</li>" % html.escape(it, quote=False) for it in items)
        secs.append("\n".join([
            '    <section class="changelog-entry">',
            '      <h3 class="changelog-ver">%s</h3>' % html.escape(ver),
            '      <ul class="changelog-pop-list">',
            lis,
            '      </ul>',
            '    </section>',
        ]))
    return "\n".join([
        START,
        '<div class="changelog-pop" id="changelog-pop" role="dialog"'
        ' aria-labelledby="changelog-pop-title" hidden>',
        '  <div class="changelog-pop-scroll">',
        '    <div class="changelog-pop-head">',
        '      <h2 id="changelog-pop-title">Changelog</h2>',
        '      <button type="button" class="changelog-pop-close" aria-label="Close changelog">'
        '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">'
        '<path d="M4 4 L12 12 M12 4 L4 12" fill="none" stroke="currentColor"'
        ' stroke-width="2" stroke-linecap="round"/></svg></button>',
        '    </div>',
        *secs,
        '  </div>',
        '</div>',
        END,
    ])


def stamp(ver):
    return ('<p class="footer-version"><button type="button" class="version-toggle"'
            ' aria-haspopup="dialog" aria-expanded="false" aria-controls="changelog-pop">%s</button></p>'
            % html.escape(ver))


def main():
    ver, date, tag, items = latest_entry()
    frag = fragment(site_entries())
    new_stamp = stamp(ver)
    # 1. version the css/js URLs on every page, footered or not: the asset
    #    pairing must hold on 404/500 too, and those carry no stamp to gate on
    asset_touched = 0
    for p in ALL_HTML:
        t = p.read_text(encoding="utf-8")
        t2 = ASSET_RE.sub(lambda m: m.group(1) + "?v=" + ver.lstrip("v") + '"', t)
        if t2 != t:
            p.write_text(t2, encoding="utf-8")
            asset_touched += 1
    # 2. stamp + popover fragment on the footered pages
    touched = 0
    for p in PAGES:
        t = p.read_text(encoding="utf-8")
        orig = t
        if not STAMP_RE.search(t):
            print("SKIP (no footer stamp):", p.name)
            continue
        t = STAMP_RE.sub(lambda _: new_stamp, t, count=1)
        if START in t and END in t:
            t = re.sub(re.escape(START) + r".*?" + re.escape(END),
                       lambda _: frag, t, count=1, flags=re.S)
        elif '<div class="veil"' in t:
            t = t.replace('<div class="veil"', frag + '\n\n<div class="veil"', 1)
        else:
            sys.exit("bump_version: %s has no footer stamp and no veil anchor" % p.name)
        if t != orig:
            p.write_text(t, encoding="utf-8")
            touched += 1
    print("bump_version: %s - stamp+popover on %d pages, asset ?v= on %d pages"
          % (ver, touched, asset_touched))


if __name__ == "__main__":
    main()
