# SPDX-License-Identifier: GPL-3.0-only
"""D7 restore drill: unzip the newest local backup, serve its site/, and
prove the round-trip is exact.

Nothing here touches the working tree or the live site: the archive is
extracted to a system temp directory, served on a loopback port, and every
page is compared byte-for-byte against the copy on disk. A mismatch means the
backup is not restorable; a clean run means it is.

Usage: python tests/restore_drill.py [backup.zip]
"""
import os, sys, io, shutil, tempfile, threading, functools, http.server, socketserver, hashlib, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BACKUPS = os.path.join(ROOT, "backups")
PORT = 8821

if len(sys.argv) > 1:
    zip_path = sys.argv[1]
else:
    zips = sorted(f for f in os.listdir(BACKUPS) if f.endswith(".zip"))
    if not zips:
        sys.exit("restore_drill: no backups/*.zip found")
    zip_path = os.path.join(BACKUPS, zips[-1])
print("drilling:", os.path.basename(zip_path))

tmp = tempfile.mkdtemp(prefix="fox-restore-")
try:
    import zipfile
    with zipfile.ZipFile(zip_path) as z:
        bad = z.testzip()
        if bad:
            sys.exit(f"restore_drill: corrupt member {bad}")
        z.extractall(tmp)

    site = os.path.join(tmp, "site")
    if not os.path.isdir(site):
        sys.exit("restore_drill: archive has no site/ - not restorable")

    class H(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    socketserver.TCPServer.allow_reuse_address = True
    srv = socketserver.ThreadingTCPServer(("127.0.0.1", PORT), functools.partial(H, directory=site))
    threading.Thread(target=srv.serve_forever, daemon=True).start()

    base = f"http://127.0.0.1:{PORT}"
    fails = []

    # 1. every HTML page in the restored copy serves, and matches the working tree byte-for-byte
    live_site = os.path.join(ROOT, "site")
    served = 0
    for dirpath, _dirnames, filenames in os.walk(site):
        for fn in filenames:
            if not fn.endswith(".html"):
                continue
            full = os.path.join(dirpath, fn)
            rel = os.path.relpath(full, site).replace(os.sep, "/")
            url = base + "/" + urllib.parse.quote(rel)
            try:
                got = urllib.request.urlopen(url, timeout=20).read()
            except Exception as e:
                fails.append(f"{rel}: not served ({e})")
                continue
            served += 1
            disk = os.path.join(live_site, rel)
            if os.path.exists(disk):
                want = open(disk, "rb").read()
                if hashlib.sha256(got).hexdigest() != hashlib.sha256(want).hexdigest():
                    fails.append(f"{rel}: restored copy differs from the working tree")
            else:
                fails.append(f"{rel}: in the archive but not in site/ (stale backup?)")
    print(f"served + byte-compared {served} HTML pages")

    # 2. the essentials a restore needs are all present
    for need in ["index.html", "commissions.html", "css/style.css", "js/boot.js",
                 "js/main.js", "js/commissions.js", "sitemap.xml", "_headers"]:
        if not os.path.exists(os.path.join(site, need)):
            fails.append(f"missing from the restored copy: site/{need}")

    # 3. the restored stylesheet still carries the newest fixes (a backup older
    #    than a fix would silently "restore" the bug back)
    css = open(os.path.join(site, "css", "style.css"), encoding="utf-8").read()
    for marker, label in [(".hero .lede { text-align: left; }", "hero left-align"),
                          ("overflow: hidden;", "accent-line clip")]:
        if marker not in css:
            fails.append(f"restored CSS is missing the {label} rule - backup predates it")

    # 4. the retired stub pages must be gone from both sides
    for gone in ["projects/aesthetic-04.html", "projects/aesthetic-05.html",
                 "projects/practical-04.html", "projects/practical-05.html"]:
        if os.path.exists(os.path.join(site, gone)):
            fails.append(f"{gone} still in the archive (slot cut not captured)")

    srv.shutdown()
finally:
    shutil.rmtree(tmp, ignore_errors=True)

if fails:
    print(f"\n{len(fails)} FAILURES:")
    for f in fails:
        print("  [FAIL]", f)
    sys.exit(1)
print("\nrestore drill: ALL CHECKS PASSED - the archive is restorable and current")
