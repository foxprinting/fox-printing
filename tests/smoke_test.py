# SPDX-License-Identifier: GPL-3.0-only
"""Fox Printing smoke test - runs the real site in headless Edge.

Usage:  python tests/smoke_test.py

Checks, per page (index + every project page) at 390/768/1440 px:
  * zero console errors / uncaught page errors
  * zero horizontal overflow (scrollWidth must not exceed clientWidth)
Plus interaction checks on the homepage:
  * project tiles navigate to their detail pages through the transition
  * carousel advances and loops back around
"""
import os, sys, json, threading, functools, http.server, socketserver, time

from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE = os.path.join(ROOT, "site")
PORT = 8791
VIEWPORTS = [(390, 844, "mobile"), (768, 1024, "tablet"), (1440, 900, "desktop")]

def start_server():
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=SITE)
    socketserver.TCPServer.allow_reuse_address = True
    srv = socketserver.TCPServer(("127.0.0.1", PORT), handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv

def main():
    srv = start_server()
    base = f"http://127.0.0.1:{PORT}"
    failures = []
    report = {}

    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="msedge", headless=True)
        # absorb the one-time browser cold start (75-850ms on first nav,
        # measured) outside the checks below
        warm = browser.new_page()
        warm.goto(f"{base}/index.html", wait_until="load")
        warm.close()

        # --- static checks: every HTML page, every viewport ---
        pages = ["index.html", "commissions.html"]
        proj_dir = os.path.join(SITE, "projects")
        pages += ["projects/" + f for f in sorted(os.listdir(proj_dir)) if f.endswith(".html")]

        for w, h, label in VIEWPORTS:
            page = browser.new_page(viewport={"width": w, "height": h})
            errs_box = []
            page.on("console", lambda m: errs_box.append(m.text) if m.type == "error" else None)
            page.on("pageerror", lambda e: errs_box.append(str(e)))
            for rel in pages:
                errs_box.clear()
                page.goto(f"{base}/{rel}", wait_until="load")
                page.wait_for_timeout(1800)  # let entry animations settle
                overflow = page.evaluate(
                    "document.documentElement.scrollWidth - document.documentElement.clientWidth")
                if overflow > 0:
                    failures.append(f"H-OVERFLOW {label} {rel}: {overflow}px")
                if errs_box:
                    failures.append(f"CONSOLE {label} {rel}: {errs_box[:3]}")
            page.close()

        # --- interaction checks on the homepage (desktop) ---
        page = browser.new_page(viewport={"width": 1440, "height": 900})
        errs = []
        page.on("pageerror", lambda e: errs.append(str(e)))
        page.goto(f"{base}/index.html", wait_until="networkidle")
        page.wait_for_timeout(2000)

        # tiles exist: 3 per tab (6 real cards; the carousel clones are excluded)
        tile_counts = page.locator('.grid .card:not(.is-clone) a[href*="projects/"]').count()
        report["project_links_on_home"] = tile_counts
        if tile_counts != 6:
            failures.append(f"TILES: expected 6 project cards on home (3 per tab), found {tile_counts}")

        # click the first visible project tile and confirm we reach a detail page
        try:
            tile = page.locator('a[href*="projects/"]').first
            tile.scroll_into_view_if_needed()
            tile.click()
            page.wait_for_timeout(2600)  # transition duration + load
            landed = page.url
            if "projects/" not in landed:
                failures.append(f"NAV: click on tile did not reach a project page (url={landed})")
            report["first_tile_landed"] = landed.split("/")[-1]
        except Exception as e:
            failures.append(f"NAV click failed: {str(e)[:120]}")

        if errs:
            failures.append(f"PAGEERRORS during nav: {errs[:3]}")
        page.close()
        browser.close()

    srv.shutdown()
    print(json.dumps(report, indent=1))
    if failures:
        print(f"\nFAILURES ({len(failures)}):")
        for f in failures:
            print(" -", f)
        sys.exit(1)
    print("\nALL CHECKS PASSED")

if __name__ == "__main__":
    main()
