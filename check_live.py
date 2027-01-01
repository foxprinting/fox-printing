# SPDX-License-Identifier: GPL-3.0-only
"""Live-deployment verification for the Cloudflare Workers host.
Tracked because PUBLISHING.md's verify step calls it; not part of the
repo test suites (those serve site/ locally, host-agnostic).

Usage: python check_live.py [base_url]
  default: https://foxprinting.xyz
  (override with arg or SITE_BASE env; the old workers.dev default is gone -
  workers_dev is false in wrangler.jsonc now)
"""
import os, sys, urllib.request, urllib.error

BASE = (sys.argv[1] if len(sys.argv) > 1
        else os.environ.get("SITE_BASE",
            "https://foxprinting.xyz")).rstrip("/")

CHECKS = [
    ("/", 200, "homepage", "Fox Printing"),
    ("/sitemap.xml", 200, "sitemap served", "foxprinting.xyz"),
    ("/css/style.css", 200, "stylesheet", None),
    ("/js/main.js", 200, "script", None),
    ("/projects/aesthetic-01.html", 200, "project detail page", None),
    ("/assets/img/logo-500.png", 200, "hero image", None),
    ("/definitely-not-a-real-page-xyz", 404, "custom 404 page", None),
    ("/README.md", 404, "README.md NOT served", None),
    ("/SECURITY.md", 404, "SECURITY.md NOT served", None),
    ("/_headers", 404, "_headers NOT served", None),
    ("/.htaccess", 404, ".htaccess NOT served", None),
    ("/tools/build_dist.py", 404, "build script NOT served", None),
    ("/tests/smoke_test.py", 404, "test suite NOT served", None),
]

# Cloudflare answers the default Python-urllib User-Agent on this zone with
# HTTP 403 / error 1010 ("banned based on your browser signature"), while
# real browsers and other clients pass. Send a plain browser UA so this
# checker behaves like a visitor.
UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36")

fails = 0
for path, expect, label, contains in CHECKS:
    url = BASE + path
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    try:
        r = urllib.request.urlopen(req, timeout=15)
        status, body = r.status, r.read(8000).decode("utf-8", "replace")
    except urllib.error.HTTPError as e:
        status, body = e.code, e.read(8000).decode("utf-8", "replace")
    except Exception as e:
        print(f"  [FAIL] {label}: {type(e).__name__}: {e}")
        fails += 1
        continue
    ok = status == expect
    extra = ""
    if contains:
        found = contains in body
        extra = " +content OK" if found else " +CONTENT MISMATCH!"
        ok = ok and found
    print(f"  [{'PASS' if ok else 'FAIL'}] {label}: status={status} (expected {expect}){extra}")
    if not ok:
        fails += 1

print()
print("ALL LIVE CHECKS PASSED" if fails == 0 else f"{fails} CHECK(S) FAILED")
