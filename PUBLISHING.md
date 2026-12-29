# Publishing runbook — Cloudflare Pages

How the Fox Printing site gets from this repo to the internet. Written so
anyone (human or model) can publish, verify, and roll back without guesswork.

**Host:** Cloudflare Pages (Git integration) · **Repo:**
`github.com/foxprinting/fox-printing` · **Production branch:** `main` ·
**Staging URL:** `https://fox-printing.pages.dev` (project name set at
one-time setup) · **Canonical domain:** `https://foxprinting.xyz` (connected
at publish time — see "Custom domain" below).

GitHub Pages was the previous host and is retired: the Actions workflow was
removed and the site was unpublished (Dec 2026). Nothing in this repo
publishes to GitHub anymore except this document's subject.

---

## How publishing works

- Push to `main` → Cloudflare builds and deploys **production** automatically.
- Push to any other branch (or open a PR) → Cloudflare creates a **preview
  deployment** with its own URL. Use these to review changes before merging.
- Every deployment is kept. **Rollback** is one click: project →
  **Deployments** → ⋯ next to a known-good deployment → **Rollback**.
  It is instant and does not rewrite git history — follow up by reverting
  the bad commit in git so the next deploy doesn't reintroduce it.
- No secrets or tokens live in this repo; the connection is Cloudflare's
  GitHub App acting on the repo.

## One-time setup (Cloudflare dashboard)

1. **Workers & Pages → Create → Pages → Connect to Git** → authorize GitHub
   → select `foxprinting/fox-printing`.
2. Project name: `fox-printing` (→ `https://fox-printing.pages.dev`).
3. Build configuration:
   - Framework preset: **None**
   - Build command: **`python3 tools/build_dist.py`**
   - Build output directory: **`dist`**
   - Root directory: repo root (default)
4. Production branch: **`main`**. Save and deploy.

The first build takes about a minute. Cloudflare's build image includes
Python 3.13 and `tools/build_dist.py` uses only the standard library, so no
package installs are needed.

**Verify the first deploy:**
- The `pages.dev` URL serves the site.
- Response headers include `Content-Security-Policy` and `X-Frame-Options`
  (proof that `_headers` is being applied — check via browser DevTools →
  Network → any response → Response Headers).
- A bogus URL (e.g. `/nope`) serves the custom 404 page.
- `X-Robots-Tag: noindex` is present on `pages.dev` responses (staging
  protection rule in `_headers`).

## What gets published — and what never does

The build stages `site/` → `dist/` and **excludes** `.htaccess`,
`README.md`, `SECURITY.md` (internal files). `tools/build_dist.py` has a
leak check: if an excluded file ever sneaks into `dist/`, the build fails
loudly and nothing deploys.

`_headers` **is** published (it lives in `dist/`): Cloudflare reads it from
the output directory and applies security headers + caching rules at the
edge. The `_headers` file itself is never served as a downloadable asset.

`.htaccess` is Apache-only hardening. It stays in the repo for portability,
is excluded from the deploy, and is inert on Cloudflare Pages.

## Day-to-day flow

```bash
# 1. Stage + leak-check the deploy output locally
python tools/build_dist.py

# 2. Test against the local site source (host-agnostic suites)
python tests/smoke_test.py
python tests/audit_full.py

# 3. Push
git add -A && git commit -m "..." && git push

# 4. Watch the deploy: Workers & Pages → project → Deployments

# 5. Verify the live site (ad-hoc checker; takes the base URL as an arg)
python check_live.py https://fox-printing.pages.dev
```

To preview before production: push a branch instead of `main`, open the
preview URL Cloudflare assigns (shown on the branch's PR / in Deployments),
review, then merge to `main`.

## Custom domain — `foxprinting.xyz` (do this at publish time)

**Current state (Dec 2026):** the domain's nameservers point at **Porkbun**
(left over from the retired GitHub Pages experiment). The Cloudflare account
already contains a `foxprinting.xyz` zone, dormant, holding stale
GitHub-era records: four A records (`@` → `185.199.108–111.154`), a
`www` CNAME (→ `foxprinting.github.io`), and a `_github-pages-challenge`
TXT record.

Cloudflare Pages custom domains require the zone to be **active on
Cloudflare nameservers**, so the first step is moving the NS delegation
back. Unlike the GitHub Pages saga, this flow is fully automated: Cloudflare
creates the DNS records and issues the certificate itself.

1. **Cloudflare dashboard → `foxprinting.xyz` zone → Overview**: note the
   two nameservers Cloudflare assigns (they look like `xxxx.ns.cloudflare.com`).
2. **Porkbun → Domain Management → `foxprinting.xyz` → Details →
   Nameservers (edit)**: replace the Porkbun defaults with Cloudflare's two
   → **Save**.
3. Wait for the Cloudflare zone to show **Active** (usually minutes to an
   hour; check NS propagation at whatsmydns.net).
4. **Cloudflare zone → DNS**: delete the stale GitHub-era records — the four
   A records, the `www` CNAME, and the `_github-pages-challenge` TXT. They
   point at a retired host and would conflict with the Pages setup.
5. **Pages project → Custom domains → Set up a custom domain**:
   `foxprinting.xyz`, then repeat for `www.foxprinting.xyz`. Cloudflare
   creates the needed records and requests the TLS certificate automatically
   (minutes to a few hours).
6. **Zone → SSL/TLS → Edge Certificates**: enable **Always Use HTTPS**.
7. **Canonical host (spec: every variant 301s to the apex)**:
   **Rules → Redirect Rules** → create a rule: when incoming requests match
   *Hostname equals `www.foxprinting.xyz`* → **301** →
   `https://foxprinting.xyz/` + preserve path & query (dynamic placeholder).
   The site's canonical tags and sitemap already point at the apex; this
   rule makes the redirect airtight.
8. **Verify:**
   ```bash
   python check_live.py https://foxprinting.xyz
   ```
   plus manual checks: valid certificate on both hosts, `http://` →
   `https://` 301, `www` → apex 301, security headers present, sitemap and
   robots.txt served.
9. **HSTS preload (optional, one-way door):** `_headers` already sends
   `Strict-Transport-Security` with `preload`. Once HTTPS has been stable
   for a while and you are certain you want it, submit `foxprinting.xyz`
   at <https://hstspreload.org>. Preload applies the policy to **every**
   subdomain and takes months to reverse — do not rush it.

## Free-tier fit

Cloudflare Pages free covers this site with room to spare: unlimited
bandwidth and requests, 500 builds/month (the site is ~30 files; builds are
seconds), preview deployments, and instant rollback. No card required.

## If a deploy goes wrong

1. **Build failed** → Deployments → view build log. The usual suspect is the
   leak check in `build_dist.py` (an internal file got staged) — fix and
   re-push; a failed build never replaces the live site.
2. **Bad content deployed** → Rollback to the last good deployment (instant),
   then `git revert` the offending commit.
3. **Headers missing after a change** → confirm `_headers` is still in
   `site/` (the build copies it automatically) and that its syntax matches
   the Cloudflare `_headers` format (indented `Name: value` lines under a
   path rule).
4. **Something GitHub-Pages-shaped** (old `github.io` URLs, stale redirects)
   → those die on their own; the site was unpublished and the workflow
   removed. Nothing in this repo can redeploy them.
