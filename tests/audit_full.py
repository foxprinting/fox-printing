#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-only
"""Fox Printing full audit - every page, every feature, real browser.

Usage: python tests/audit_full.py
Sections: A static/asset integrity, B link+anchor integrity, C mode switch,
D carousel, E page transition, F a11y/keyboard, G perf (CLS/timing), H touch.
"""
import os, re, sys, json, time, threading, functools, http.server, socketserver
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE = os.path.join(ROOT, "site")
SHOTS = os.path.join(ROOT, "tests", "audit_shots")
os.makedirs(SHOTS, exist_ok=True)
PORT = 8793
BASE = f"http://127.0.0.1:{PORT}"
VIEWPORTS = [(320, 700, "xs"), (390, 844, "mobile"), (768, 1024, "tablet"),
             (1024, 768, "landscape"), (1440, 900, "desktop"), (1920, 1080, "wide")]

results = []   # (section, name, ok, detail)
def check(section, name, ok, detail=""):
    results.append((section, name, bool(ok), str(detail)))
    mark = "PASS" if ok else "FAIL"
    print(f"[{mark}] {section} :: {name}" + (f"  ({detail})" if detail and not ok else ""))

def wait_pop_hidden(page, timeout=2000):
    """Popover dismissals ride a .15s exit animation plus a 260ms backstop;
    poll for the hidden state instead of a fixed wait a busy main thread can
    outlast (that race produced false failures under audit load)."""
    try:
        page.wait_for_function("() => document.getElementById('changelog-pop').hidden",
                               timeout=timeout)
        return True
    except Exception:
        return False

def start_server():
    class H(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    handler = functools.partial(H, directory=SITE)
    socketserver.TCPServer.allow_reuse_address = True
    srv = socketserver.ThreadingTCPServer(("127.0.0.1", PORT), handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv

def html_pages():
    pages = ["index.html", "commissions.html", "404.html", "500.html"]
    pages += ["projects/" + f for f in sorted(os.listdir(os.path.join(SITE, "projects"))) if f.endswith(".html")]
    return pages

# ---------- A+B: static integrity ----------
def static_audit():
    pages = html_pages()
    ids_by_page, hrefs_by_page = {}, {}
    structural = []
    for rel in pages:
        src = open(os.path.join(SITE, rel), encoding="utf-8").read()
        body = re.sub(r"<!--.*?-->", "", src, flags=re.S)  # ignore commented-out templates
        ids = set(re.findall(r'id="([^"]+)"', body))
        hrefs = set(re.findall(r'(?:href|src)="([^"]+)"', body))
        ids_by_page[rel], hrefs_by_page[rel] = ids, hrefs
        n_h1 = len(re.findall(r"<h1[\s>]", body))
        if n_h1 != 1: structural.append(f"{rel}: {n_h1} h1 tags")
        if 'lang="en"' not in src: structural.append(f"{rel}: missing lang")
        if "<title>" not in src: structural.append(f"{rel}: missing title")
    check("A", "structural basics on all pages (1 h1, lang, title)", not structural, "; ".join(structural[:4]))
    bad = []
    for rel, hrefs in hrefs_by_page.items():
        here = os.path.dirname(rel)
        for h in hrefs:
            if h.startswith(("http:", "https:", "mailto:", "data:")) or h == "": continue
            path, _, frag = h.partition("#")
            path = path.partition("?")[0]  # cache-busting query (?v=) is not part of the file path
            if path.startswith("/"):  # root-relative (404/500 error pages): resolve at site root
                target = os.path.normpath(path.strip("/"))
            else:
                target = os.path.normpath(os.path.join(here, path)) if path else os.path.normpath(rel)
            if not os.path.exists(os.path.join(SITE, target)):
                bad.append(f"{rel}: {h} -> missing file")
            elif frag:
                tgt_rel = os.path.relpath(target, SITE).replace("\\", "/")
                if tgt_rel in ids_by_page and frag not in ids_by_page[tgt_rel]:
                    bad.append(f"{rel}: {h} -> #{frag} not in {tgt_rel}")
    check("B", "all local href/src resolve (files + anchors)", not bad, "; ".join(bad[:5]))
    imgs_missing_alt = []
    for rel in pages:
        body = re.sub(r"<!--.*?-->", "", open(os.path.join(SITE, rel), encoding="utf-8").read(), flags=re.S)
        for tag in re.findall(r"<img\b[^>]*>", body):
            if "alt=" not in tag: imgs_missing_alt.append(rel)
    check("A", "every <img> has alt", not imgs_missing_alt, str(imgs_missing_alt[:3]))

# ---------- runtime helpers ----------
def new_page(browser, w=1440, h=900, reduced=None, touch=False, cls_probe=False):
    ctx = browser.new_context(viewport={"width": w, "height": h},
                              reduced_motion="reduce" if reduced else "no-preference",
                              has_touch=touch, is_mobile=touch, device_scale_factor=2 if touch else 1)
    page = ctx.new_page()
    errs, failed = [], []
    page.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: errs.append(str(e)))
    page.on("response", lambda r: failed.append(f"{r.status} {r.url}") if r.status >= 400 else None)
    page.on("requestfailed", lambda r: failed.append(f"FAILED {r.url}"))
    if cls_probe:
        page.add_init_script("""
          window.__cls = 0;
          new PerformanceObserver(l => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; })
            .observe({type: 'layout-shift', buffered: true});
        """)
    return ctx, page, errs, failed

# ---------- C: mode switch ----------
def mode_switch(browser):
    ctx, page, errs, failed = new_page(browser)
    page.goto(f"{BASE}/index.html", wait_until="load"); page.wait_for_timeout(1200)
    check("C", "no console errors / failed requests on index", not errs and not failed, f"{errs[:2]} {failed[:2]}")
    m0 = page.evaluate("document.documentElement.getAttribute('data-mode')")
    check("C", "fresh visitor defaults to aesthetic", m0 == "aesthetic", m0)
    page.click('.ms-opt[data-mode="practical"]'); page.wait_for_timeout(500)
    st = page.evaluate("""() => ({
        mode: document.documentElement.getAttribute('data-mode'),
        pressed: [...document.querySelectorAll('.ms-opt')].map(b => b.getAttribute('aria-pressed')),
        title: document.title,
        live: document.getElementById('mode-status').textContent,
        saved: localStorage.getItem('foxprint-mode'),
        practicalVisible: !!document.querySelector('.showcase--practical .card').offsetParent,
        aestheticHidden: !document.querySelector('.showcase--aesthetic .card').offsetParent,
        thumbX: document.querySelector('.ms-thumb').getBoundingClientRect().x})""")
    check("C", "toggle sets data-mode/aria/title/live-region/storage",
          st["mode"] == "practical" and st["pressed"] == ["false", "true"] and "Practical" in st["title"]
          and "Practical" in st["live"] and st["saved"] == "practical", json.dumps(st))
    check("C", "toggle swaps visible side", st["practicalVisible"] and st["aestheticHidden"])
    tx0 = st["thumbX"]
    page.click('.ms-opt[data-mode="aesthetic"]'); page.wait_for_timeout(400)
    tx1 = page.evaluate("document.querySelector('.ms-thumb').getBoundingClientRect().x")
    check("C", "dock thumb moves between modes", abs(tx0 - tx1) > 10, f"{tx0} vs {tx1}")
    page.click('.ms-opt[data-mode="practical"]'); page.wait_for_timeout(300)
    page.reload(wait_until="load"); page.wait_for_timeout(800)
    check("C", "choice persists across reload",
          page.evaluate("document.documentElement.getAttribute('data-mode')") == "practical")
    page.goto(f"{BASE}/index.html#aesthetic", wait_until="load"); page.wait_for_timeout(600)
    check("C", "#aesthetic deep link forces aesthetic",
          page.evaluate("document.documentElement.getAttribute('data-mode')") == "aesthetic")
    page.goto(f"{BASE}/index.html#practical", wait_until="load"); page.wait_for_timeout(600)
    check("C", "#practical deep link forces practical",
          page.evaluate("document.documentElement.getAttribute('data-mode')") == "practical")
    page.goto(f"{BASE}/projects/practical-03.html", wait_until="load"); page.wait_for_timeout(600)
    t = page.evaluate("""() => ({side: document.documentElement.getAttribute('data-side'),
        mode: document.documentElement.getAttribute('data-mode'),
        title: document.title, hasDock: !!document.querySelector('.ms-opt')})""")
    check("C", "project page locks its side, no dock", t["side"] == "practical" and t["mode"] == "practical" and not t["hasDock"], json.dumps(t))
    page.goto(f"{BASE}/index.html", wait_until="load")
    foot = page.evaluate("""() => ({
        ver: (document.querySelector('.footer-version') || {}).textContent || '',
        mail: document.querySelectorAll('.site-footer a[href^="mailto:"], .footer-contact').length,
        ig: document.querySelectorAll('.footer-social a[href*="instagram.com"]').length,
        note: (document.querySelector('.footer-note') || {}).textContent || ''})""")
    check("C", "footer version stamp", bool(re.match(r"^v\d+\.\d+\.\d+$", foot["ver"].strip())), foot["ver"])
    check("C", "footer carries no contact email (owner direction)", foot["mail"] == 0, str(foot["mail"]))
    check("C", "footer instagram link", foot["ig"] == 1)
    check("C", "no-tracker claim present", "no trackers" in foot["note"], foot["note"])
    # changelog popover: opens from the stamp; hides on outside tap, page
    # scroll and Escape (the three dismissals the spec names)
    page.evaluate("document.querySelector('.site-footer').scrollIntoView()")
    page.wait_for_timeout(300)
    page.click(".version-toggle"); page.wait_for_timeout(300)
    check("C", "changelog popover opens from stamp",
          page.evaluate("() => !document.getElementById('changelog-pop').hidden"
                        " && document.querySelector('.version-toggle')"
                        ".getAttribute('aria-expanded') === 'true'"))
    # the window carries the whole history, worded in CHANGELOG-SITE.md -
    # one section per version, so the count must match the source file
    n_src = len(re.findall(r"^## v\d", open(os.path.join(ROOT, "CHANGELOG-SITE.md"),
                                             encoding="utf-8").read(), re.M))
    n_pop = page.evaluate("() => document.querySelectorAll('#changelog-pop .changelog-entry').length")
    check("C", "popover lists every version in the source changelog", n_pop == n_src, f"{n_pop} vs {n_src}")
    page.click(".footer-note")
    check("C", "popover hides on outside tap", wait_pop_hidden(page))
    page.click(".version-toggle"); page.wait_for_timeout(300)
    page.mouse.wheel(0, -240)
    check("C", "popover hides on page scroll", wait_pop_hidden(page))
    page.click(".version-toggle"); page.wait_for_timeout(300)
    page.keyboard.press("Escape")
    check("C", "popover hides on Escape", wait_pop_hidden(page))
    # a mode switch is not an outside tap: the window stays open (and re-themes)
    page.click(".version-toggle"); page.wait_for_timeout(300)
    page.click('.ms-opt[data-mode="practical"]'); page.wait_for_timeout(500)
    check("C", "popover survives a mode switch",
          page.evaluate("() => !document.getElementById('changelog-pop').hidden"
                        " && document.querySelector('.version-toggle')"
                        ".getAttribute('aria-expanded') === 'true'"))
    # a device reshaping around an open window (rotation / URL bar /
    # split-screen) re-anchors it; it must stay fully inside the viewport
    page.set_viewport_size({"width": 340, "height": 620}); page.wait_for_timeout(400)
    check("C", "popover re-anchors inside a resized viewport",
          page.evaluate("""() => { const p = document.getElementById('changelog-pop');
              if (p.hidden) return false; const r = p.getBoundingClientRect();
              return r.left >= 0 && r.top >= 0
                  && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1; }"""))
    page.set_viewport_size({"width": 1440, "height": 900}); page.wait_for_timeout(300)
    page.keyboard.press("Escape"); page.wait_for_timeout(250)
    ctx.close()

# ---------- D: carousel ----------
def carousel(browser):
    ctx, page, errs, _ = new_page(browser, w=390, h=844)
    page.goto(f"{BASE}/index.html", wait_until="load"); page.wait_for_timeout(1500)
    n = page.evaluate("document.querySelector('.grid').children.length")
    check("D", "narrow: 3 originals + 3 clones per grid", n == 6, str(n))
    scrollable = page.evaluate("() => {const g=document.querySelector('.grid'); return g.scrollWidth > g.clientWidth;}")
    check("D", "narrow: grid is a scrollable carousel", scrollable)
    wrap = page.evaluate("""() => {const g=document.querySelector('.grid');
        const c=g.children[3]; return c ? c.offsetLeft - g.children[0].offsetLeft : 0;}""")
    page.evaluate("document.querySelector('.grid').scrollTo({left: 5000, behavior:'auto'})")
    page.wait_for_timeout(300)
    sl = page.evaluate("document.querySelector('.grid').scrollLeft")
    check("D", "narrow: scroll wraps by exactly one set (loop)", wrap > 0 and sl < wrap, f"wrapW={wrap} scrollLeft={sl}")
    page.click('.ms-opt[data-mode="practical"]'); page.wait_for_timeout(600)
    healed = page.evaluate("""async () => {const g=document.querySelector('.showcase--practical .grid');
        g.scrollTo({left: 9000, behavior:'auto'});
        await new Promise(r=>setTimeout(r,300));
        const c=g.children[5]; const wrap=c.offsetLeft-g.children[0].offsetLeft;
        return {sl:g.scrollLeft, wrap};}""")
    check("D", "hidden side self-heals measurement on first scroll", healed["wrap"] > 0 and healed["sl"] < healed["wrap"], json.dumps(healed))
    page.click('.ms-opt[data-mode="aesthetic"]'); page.wait_for_timeout(500)
    page.evaluate("document.querySelector('.showcase--aesthetic .grid').scrollTo({left:0,behavior:'auto'})")
    page.wait_for_timeout(200)
    page.evaluate("document.querySelector('.showcase--aesthetic .grid').scrollIntoView({block:'center'})")
    page.wait_for_timeout(300)
    box = page.evaluate("""() => {const g=document.querySelector('.showcase--aesthetic .grid');
        const r=g.getBoundingClientRect(); return {x:r.x+r.width/2, y:r.y+r.height/2};}""")
    sl0 = page.evaluate("document.querySelector('.showcase--aesthetic .grid').scrollLeft")
    page.mouse.move(box["x"], box["y"]); page.mouse.down()
    # drag past one full tile (240px col + 20px gap) so scroll-snap:mandatory
    # settles on the next snap point rather than bouncing back to zero
    for i in range(1, 25): page.mouse.move(box["x"] - i * 14, box["y"])
    page.mouse.up(); page.wait_for_timeout(600)
    sl1 = page.evaluate("document.querySelector('.showcase--aesthetic .grid').scrollLeft")
    check("D", "mouse drag scrolls the carousel (settles on a snap point)", sl1 >= 200, f"{sl0} -> {sl1}")
    before = page.url
    page.mouse.click(box["x"], box["y"])
    page.wait_for_timeout(600)
    check("D", "click after drag does not navigate", page.url == before, f"{before} -> {page.url}")
    ctx.close()
    ctx, page, _, _ = new_page(browser, w=1440, h=900)
    page.goto(f"{BASE}/index.html", wait_until="load"); page.wait_for_timeout(1000)
    wide = page.evaluate("""() => {const g=document.querySelector('.grid');
        const clones=[...g.querySelectorAll('.is-clone')];
        return {scrollable: g.scrollWidth > g.clientWidth + 2,
                clonesHidden: clones.every(c => c.offsetParent === null)};}""")
    check("D", "wide: tile row fits, clones hidden, no scroll", not wide["scrollable"] and wide["clonesHidden"], json.dumps(wide))
    ctx.close()

# ---------- E: transition ----------
def transition(browser):
    ctx, page, errs, _ = new_page(browser)
    page.goto(f"{BASE}/index.html", wait_until="load"); page.wait_for_timeout(1500)
    tile = page.locator('.showcase--aesthetic .card-link').first
    tile.scroll_into_view_if_needed(); page.wait_for_timeout(300)
    t0 = time.time()
    tile.click()
    mid = page.evaluate("""() => ({veil: document.documentElement.className,
        exit: document.body.classList.contains('page-exit'),
        veilVisible: getComputedStyle(document.querySelector('.veil')).visibility})""")
    check("E", "veil classes engage on click", "veil-exit" in mid["veil"] and mid["exit"], mid["veil"])
    page.wait_for_timeout(300)
    painted = page.evaluate("""() => {const v=document.querySelector('.veil');
        const cs=getComputedStyle(v);
        const h=document.querySelector('.site-header') || document.querySelector('main');
        return {vis: cs.visibility, op: parseFloat(cs.opacity || '0'),
                contentOp: h ? parseFloat(getComputedStyle(h).opacity || '1') : 1};}""")
    # the veil show is practical-only; the aesthetic side transitions by
    # fading the body content. Visible either way = the old "veil trapped in
    # a faded body" bug can't sneak back in.
    check("E", "transition visible during exit (veil paints or body fades)",
          (painted["vis"] == "visible" and painted["op"] > 0.05)
          or painted["contentOp"] < 0.05, json.dumps(painted))
    page.screenshot(path=os.path.join(SHOTS, "veil_mid_transition.png"))
    page.wait_for_url("**/aesthetic-01.html", timeout=6000)
    dt = time.time() - t0
    check("E", "navigation lands after ~1s veil (980ms budget)", 0.8 <= dt <= 3.0, f"{dt:.2f}s")
    # the arrival cover now holds through its measured cascade (~1.4s) before
    # lifting; wait it out before asserting the landed page is fully visible
    page.wait_for_timeout(2200)
    landed = page.evaluate("""() => ({mode: document.documentElement.getAttribute('data-mode'),
        bodyOpacity: getComputedStyle(document.body).opacity,
        ptBoot: document.documentElement.classList.contains('pt-boot'),
        h1: document.querySelector('h1') && document.querySelector('h1').textContent})""")
    check("E", "landing page fades in fully visible, side locked",
          landed["bodyOpacity"] == "1" and not landed["ptBoot"] and landed["mode"] == "aesthetic", json.dumps(landed))
    rects = page.evaluate("""() => {
        const pieces = [document.querySelector('.detail h1'),
                        document.querySelector('.detail .section-desc'),
                        document.querySelector('.detail .detail-media'),
                        ...document.querySelectorAll('.detail .detail-meta li'),
                        document.querySelector('.detail .detail-back')].filter(Boolean);
        const rects = [...document.querySelectorAll('.pt-skel-rect')];
        const match = rects.length === pieces.length && rects.every((r, i) => {
          const a = r.getBoundingClientRect(), p = pieces[i].getBoundingClientRect();
          return Math.abs(a.top - p.top) < 2 && Math.abs(a.left - p.left) < 2 &&
                 Math.abs(a.width - p.width) < 2 && Math.abs(a.height - p.height) < 2;
        });
        return {n: rects.length, match};
    }""")
    check("E", "arrival cover rects sit exactly on the info pieces",
          rects["n"] == 7 and rects["match"], json.dumps(rects))
    flag = page.evaluate("sessionStorage.getItem('fox-pt')")
    check("E", "transition flag consumed by boot.js", flag is None, str(flag))
    page.go_back(); page.wait_for_timeout(900)
    back = page.evaluate("""() => ({op: getComputedStyle(document.body).opacity,
        page: location.pathname.split('/').pop(),
        veilVis: getComputedStyle(document.querySelector('.veil')).visibility,
        mainOp: getComputedStyle(document.querySelector('main')).opacity})""")
    check("E", "back returns to a fully visible page, no stuck veil",
          back["op"] == "1" and back["mainOp"] == "1" and back["veilVis"] == "hidden", json.dumps(back))
    page.go_forward(); page.wait_for_timeout(600)
    ctx.close()
    # practical side: the full show must play, then the page loads
    ctx, page, _, _ = new_page(browser)
    page.goto(f"{BASE}/index.html", wait_until="load"); page.wait_for_timeout(1200)
    page.click('.ms-opt[data-mode="practical"]'); page.wait_for_timeout(500)
    t0 = time.time()
    # the Practical placeholders are "Coming Soon" tiles whose link text is
    # visually hidden, so the click targets the tile itself - the stretched
    # .card-link overlay still makes the whole card the click target
    page.locator('.showcase--practical .card').first.click()
    # probe mid-show: the exit is gridlines-only now (~1.1s total), so a later
    # probe would land on the next page instead
    page.wait_for_timeout(500)
    show = page.evaluate("""() => ({
        blocks: document.querySelectorAll('.pt-skel-block').length,
        veilVis: getComputedStyle(document.querySelector('.veil')).visibility})""")
    check("E", "practical exit show is gridlines only (skeleton lives on arrival)",
          show["blocks"] == 0 and show["veilVis"] == "visible", json.dumps(show))
    page.wait_for_url("**/practical-0*.html", timeout=6000)
    dt = time.time() - t0
    check("E", "practical navigation lands after the grid show (~1.1s)", 0.8 <= dt <= 3.0, f"{dt:.2f}s")
    page.wait_for_timeout(2200)
    vis = page.evaluate("""() => [...document.querySelectorAll('.detail > *')]
        .map(el => parseFloat(getComputedStyle(el).opacity))""")
    check("E", "practical landing fully visible, nothing stuck hidden",
          len(vis) >= 4 and all(o > 0.99 for o in vis), json.dumps(vis))
    prects = page.evaluate("""() => {
        const pieces = [document.querySelector('.detail h1'),
                        document.querySelector('.detail .section-desc'),
                        document.querySelector('.detail .detail-media'),
                        ...document.querySelectorAll('.detail .detail-meta li'),
                        document.querySelector('.detail .detail-back')].filter(Boolean);
        const rects = [...document.querySelectorAll('.pt-skel-rect')];
        const match = rects.length === pieces.length && rects.every((r, i) => {
          const a = r.getBoundingClientRect(), p = pieces[i].getBoundingClientRect();
          return Math.abs(a.top - p.top) < 2 && Math.abs(a.left - p.left) < 2 &&
                 Math.abs(a.width - p.width) < 2 && Math.abs(a.height - p.height) < 2;
        });
        return {n: rects.length, match};
    }""")
    check("E", "practical arrival cover rects match its info pieces",
          prects["n"] == 7 and prects["match"], json.dumps(prects))
    ctx.close()
    ctx, page, _, _ = new_page(browser, reduced=True)
    page.goto(f"{BASE}/index.html", wait_until="load"); page.wait_for_timeout(800)
    t0 = time.time()
    page.locator('.showcase--aesthetic .card-link').first.click()
    page.wait_for_url("**/aesthetic-01.html", timeout=6000)
    dt2 = time.time() - t0
    check("E", "reduced motion skips the veil dwell", dt2 < 1.5, f"{dt2:.2f}s")
    reveals = page.evaluate("document.querySelectorAll('.reveal').length")
    check("E", "reduced motion: scroll reveals not armed", reveals == 0, str(reveals))
    ctx.close()
    # return trip: the project page's back link lands on index#<section>; the
    # trip must arrive already positioned, and the cover's rectangles must sit
    # on that section's content instead of the detail-flow geometry
    ctx, page, _, _ = new_page(browser)
    # enter the project page THROUGH the transition, so the arrival cover's
    # rects exist in the veil when the return trip starts
    page.goto(f"{BASE}/index.html", wait_until="load")
    page.wait_for_timeout(1200)
    page.locator(".showcase--aesthetic .card-link").first.click()
    page.wait_for_url("**/aesthetic-01.html", timeout=6000)
    page.wait_for_timeout(2200)
    page.click(".detail-back a")
    page.wait_for_timeout(500)
    cleared = page.evaluate("""() => ({
        blocks: document.querySelectorAll('.pt-skel-block').length,
        veilVis: getComputedStyle(document.querySelector('.veil')).visibility})""")
    check("E", "return exit show is gridlines only (stale cover rects cleared)",
          cleared["blocks"] == 0 and cleared["veilVis"] == "visible", json.dumps(cleared))
    page.wait_for_url(lambda u: u.split("#")[0].endswith("/index.html"), timeout=6000)
    # the intended anchor spot: section top sits scroll-padding-top below the
    # viewport top (the sticky header's breathing room), same as a nav click
    pos = page.evaluate("""() => {
        const sec = document.getElementById('aesthetic');
        const pad = parseFloat(getComputedStyle(
            document.documentElement).scrollPaddingTop) || 0;
        return {vpTop: Math.round(sec.getBoundingClientRect().top),
                pad: Math.round(pad)};
    }""")
    check("E", "return trip lands pre-positioned at the hash section",
          abs(pos["vpTop"] - pos["pad"]) < 4, json.dumps(pos))
    page.wait_for_timeout(2200)
    rrects = page.evaluate("""() => {
        const sec = document.getElementById('aesthetic');
        const pieces = [sec.querySelector('.section-head h2'),
                        sec.querySelector('.section-desc'),
                        ...sec.querySelectorAll('.grid .card:not(.is-clone)')].filter(Boolean);
        const rects = [...document.querySelectorAll('.pt-skel-rect')];
        const match = rects.length === pieces.length && rects.every((r, i) => {
          const a = r.getBoundingClientRect(), p = pieces[i].getBoundingClientRect();
          return Math.abs(a.top - p.top) < 2 && Math.abs(a.left - p.left) < 2 &&
                 Math.abs(a.width - p.width) < 2 && Math.abs(a.height - p.height) < 2;
        });
        return {n: rects.length, match};
    }""")
    check("E", "return cover rects match the section's content",
          rrects["n"] == 5 and rrects["match"], json.dumps(rrects))
    ctx.close()

# ---------- F: a11y/keyboard ----------
def a11y(browser):
    ctx, page, _, _ = new_page(browser)
    page.goto(f"{BASE}/index.html", wait_until="load"); page.wait_for_timeout(1200)
    page.keyboard.press("Tab")
    focused = page.evaluate("document.activeElement.className + '|' + document.activeElement.getAttribute('href')")
    check("F", "first Tab hits the skip link", "skip-link" in focused, focused)
    page.keyboard.press("Enter"); page.wait_for_timeout(200)
    check("F", "skip link jumps to #main", page.evaluate("location.hash") == "#main")
    # regression: in-page anchors must NOT engage the transition (body would
    # fade to 0 and navigation would latch off for the rest of the visit)
    p_state = page.evaluate("""() => ({op: getComputedStyle(document.body).opacity,
        exit: document.body.classList.contains('page-exit')})""")
    check("F", "anchor clicks leave the page fully visible", p_state["op"] == "1" and not p_state["exit"], json.dumps(p_state))
    page.evaluate("document.querySelector('.brand').click()")  # href="#top", same document
    page.wait_for_timeout(400)
    check("F", "brand '#top' click keeps page visible", page.evaluate("getComputedStyle(document.body).opacity") == "1")
    page.evaluate("document.querySelector('.showcase--aesthetic .card-link').focus()")
    page.keyboard.press("Enter")
    page.wait_for_url("**/aesthetic-0*.html", timeout=6000)
    check("F", "Enter on focused tile navigates (with transition)", "/projects/" in page.url)
    page.goto(f"{BASE}/index.html", wait_until="load"); page.wait_for_timeout(800)
    tabbable_clones = page.evaluate("""() => [...document.querySelectorAll('.is-clone a')]
        .filter(a => a.tabIndex >= 0).length""")
    check("F", "clone carousel links removed from tab order", tabbable_clones == 0, str(tabbable_clones))
    css = open(os.path.join(SITE, "css", "style.css"), encoding="utf-8").read()
    check("F", "focus-visible styles defined", ":focus-visible" in css)
    ctx.close()

# ---------- G: perf ----------
def perf(browser):
    ctx, page, _, _ = new_page(browser, cls_probe=True)
    timings = []
    for rel in ["index.html", "projects/aesthetic-01.html"]:
        # warm-up pass: the browser's one-time cold start is absorbed at
        # launch, but a first navigation can still spike under machine load;
        # the measured pass below is a fully cached load, which is what this
        # check means to guard (the site itself, not the sandbox around it)
        page.goto(f"{BASE}/{rel}", wait_until="load")
        page.goto(f"{BASE}/{rel}", wait_until="load")
        page.wait_for_timeout(2200)
        t = page.evaluate("""() => {const n=performance.getEntriesByType('navigation')[0];
            return {dcl: Math.round(n.domContentLoadedEventEnd), load: Math.round(n.loadEventEnd)};}""")
        timings.append((rel, t))
    check("G", "pages load fast locally (DCL < 500ms)", all(t["dcl"] < 500 for _, t in timings), str(timings))
    cls = page.evaluate("window.__cls")
    check("G", "cumulative layout shift sane (<0.1)", cls < 0.1, f"CLS={cls:.4f}")
    ctx.close()

# ---------- H: touch ----------
def touch_scroll(browser):
    try:
        ctx, page, errs, _ = new_page(browser, w=390, h=844, touch=True)
        page.goto(f"{BASE}/index.html", wait_until="load"); page.wait_for_timeout(1200)
        page.evaluate("document.querySelector('.showcase--aesthetic .grid').scrollIntoView({block:'center'})")
        page.wait_for_timeout(400)
        box = page.evaluate("""() => {const r=document.querySelector('.showcase--aesthetic .grid').getBoundingClientRect();
            return {x: r.x + r.width/2, y: r.y + r.height/2};}""")
        # Real touch events (same path a finger takes): synthesizeScrollGesture
        # is unreliable against scroll-snap containers, dispatchTouchEvent is not.
        cdp = ctx.new_cdp_session(page)
        cdp.send("Input.dispatchTouchEvent", {"type": "touchStart",
            "touchPoints": [{"x": int(box["x"]) + 100, "y": int(box["y"])}]})
        for i in range(1, 11):
            cdp.send("Input.dispatchTouchEvent", {"type": "touchMove",
                "touchPoints": [{"x": int(box["x"]) + 100 - i * 40, "y": int(box["y"])}]})
            page.wait_for_timeout(16)
        cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
        page.wait_for_timeout(600)
        sl = page.evaluate("document.querySelector('.showcase--aesthetic .grid').scrollLeft")
        check("H", "touch swipe scrolls the carousel", sl > 5, f"scrollLeft={sl}")
        # touch tap on a tile still navigates (touch didn't break clicks)
        page.evaluate("document.querySelector('.showcase--aesthetic .grid').scrollTo({left:0,behavior:'auto'})")
        page.wait_for_timeout(200)
        tb = page.evaluate("""() => {const r=document.querySelector('.showcase--aesthetic .card-link').getBoundingClientRect();
            return {x: r.x + r.width/2, y: r.y + r.height/2};}""")
        cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": int(tb["x"]), "y": int(tb["y"])}]})
        cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
        page.wait_for_url("**/aesthetic-0*.html", timeout=6000)
        check("H", "touch tap on tile navigates", "/projects/" in page.url)
        ctx.close()
    except Exception as e:
        check("H", "touch swipe/tap on carousel", False, f"touch test error: {str(e)[:160]}")

def main():
    srv = start_server()
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="msedge", headless=True)
        # One-time warm-up: launching msedge headless and its FIRST navigation
        # together cost 75-850ms on this box (measured; worse under machine
        # load), regardless of the site. Absorb it here - outside every
        # section - so all checks, especially G's perf timings, start warm.
        warm = browser.new_context()
        wp = warm.new_page()
        wp.goto(f"{BASE}/index.html", wait_until="load")
        warm.close()
        static_audit()
        mode_switch(browser)
        carousel(browser)
        transition(browser)
        a11y(browser)
        perf(browser)
        touch_scroll(browser)
        browser.close()
    srv.shutdown()
    print("\n" + "=" * 60)
    fails = [r for r in results if not r[2]]
    by_section = {}
    for s, n, ok, d in results:
        by_section.setdefault(s, [0, 0])
        by_section[s][0 if ok else 1] += 1
    for s in sorted(by_section):
        p, f = by_section[s]
        print(f"  Section {s}: {p} passed, {f} failed")
    print(f"  TOTAL: {len(results) - len(fails)} passed, {len(fails)} failed")
    if fails:
        print("\nFAILURES:")
        for s, n, _, d in fails: print(f"  - [{s}] {n}: {d}")
    sys.exit(1 if fails else 0)

if __name__ == "__main__":
    main()
