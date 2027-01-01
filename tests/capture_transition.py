#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-only
"""Capture the page-to-page transition frame-by-frame as a contact sheet.

Usage: python tests/capture_transition.py [out_prefix]
Records the real click -> veil -> landing sequence for both sides and writes
tests/shots/<prefix>_{aesthetic,practical}.png contact sheets (frames labeled
with elapsed ms since the click).
"""
import os, io, sys, time, threading, functools, http.server, socketserver
from playwright.sync_api import sync_playwright
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE = os.path.join(ROOT, "site")
SHOTS = os.path.join(ROOT, "tests", "shots")
os.makedirs(SHOTS, exist_ok=True)
PORT = 8799

def start_server():
    class H(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    socketserver.TCPServer.allow_reuse_address = True
    srv = socketserver.ThreadingTCPServer(("127.0.0.1", PORT), functools.partial(H, directory=SITE))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv

def capture_side(browser, side, prefix, duration_ms=2600):
    ctx = browser.new_context(viewport={"width": 1280, "height": 800})
    page = ctx.new_page()
    page.goto(f"http://127.0.0.1:{PORT}/index.html", wait_until="load")
    page.wait_for_timeout(1800)
    if side == "practical":
        page.click('.ms-opt[data-mode="practical"]')
        page.wait_for_timeout(700)
    tile_sel = f'.showcase--{side} .card-link'
    frames = []
    page.evaluate("document.querySelector('" + tile_sel + "').scrollIntoView({block:'center'})")
    page.wait_for_timeout(400)
    page.screenshot()  # warm up the capture pipeline so frame 0 isn't 500ms late
    page.evaluate("document.querySelector('" + tile_sel + "').click()")  # synchronous: t0 == the click
    t0 = time.time()
    while (time.time() - t0) * 1000 < duration_ms:
        try:
            buf = page.screenshot()
            img = Image.open(io.BytesIO(buf)).convert("RGB")
            frames.append((int((time.time() - t0) * 1000), img))
        except Exception:
            pass  # navigation can momentarily reject screenshots
        time.sleep(0.03)
    ctx.close()
    cols = 6
    tw = 300
    thumbs = []
    for ms, img in frames:
        r = img.resize((tw, int(img.height * tw / img.width)))
        d = ImageDraw.Draw(r)
        d.rectangle([0, 0, 74, 20], fill="black")
        d.text((4, 4), f"{ms}ms", fill="yellow")
        thumbs.append(r)
    th = thumbs[0].height if thumbs else 100
    rows = (len(thumbs) + cols - 1) // cols
    pad = 4
    sheet = Image.new("RGB", (cols * (tw + pad), rows * (th + pad + 14)), (24, 24, 28))
    for i, t in enumerate(thumbs):
        x = (i % cols) * (tw + pad) + pad
        y = (i // cols) * (th + pad + 14) + pad
        sheet.paste(t, (x, y))
    out = os.path.join(SHOTS, f"{prefix}_{side}.png")
    sheet.save(out)
    print(f"{side}: {len(frames)} frames -> {out}")

def main():
    prefix = sys.argv[1] if len(sys.argv) > 1 else "transition"
    srv = start_server()
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="msedge", headless=True)
        capture_side(browser, "aesthetic", prefix)
        capture_side(browser, "practical", prefix, duration_ms=4200)
        browser.close()
    srv.shutdown()

if __name__ == "__main__":
    main()
