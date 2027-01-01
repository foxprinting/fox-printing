# SPDX-License-Identifier: GPL-3.0-only
"""Fox Printing commission-form test - runs the real page in headless Edge.

Usage:  python tests/commission_form.py

Serves site/ with a mock POST /api/commission (records what the page sent,
answers {"ok": true}) and checks the behavior the page adds on top of the
shared machinery:
  * the dock swaps sides without a warning while the form is clean
  * a started request triggers the glass warning on switch AND on leaving;
    cancel keeps everything, confirm wipes and proceeds
  * file pickers list, validate and drop files (chips, limits, rejects)
  * the model-or-tick rule and the happy path: payload lands at the
    endpoint with the right category, the sent state replaces the forms
  * the arrival cover skeletons the form itself on a transition landing
  * "start another" restores a wiped form; beforeunload nets tab-close
"""
import os, re, sys, json, threading, functools, http.server, socketserver, tempfile

from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE = os.path.join(ROOT, "site")
PORT = 8793

POSTS = []  # every recorded submission, newest last

PNG_1PX = bytes.fromhex(
    "89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4"
    "890000000a49444154789c6300010000050001"
    "0d0a2db40000000049454e44ae426082")


def parse_multipart(body: bytes, content_type: str):
    """Minimal multipart/form-data parser: returns {name: value-or-[files]}."""
    m = re.search(r'boundary="?([^";]+)"?', content_type)
    if not m:
        return {}
    boundary = ("--" + m.group(1)).encode()
    out = {}
    for part in body.split(boundary):
        part = part.strip(b"\r\n")
        if not part or part == b"--":
            continue
        head, _, payload = part.partition(b"\r\n\r\n")
        disp = re.search(rb'name="([^"]+)"(?:;\s*filename="([^"]*)")?', head)
        if not disp:
            continue
        name = disp.group(1).decode()
        filename = disp.group(2)
        if filename is not None:
            out.setdefault(name, [])
            if isinstance(out[name], list):
                out[name].append({"filename": filename.decode(), "bytes": len(payload)})
        else:
            out[name] = payload.decode(errors="replace")
    return out


class Handler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_POST(self):
        if self.path != "/api/commission":
            self.send_error(404)
            return
        length = int(self.headers.get("Content-Length", 0))
        body = self.rfile.read(length)
        parsed = parse_multipart(body, self.headers.get("Content-Type", ""))
        parsed["_headers"] = {
            "x-fp-fetch": self.headers.get("X-FP-Fetch", ""),
            "accept": self.headers.get("Accept", ""),
        }
        POSTS.append(parsed)
        payload = b'{"ok": true}'
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)


def start_server():
    handler = functools.partial(Handler, directory=SITE)
    socketserver.TCPServer.allow_reuse_address = True
    srv = socketserver.TCPServer(("127.0.0.1", PORT), handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv


def main():
    srv = start_server()
    base = f"http://127.0.0.1:{PORT}"
    failures = []
    checks = [0]

    def check(name, ok, detail=""):
        checks[0] += 1
        status = "PASS" if ok else "FAIL"
        print(f"  [{status}] {name}" + (f"  -- {detail}" if detail and not ok else ""))
        if not ok:
            failures.append(name)

    tmp = tempfile.mkdtemp(prefix="fp-form-")
    good_png = os.path.join(tmp, "reference.png")
    with open(good_png, "wb") as f:
        f.write(PNG_1PX)
    bad_txt = os.path.join(tmp, "notes.txt")
    with open(bad_txt, "w") as f:
        f.write("not an image")
    extra_pngs = []
    for i in range(4):
        p = os.path.join(tmp, f"extra-{i}.png")
        with open(p, "wb") as f:
            f.write(PNG_1PX)
        extra_pngs.append(p)

    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="msedge", headless=True)
        ctx = browser.new_context(viewport={"width": 1440, "height": 900})
        page = ctx.new_page()
        errs = []
        page.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: errs.append(str(e)))
        dialogs = []
        page.on("dialog", lambda d: (dialogs.append(d.type), d.accept()))

        page.goto(f"{base}/commissions.html", wait_until="load")
        page.wait_for_timeout(600)

        mode = lambda: page.get_attribute("html", "data-mode")

        # --- C1: initial state ---
        check("C1 opens on the Aesthetic side with its form visible",
              mode() == "aesthetic"
              and page.is_visible("#commission-aesthetic .commission-form")
              and not page.is_visible("#commission-practical .commission-form"))
        check("C1 title stays 'Commissions' (keep-title)",
              page.title() == "Fox Printing - Commissions", page.title())
        check("C1 no console errors on load", not errs, "; ".join(errs[:3]))

        # --- C2/C3: clean switching is silent ---
        page.click('.ms-opt[data-mode="practical"]')
        page.wait_for_timeout(300)
        check("C2 clean switch: no warning, side swaps",
              page.is_hidden("#confirm-backdrop") and mode() == "practical"
              and page.is_visible("#commission-practical .commission-form"))
        check("C2 title still 'Commissions' after swap",
              page.title() == "Fox Printing - Commissions", page.title())
        page.click('.ms-opt[data-mode="aesthetic"]')
        page.wait_for_timeout(300)
        check("C3 switch back works the same", mode() == "aesthetic")

        # --- C4-C7: the wipe warning on switch ---
        page.fill("#c-a-name", "Test Fox")
        page.click('.ms-opt[data-mode="practical"]')
        page.wait_for_timeout(250)
        check("C4 dirty switch raises the warning dialog",
              page.is_visible("#confirm-backdrop")
              and "Switch" in (page.text_content("#confirm-title") or "")
              and "WARNING" in (page.text_content("#confirm-desc") or "")
              and "Aesthetic" in (page.text_content("#confirm-desc") or ""))
        page.click("#confirm-cancel")
        page.wait_for_timeout(200)
        check("C5 cancel keeps the side and the typing",
              page.is_hidden("#confirm-backdrop") and mode() == "aesthetic"
              and page.input_value("#c-a-name") == "Test Fox")
        page.click('.ms-opt[data-mode="practical"]')
        page.wait_for_timeout(200)
        page.keyboard.press("Escape")
        page.wait_for_timeout(200)
        check("C6 Escape cancels the warning",
              page.is_hidden("#confirm-backdrop") and mode() == "aesthetic")
        page.click('.ms-opt[data-mode="practical"]')
        page.wait_for_timeout(200)
        page.click("#confirm-ok")
        page.wait_for_timeout(400)
        check("C7 confirm swaps side and wipes the form",
              page.is_hidden("#confirm-backdrop") and mode() == "practical"
              and page.input_value("#c-a-name") == ""
              and page.is_visible("#commission-practical .commission-form"))

        # --- C8-C10: file pickers ---
        page.set_input_files("#c-p-refs", good_png)
        page.wait_for_timeout(150)
        chips = page.query_selector_all("#commission-practical .file-chip")
        check("C8 chosen image renders as a chip",
              len(chips) == 1 and "reference.png" in (chips[0].text_content() if chips else ""),
              f"{len(chips)} chips")
        page.click("#commission-practical .file-remove")
        page.wait_for_timeout(150)
        check("C8 chip remove empties the picker",
              len(page.query_selector_all("#commission-practical .file-chip")) == 0)
        page.set_input_files("#c-p-refs", bad_txt)
        page.wait_for_timeout(150)
        msg = page.text_content("#commission-practical .file-msg") or ""
        check("C9 non-image is rejected with a message",
              "not an image" in msg.lower()
              and len(page.query_selector_all("#commission-practical .file-chip")) == 0, msg)
        page.set_input_files("#c-p-refs", [good_png] + extra_pngs)
        page.wait_for_timeout(150)
        msg = page.text_content("#commission-practical .file-msg") or ""
        kept = len(page.query_selector_all("#commission-practical .file-chip"))
        check("C10 over the limit keeps 4 and says why",
              kept == 4 and "too many" in msg.lower(), f"kept={kept} msg={msg!r}")
        page.click("#commission-practical .file-remove >> nth=0")
        page.wait_for_timeout(100)

        # --- C11: the model-or-tick rule ---
        page.fill("#c-p-name", "Model Fox")
        page.fill("#c-p-email", "model@example.com")
        page.fill("#c-p-desc", "A bracket that holds a shelf.")
        page.click("#commission-practical button[type=submit]")
        page.wait_for_timeout(250)
        msg = page.text_content("#commission-practical .form-msg") or ""
        check("C11 no model and no tick is caught before sending",
              "model it for me" in msg.lower() and len(POSTS) == 0, msg)

        # --- C12: empty required fields never reach the endpoint ---
        # The C7 confirm switch persisted "practical" to localStorage, so a
        # fresh load would open the Practical side; clear it to test the
        # Aesthetic form from the default state.
        page.goto(f"{base}/commissions.html", wait_until="load")
        page.evaluate("localStorage.clear()")
        page.reload(wait_until="load")
        page.wait_for_timeout(400)
        check("C12 fresh load opens on the default Aesthetic side",
              mode() == "aesthetic" and page.is_visible("#commission-aesthetic .commission-form"))
        page.click("#commission-aesthetic button[type=submit]")
        page.wait_for_timeout(250)
        check("C12 empty submit is stopped by native validation",
              len(POSTS) == 0 and page.url.endswith("commissions.html"))

        # --- C13: the happy path ---
        page.fill("#c-a-name", "Ava Aesthetic")
        page.fill("#c-a-email", "ava@example.com")
        page.fill("#c-a-desc", "A multicolor cosplay bust, roughly 30 cm tall, for a con in March.")
        page.fill("#c-a-notes", "Happy with PETG if PLA runs short.")
        page.fill("#c-a-budget", "200")
        page.check("#c-a-modelhelp")
        page.set_input_files("#c-a-refs", good_png)
        page.wait_for_timeout(150)
        page.click("#commission-aesthetic button[type=submit]")
        page.wait_for_timeout(600)
        sent = POSTS[-1] if POSTS else {}
        check("C13 submission reaches the endpoint with the right category",
              len(POSTS) == 1 and sent.get("category") == "aesthetic"
              and sent.get("name") == "Ava Aesthetic"
              and sent.get("email") == "ava@example.com"
              and sent.get("budget") == "200" and sent.get("model_for_me") == "1",
              json.dumps({k: v for k, v in sent.items() if k != "_headers"})[:200])
        check("C13 reference image travels with the payload",
              any(f.get("filename") == "reference.png" for f in sent.get("references", [])),
              str(sent.get("references")))
        check("C13 sent state replaces the forms",
              page.is_visible("#form-done")
              and page.is_hidden("#commission-aesthetic")
              and "ava@example.com" in (page.text_content("#done-msg") or ""))
        check("C13 fetch marker set (JSON negotiation)",
              sent.get("_headers", {}).get("x-fp-fetch") == "1")

        # --- C14: start another ---
        page.click("#done-again")
        page.wait_for_timeout(400)
        check("C14 start-another restores a wiped form",
              page.is_hidden("#form-done")
              and page.is_visible("#commission-aesthetic .commission-form")
              and page.input_value("#c-a-name") == "")

        # --- C15/C16: the leave warning ---
        page.fill("#c-a-name", "Leaving Fox")
        page.click('.site-nav .nav-cta')
        page.wait_for_timeout(250)
        check("C15 leaving with a started request raises the warning",
              page.is_visible("#confirm-backdrop")
              and "Leave" in (page.text_content("#confirm-title") or ""))
        page.click("#confirm-cancel")
        page.wait_for_timeout(200)
        check("C15 cancel keeps you on the page with the typing",
              page.url.endswith("commissions.html")
              and page.input_value("#c-a-name") == "Leaving Fox")
        page.click('.site-nav .nav-cta')
        page.wait_for_timeout(250)
        page.click("#confirm-ok")
        try:
            page.wait_for_url("**/index.html", timeout=6000)
            check("C16 confirm leaves for the portfolio", True)
        except Exception as e:
            check("C16 confirm leaves for the portfolio", False, str(e)[:120])

        # --- C17: beforeunload nets reload/tab-close ---
        page.goto(f"{base}/commissions.html", wait_until="load")
        page.wait_for_timeout(400)
        page.fill("#c-a-name", "Reload Fox")
        dialogs.clear()
        page.reload(wait_until="load")
        page.wait_for_timeout(300)
        check("C17 reload with a dirty form triggers the browser prompt",
              "beforeunload" in dialogs, str(dialogs))

        # --- C18: honeypot is hidden from people ---
        hp = page.query_selector('input[name="company"]')
        check("C18 honeypot present and not visible",
              hp is not None and not hp.is_visible()
              and page.eval_on_selector('input[name="company"]',
                                        "el => !!el.closest('[aria-hidden=\"true\"]')"))

        # --- C18b: the arrival cover boxes the form page (v0.7.2 design) ---
        # The cover draws three blocks - title, blurb, and the form's content
        # box as one rectangle - so the check is: exactly three rectangles,
        # every form piece inside one of them, and one rectangle sitting on the
        # form's own box (which is what covers the fields and the accent line).
        # boot.js only builds the cover when the fox-pt sessionStorage flag is
        # set (main.js leaves it behind on a page-transition exit), so plant it
        # and reload to replay the arrival.
        page.evaluate("sessionStorage.setItem('fox-pt', '1')")
        page.reload(wait_until="load")
        page.wait_for_selector(".pt-skel-rect", timeout=4000)
        cov = page.evaluate("""() => {
            const act = document.querySelector('.showcase--' + document.documentElement.getAttribute('data-mode'));
            /* Rect boxes are read from the inline coords boot.js measured, not
               from getBoundingClientRect(): the rectangles are mid scale(.98) ->
               scale(1) outline animation when this runs, so their live boxes read
               ~2% small and would never line up with the pieces they cover. */
            const rects = [...document.querySelectorAll('.pt-skel-rect')].map(r => ({
                top: parseFloat(r.style.top), left: parseFloat(r.style.left),
                width: parseFloat(r.style.width), height: parseFloat(r.style.height)
            }));
            const pieces = [act.querySelector('.section-head h2'), act.querySelector('.section-desc'),
                            ...act.querySelectorAll('.commission-form > .field, .commission-form > .form-actions')];
            const hits = pieces.filter(p => {
                const b = p.getBoundingClientRect();
                return rects.some(r => r.left < b.right && r.left + r.width > b.left
                                    && r.top < b.bottom && r.top + r.height > b.top);
            }).length;
            const form = act.querySelector('.commission-form').getBoundingClientRect();
            const formBoxed = rects.some(r => Math.abs(r.top - form.top) < 1.5
                                            && Math.abs(r.left - form.left) < 1.5
                                            && Math.abs(r.height - form.height) < 1.5);
            return { rects: rects.length, pieces: pieces.length, hits: hits, formBoxed: formBoxed };
        }""")
        check("C18b the arrival cover boxes title, blurb and the form as one block",
              cov["rects"] == 3 and cov["hits"] == cov["pieces"] and cov["formBoxed"],
              json.dumps(cov))
        page.wait_for_timeout(2600)  # let the cover lift before the next check
        check("C18b the cover lifts and the form stays interactive",
              page.evaluate("!document.documentElement.classList.contains('pt-boot')")
              and page.is_visible("#commission-aesthetic .commission-form"))

        # --- C19: mobile layout with the dialog open ---
        mob = browser.new_page(viewport={"width": 390, "height": 844})
        mob.goto(f"{base}/commissions.html", wait_until="load")
        mob.wait_for_timeout(500)
        mob.fill("#c-a-name", "Phone Fox")
        mob.click('.ms-opt[data-mode="practical"]')
        mob.wait_for_timeout(300)
        overflow = mob.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
        check("C19 no horizontal overflow on a phone with the dialog open",
              mob.is_visible("#confirm-backdrop") and overflow <= 0, f"overflow={overflow}px")
        mob.close()

        # --- C20: console clean across the whole run ---
        check("C20 no console errors during the run", not errs, "; ".join(errs[:3]))

        browser.close()

    srv.shutdown()
    print(f"\n{checks[0] - len(failures)}/{checks[0]} checks passed")
    if failures:
        print("FAILED:", "; ".join(failures))
        sys.exit(1)
    print("commission_form: all good")


if __name__ == "__main__":
    main()
