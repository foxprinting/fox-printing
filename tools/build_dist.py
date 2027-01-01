#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-only
"""Stage the clean public deploy folder: site/ -> dist/.

Used by the Cloudflare Pages build (build command: python3 tools/build_dist.py,
output directory: dist) on every push to main, and runnable locally the same way.

Includes _headers: Cloudflare Pages reads it to apply security headers and
caching rules at the edge (GitHub Pages ignored it, which is why it used to be
excluded - that exclusion is gone now that Cloudflare is the host).

Excludes files that must not be published:
  .htaccess   Apache-only hardening (kept in the repo for Apache hosts;
              inert on Cloudflare Pages)
  README.md   internal project notes
  SECURITY.md internal security checklist

Usage: python tools/build_dist.py
"""
import pathlib
import shutil
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = ROOT / "site"
OUT = ROOT / "dist"
EXCLUDE = {".htaccess", "README.md", "SECURITY.md"}


def main() -> int:
    if not SRC.is_dir():
        print(f"error: {SRC} not found", file=sys.stderr)
        return 1
    if OUT.exists():
        shutil.rmtree(OUT)
    shutil.copytree(SRC, OUT, ignore=shutil.ignore_patterns(*EXCLUDE))
    files = sorted(
        p.relative_to(OUT).as_posix() for p in OUT.rglob("*") if p.is_file()
    )
    print(f"dist/ staged: {len(files)} files")
    for name in files:
        print(f"  {name}")
    leaked = EXCLUDE & {pathlib.Path(f).name for f in files}
    if leaked:
        print(f"error: excluded files leaked into dist/: {sorted(leaked)}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
