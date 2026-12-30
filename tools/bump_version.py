#!/usr/bin/env python3
"""Propagate the newest CHANGELOG.md entry to every footered page.

CHANGELOG.md is the single source of truth for version + "what changed".
After adding a new entry at the top of that file, run this tool and it
rewrites, in site/index.html and every site/projects/*.html:

  - the footer version stamp  ->  <button class="version-toggle">vX.Y.Z</button>
  - the popover fragment between the changelog-pop markers, built from the
    newest entry's title, date, tag and bullet list

Idempotent: safe to re-run; old fragments are replaced, not duplicated.
Pages without a footer (404/500) are untouched.
"""
import html
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
PAGES = [ROOT / "site" / "index.html"] + sorted((ROOT / "site" / "projects").glob("*.html"))

STAMP_RE = re.compile(r'<p class="footer-version">.*?</p>', re.S)
# css/js are requested with a version query (?v=X.Y.Z) rewritten here on every
# release: HTML revalidates on every visit while the cache policy (_headers)
# keeps css/js for up to 30 days, so an unversioned URL can pair new markup
# with stale assets. The optional group swallows a previous ?v=, keeping the
# tool idempotent. Covers all three reference forms used in the pages
# (css/style.css, /css/style.css, ../css/style.css and the js equivalents).
ASSET_RE = re.compile(
    r'(href="(?:\.\./|/)?css/style\.css|src="(?:\.\./)?js/(?:boot|main)\.js)(?:\?v=[^"]*)?"')
ALL_HTML = sorted((ROOT / "site").rglob("*.html"))
ENTRY_RE = re.compile(
    r"^## (v\d+\.\d+\.\d+) - (.+?) \[([^\]]+)\]\n(.*?)(?=^## |\Z)", re.S | re.M)
START = "<!-- changelog-pop:start -->"
END = "<!-- changelog-pop:end -->"


def latest_entry():
    text = (ROOT / "CHANGELOG.md").read_text(encoding="utf-8")
    m = ENTRY_RE.search(text)
    if not m:
        sys.exit("bump_version: no '## vX.Y.Z - date [tag]' entry found in CHANGELOG.md")
    ver, date, tag, body = m.group(1), m.group(2).strip(), m.group(3).strip(), m.group(4)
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


def fragment(ver, date, tag, items):
    lis = "\n".join(
        "        <li>%s</li>" % html.escape(it, quote=False) for it in items)
    # the glass frame and the scrolling pane are separate elements: the sheen
    # and border live on the frame (never scrolls), the scrollbar on the pane
    return "\n".join([
        START,
        '<div class="changelog-pop" id="changelog-pop" role="dialog"'
        ' aria-labelledby="changelog-pop-title" hidden>',
        '  <div class="changelog-pop-scroll">',
        '    <div class="changelog-pop-head">',
        '      <h2 id="changelog-pop-title">%s</h2>' % html.escape(ver),
        '      <span class="changelog-pop-tag">%s</span>' % html.escape(tag),
        '      <button type="button" class="changelog-pop-close" aria-label="Close changelog">'
        '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">'
        '<path d="M4 4 L12 12 M12 4 L4 12" fill="none" stroke="currentColor"'
        ' stroke-width="2" stroke-linecap="round"/></svg></button>',
        '    </div>',
        '    <p class="changelog-pop-date">%s</p>' % html.escape(date),
        '    <ul class="changelog-pop-list">',
        lis,
        '    </ul>',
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
    frag = fragment(ver, date, tag, items)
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
