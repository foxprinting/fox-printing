# Publishing runbook - Cloudflare Workers

How the Fox Printing site gets from this repo to the internet. Written so
anyone (human or model) can publish, verify and roll back without guesswork.

**Host:** Cloudflare Workers (static assets, Workers Builds) | **Repo:**
`github.com/foxprinting/fox-printing` | **Production branch:** `main` |
**Staging:** branch preview URLs (the workers.dev subdomain is retired -
`workers_dev: false` in wrangler.jsonc) |
**Preview URLs:** `*-fox-printing.business-foxprinting.workers.dev` (behind
Zero Trust Access) | **Canonical domain:** `https://foxprinting.xyz`
(connected at publish time - see "Custom domain" below).

GitHub Pages was the previous host and is retired (Actions workflow removed,
site unpublished, Dec 2026). Cloudflare Pages was the first Cloudflare plan;
the account was instead set up on **Workers static assets**, which is
Cloudflare's current recommended path for static sites (they publish a
Pages->Workers migration guide). Nothing in this repo publishes to GitHub
anymore except this document's subject.

---

## How publishing works

- Push to `main` -> Workers Builds runs the build command, then
  `npx wrangler deploy`, and the **production** Worker updates automatically.
- Push to any other branch -> a **preview build** runs instead
  (`npx wrangler preview`) with its own URL of the form
  `*-fox-printing.business-foxprinting.workers.dev`, protected by Zero Trust
  Access. Use these to review changes before merging.
- Every Worker version is kept. **Rollback** is one click: Worker ->
  **Deployments** -> next to a known-good version -> **Rollback to this
  version**. It is instant and does not rewrite git history - follow up by
  reverting the bad commit in git so the next deploy doesn't reintroduce it.
- No secrets or tokens live in this repo; Workers Builds authenticates with
  a Cloudflare-managed build token.

## How the deploy is wired (configured Dec 2026 - do not re-create)

The Worker lives in **Workers & Pages -> `fox-printing`**: a Worker whose
entire job is serving static assets from `dist/`.

- **Settings -> Build** (the Workers Builds CI config):
  - Build command: `python3 tools/build_dist.py`
  - Deploy command: `npx wrangler deploy` (the default - keep it flag-free)
  - Preview command: default (`npx wrangler preview`)
  - Root directory: `/`
- **`wrangler.jsonc` in the repo root** is the source of truth for the
  Worker's *runtime* config: `name` (`fox-printing` - never change it; it
  identifies the Worker), `assets.directory = ./dist`,
  `assets.not_found_handling = "404-page"` (Workers does not auto-detect the
  custom 404 the way Pages did), `html_handling`, `workers_dev = false`
  (workers.dev retired; branch preview URLs still work).
  Changing deploy behavior = editing this file and pushing. Never add
  `--assets`/`--name` flags to the deploy command: CLI flags override the
  config file field-by-field and would silently fork the two sources.

The build image includes Python 3.13 and `tools/build_dist.py` uses only
the standard library, so no package installs are needed.

**Verify any deploy:**
- The apex URL (`https://foxprinting.xyz`) serves the site.
- Response headers include `Content-Security-Policy` and `X-Frame-Options`
  (proof that `_headers` is being applied - check via browser DevTools ->
  Network -> any response -> Response Headers).
- A bogus URL (e.g. `/nope`) serves the custom 404 page **with HTTP 404**.
- Internal files are not served: `/README.md`, `/SECURITY.md`,
  `/.htaccess`, `/tools/build_dist.py`, `/site/index.html`, `/_headers`
  all return 404.
- Scripted clients must send a browser User-Agent: Cloudflare answers the
  default `Python-urllib` signature with HTTP 403 (error 1010, browser-
  signature ban). `check_live.py` does this for you; real browsers and
  verified search crawlers are unaffected.

## Commission endpoint & Email Sending - live since v0.7.2

Since the commissions page landed, a push deploys **script + assets**: the
repo's only Worker script (`worker/index.js`) handles `POST /api/commission`
and nothing else - `wrangler.jsonc` sets `assets.run_worker_first` to that
one path, so every other request is still served from `dist/` without
invoking the script (no latency, no per-request billing for the site).
The script itself is deployed as the Worker's code, not published as an
asset; only `dist/` contents are ever served.

The endpoint emails each request to the owner through **Cloudflare Email
Sending** (`send_email` binding, no third party, no keys in the repo - the
addresses are `COMMISSION_TO` / `COMMISSION_FROM` vars in `wrangler.jsonc`).
Both account-level prerequisites were **completed 2026-12-30** (verified
against the live account):

1. **`foxprinting.xyz` is onboarded onto Email Sending.** The sending
   subdomain exists (`cf-bounce` return path, `cf-bounce` DKIM selector)
   and its DNS status reads **ready**: three MX records, the SPF TXT, the
   DKIM TXT and the DMARC TXT on `_dmarc` are all in the zone, locked by
   Email Service. Nothing pre-existing was touched.
2. **`business.foxprinting@gmail.com` is a verified destination address**
   (status: verified), satisfying the Workers **Free** plan's verified-only
   recipient mode. A test message sent through the REST relay queued to the
   inbox without a bounce, so the pipeline itself is proven.

**The deploy landed 2026-12-31** with v0.7.2 (commit `849731f`, then numbered
0.10.1 before the changelog re-key): that push
is what attached the `send_email` binding, and the endpoint answers live
requests again (a validation-failing POST returns its 400 as designed).

**The end-to-end test passed on 2026-12-31.** A labelled submission (name
"TEST - safe to delete", a generated PNG and a minimal STL attached, requester
set to a plus-tag of the owner's own address so the Reply-To check stayed
inside one mailbox) went through the live endpoint: the Worker answered
`{"ok": true}` and the owner confirmed the mail in the inbox with both
attachments intact and `Reply-To` pointing at the requester. The commission
pipeline is proven end to end - DNS, verified destination, binding, render and
delivery.

If the binding is ever missing or misnamed, the endpoint answers with the
friendly "mail relay isn't fully configured" error (it points at the direct
Gmail address as a last resort) and nothing about the site breaks.

Re-verification commands for the onboarding DNS, any time:

```
dig MX  cf-bounce.foxprinting.xyz +short
dig TXT cf-bounce.foxprinting.xyz +short        # v=spf1 include:_spf.mx.cloudflare.net ~all
dig TXT cf-bounce._domainkey.foxprinting.xyz +short   # v=DKIM1; ...
dig TXT _dmarc.foxprinting.xyz +short
```

Rollback is symmetric: delete the sending subdomain (and its records) to
undo step 1, and drop `main` from `wrangler.jsonc` to return the Worker to
assets-only. The from-address (`commissions@foxprinting.xyz`) needs no
inbox of its own - replies flow to the owner's Gmail via `Reply-To`, and
bounces to Cloudflare's `cf-bounce` return path.

## Rate limiting - one rule on the abuse phases (checklist item B4)

The commission endpoint is public, so the zone carries one rate-limit rule in
the `http_ratelimit` phase entry point (ruleset `09838568`, rule ref
`b4-abuse-post-throttle`, created 2026-12-31):

- **What it does** - more than **30 POSTs per 10 seconds from one IP** to
  `/api/commission`, or any POST Cloudflare's credential-check flags as
  carrying leaked passwords, is answered with a plain-text **429** for the
  next 10 seconds. The matching expression is
  `(cf.waf.credential_check.password_leaked or (http.request.method eq "POST"
  and http.request.uri.path eq "/api/commission"))`.
- **Why one rule** - the free plan caps this phase at **one rule**, and the API
  only entitles **period 10** and **mitigation timeout 10** (it rejects 60s or
  600s with "not entitled"). The rule therefore replaces Cloudflare's
  auto-generated "Leaked credential check" (5 per 10s) with a superset: the
  credential check is kept, and the commission path gets the throttle. A real
  visitor submits at most a handful of times in ten seconds, so legitimate
  traffic never trips it; the 30/10s ceiling exists to stop spray bots, not
  to meter real users.
- **Where it lives** - Cloudflare dashboard -> zone `foxprinting.xyz` ->
  **Security -> WAF -> Rate limiting rules**. It is zone config, not repo code:
  pushing does not touch it, and `wrangler.jsonc` stays clean. To tune or
  remove it, edit or delete the rule there (or via the Rulesets API).
- **Verified 2026-12-31** - a legitimate labelled submission through the live
  endpoint still returned `{"ok": true}` after the rule went in.

## What gets published - and what never does

The build stages `site/` -> `dist/` and **excludes** `.htaccess`,
`README.md`, `SECURITY.md` (internal files). `tools/build_dist.py` has a
leak check: if an excluded file ever sneaks into `dist/`, the build fails
loudly and nothing deploys.

`_headers` **is** published (it lives in `dist/`): Cloudflare reads it from
the output directory and applies security headers + caching rules at the
edge. The `_headers` file itself is never served as a downloadable asset.

`.htaccess` is Apache-only hardening. It stays in the repo for portability,
is excluded from the deploy, and is inert on Cloudflare.

**Staging noindex - closed (Dec 2026).** The `_headers` rules that scoped
`X-Robots-Tag: noindex` to `:project.pages.dev` never matched on this host
(the `_headers` format matches paths only, never hostnames) and were removed
as dead code. The unauthenticated workers.dev duplicate is gone instead:
`wrangler.jsonc` sets `workers_dev = false`, so no staging hostname is left
free to be indexed. Branch preview URLs (Zero Trust Access) remain the review
channel, and canonical tags on every page point at `foxprinting.xyz`. Do not
re-enable `workers_dev` without solving host-scoped noindex some other way -
`_headers` cannot do it.

## Analytics - deliberately OFF (decision Dec 30, 2026 - do not re-enable casually)

The zone's **RUM / Web Analytics** auto-injection was ON by default (the site was
registered Dec 28 when the domain went live; `site_tag 37d21d55cb064c8898827d248acce382`).
Cloudflare then injects `static.cloudflareinsights.com/beacon.min.js` into every HTML
response at the edge - a third-party script the origin never asked for, which our CSP
(`script-src 'self'`) correctly blocks: browser audits saw it as a console error and an
Issues-panel CSP violation.

It was switched off at the source on Dec 30:

```sh
curl -X PATCH "https://api.cloudflare.com/client/v4/zones/8a11e29077910a232af05127eef16ac7/settings/rum" \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"value":"off"}'
# then purge the edge cache - the injected HTML was cached (CF-Cache-Status: HIT)
```

Why off: the footer's standing claim is *"Static site - no trackers, no third-party
scripts"*, and that claim is only true while the injection stays off. Edge analytics
(the zone's Analytics tab) keep working either way - they never touch the page.

If analytics are ever wanted back: PATCH the same endpoint to `"on"`, purge the cache,
then (a) add `https://static.cloudflareinsights.com` to `script-src` and `'self'` to
`connect-src` in `site/_headers` (and the matching meta CSP), and (b) rewrite the footer
claim - it would no longer be truthful as written.

## Day-to-day flow

```bash
# 0. On a versioned batch: add the CHANGELOG.md entry first, then sync the
#    footer stamp + changelog popover on every footered page from it. The tool
#    also rewrites the ?v= version query on the css/js URLs on every page:
#    css/js revalidate on every visit (_headers: max-age=0, must-revalidate),
#    and the ?v= query is a second belt against any intermediary caching new
#    markup against stale CSS/JS (a boxed default-button stamp + dead popover).
#    Never hand-edit a ?v= - it belongs to the CHANGELOG version.
python tools/bump_version.py

# 1. Stage + leak-check the deploy output locally
python tools/build_dist.py

# 2. Test against the local site source (host-agnostic suites)
python tests/smoke_test.py        # pages, overflow, console, tile nav
python tests/audit_full.py        # 57 checks: links, a11y, motion, perf, touch
python tests/commission_form.py   # 31 checks: the commissions page + cover
node tests/worker_unit.mjs        # 44 checks: endpoint + uptime monitor, no network

# 3. Push
git add -A && git commit -m "..." && git push

# 4. Watch the deploy: Workers & Pages -> project -> Deployments

# 5. Verify the live site (ad-hoc checker; takes the base URL as an arg)
python check_live.py https://foxprinting.xyz
```

To preview before production: push a branch instead of `main`, open the
preview URL Cloudflare assigns (shown on the branch's PR / in Deployments),
review, then merge to `main`.

## Backups - the local copy (checklist item D7)

`backups/` is a gitignored subfolder of the project and holds the off-host
copy: one dated zip of the whole project per working session,
`fox-printing-local-backup-YYYY-MM-DD.zip`. It carries everything the repo and
`Projects/` hold - site source, Worker, tools, tests, docs, the logo original
and the raw project photos - and excludes generated/scratch trees (`dist/`,
`node_modules/`, `sandbox_probe/`, `pwtest/`, `__pycache__/`, screenshot
output, `_private_backup/`, older backups).

The GitHub repo is the second copy and Cloudflare keeps every Worker version,
so the 3-2-1 rhythm is: **repo + local zip + Cloudflare's retained versions**.

Prove the copy before trusting it - the drill extracts the newest zip to a
temp directory, serves its `site/`, and byte-compares every page against the
working tree, then checks the essentials are present, the newest CSS fixes
survived, and retired pages are gone:

```bash
python tests/restore_drill.py            # newest backups/*.zip
python tests/restore_drill.py backups/fox-printing-local-backup-YYYY-MM-DD.zip
```

A drill that passes means the archive is restorable *and* current; one that
fails on "backup predates it" means the zip is older than the fix it is meant
to guard, so re-zip before relying on it.

## Uptime monitoring - a cron on the site's own Worker (checklist item D1)

No third-party checker and no extra account: the site's Worker carries a
`scheduled` handler that runs on a cron trigger and checks the homepage.

- **What it checks** - `UPTIME_URL` (default `https://foxprinting.xyz/`) with a
  15s timeout, bypassing the edge cache. A 200 that is missing the "Fox
  Printing" marker counts as down: serving the wrong body is still an outage.
- **What you get** - one mail when the site goes down, one when it comes back
  (naming how long the outage ran), and a nudge only if it stays down for six
  hours. A healthy tick is silent and costs no KV write.
- **Where state lives** - one key in the `fox-printing-uptime` KV namespace
  (`UPTIME_KV`), written only on transitions. If the binding is ever missing
  the monitor degrades to alerting on every failure: noisy, never silent.
- **Cadence** - every 10 minutes, set in `wrangler.jsonc` under
  `triggers.crons`. Change the expression and redeploy to tune it; Cloudflare
  allows up to 15 minutes for a trigger change to propagate.
- **Delivery** - the same Email Sending binding the commission form uses,
  addressed to `ALERT_TO` (falls back to `COMMISSION_TO`).

To silence it temporarily, set `crons` to `[]` in `wrangler.jsonc` and push -
that removes every trigger. To see it run, watch **Workers & Pages ->
fox-printing -> Logs -> Begin execution** with the trigger filtered to *Cron*,
or force a run from the dashboard's *Trigger event* button.

## Custom domain - `foxprinting.xyz` (completed Dec 30, 2026 - kept for reference)

**State (Dec 30, 2026): domain fully attached and verified.** Nameservers
are Cloudflare's (`keenan`/`nataly.ns.cloudflare.com`). The zone holds a
single `@` record created by the Worker custom-domain flow. Both
`foxprinting.xyz` and `www.foxprinting.xyz` are attached as Worker custom
domains (certificates via Cloudflare's Universal SSL), **Always Use HTTPS**
is on, and redirect rule `www-to-apex-canonical` 301s `www` -> apex
preserving path and query string. All GitHub-era records are deleted (four
A records, `www` CNAME -> github.io, `_github-pages-challenge` TXT) plus a
stray manually-created `www` CNAME -> workers.dev that served error 522 and
blocked the managed custom-domain flow. The numbered steps below are kept
as the reference procedure for any future zone work.

Worker custom domains require the zone to be **active on Cloudflare
nameservers**, so the first step is moving the NS delegation to Cloudflare.
Unlike the GitHub Pages saga, the rest is automated: Cloudflare creates the
DNS records and issues the certificate itself.

1. **Cloudflare dashboard -> `foxprinting.xyz` zone -> Overview**: note the
   two nameservers Cloudflare assigns (they look like `xxxx.ns.cloudflare.com`).
2. **Porkbun -> Domain Management -> `foxprinting.xyz` -> Details ->
   Nameservers (edit)**: replace the Porkbun defaults with Cloudflare's two
   -> **Save**.
3. Wait for the Cloudflare zone to show **Active** (usually minutes to an
   hour; check NS propagation at whatsmydns.net).
4. **Cloudflare zone -> DNS**: delete the stale GitHub-era records - the four
   A records, the `www` CNAME, and the `_github-pages-challenge` TXT. They
   point at a retired host and would conflict with the Pages setup.
5. **Worker `fox-printing` -> Settings -> Domains and Routes -> Add custom
   domain**: `foxprinting.xyz`, then repeat for `www.foxprinting.xyz`.
   Cloudflare creates the needed records and requests the TLS certificate
   automatically (minutes to a few hours).
6. **Zone -> SSL/TLS -> Edge Certificates**: enable **Always Use HTTPS**.
7. **Canonical host (spec: every variant 301s to the apex)**:
   **Rules -> Redirect Rules** -> create a rule: when incoming requests match
   *Hostname equals `www.foxprinting.xyz`* -> **301** ->
   `https://foxprinting.xyz/` + preserve path & query (dynamic placeholder).
   The site's canonical tags and sitemap already point at the apex; this
   rule makes the redirect airtight.
8. **Verify:**
   ```bash
   python check_live.py https://foxprinting.xyz
   ```
   plus manual checks: valid certificate on both hosts, `http://` ->
   `https://` 301, `www` -> apex 301, security headers present, sitemap and
   robots.txt served.
9. **HSTS preload (optional, one-way door):** `_headers` already sends
   `Strict-Transport-Security` with `preload`. Once HTTPS has been stable
   for a while and you are certain you want it, submit `foxprinting.xyz`
   at <https://hstspreload.org>. Preload applies the policy to **every**
   subdomain and takes months to reverse - do not rush it.

## Free-tier fit

The Workers free tier covers this site with room to spare: requests for
static assets are free and unmetered (same as Pages), and an assets-only
Worker invokes no script, so request-based billing never engages. Workers
Builds covers this site's build minutes many times over (the site is ~30
files; builds are seconds), and version rollback is free. No card required.

## If a deploy goes wrong

1. **Build failed** -> Worker -> Deployments (builds) -> view the build log.
   The usual suspect is the leak check in `build_dist.py` (an internal file
   got staged) - fix and re-push; a failed build never replaces the live
   version.
2. **Bad content deployed** -> Rollback to the last good version (instant),
   then `git revert` the offending commit.
3. **Headers missing after a change** -> confirm `_headers` is still in
   `site/` (the build copies it automatically) and that its syntax matches
   the Cloudflare `_headers` format (indented `Name: value` lines under a
   path rule).
4. **Something GitHub-Pages-shaped** (old `github.io` URLs, stale redirects)
   -> those die on their own; the site was unpublished and the workflow
   removed. Nothing in this repo can redeploy them.
