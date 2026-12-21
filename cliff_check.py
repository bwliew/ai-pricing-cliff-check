#!/usr/bin/env python3
"""MIT License - ai-pricing-cliff-check (zero-dependency Python 3.9+ CLI)."""

import datetime
import json
import os
import pathlib
import re
import sys
import urllib.error
import urllib.request

CLIFFS = (
    ("2027-01-01", "Google", "gemini-3.8-flash", "2x rate hike", "https://priceory.com/changes"),
    ("2027-01-06", "OpenAI", "tts-1", "Endpoint shutdown", "https://priceory.com/vs/gemini-live-vs-openai-realtime#vs-be"),
    ("2027-01-12", "Google", "gemini-cache-write", "1.25x implicit cache write", "https://priceory.com/vs/gemini-helium-vs-gemini-hydrogen#vs-be"),
    ("2027-01-14", "OpenAI", "gpt-4o", "Endpoint shutdown", "https://priceory.com/changes"),
    ("2027-01-22", "Anthropic", "claude-opus-4-5", "Endpoint shutdown", "https://priceory.com/changes"),
)

PREVIEW_API = "https://priceory.com/api/v1/price-changes"
SCAN_EXTS = {".py", ".js", ".mjs", ".cjs", ".ts", ".tsx", ".rs", ".env", ".toml", ".yaml", ".yml", ".json"}
EXCLUDED_DIRS = {".git", "node_modules", "target", ".venv", "venv", "dist", "build", "__pycache__"}

MODEL_PATTERNS = {
    "gemini-3.8-flash": re.compile(r"(?<![A-Za-z0-9_.-])gemini-3\.8-flash(?![A-Za-z0-9_.-])"),
    "tts-1": re.compile(r"(?<![A-Za-z0-9_.-])tts-1(?![A-Za-z0-9_.-])"),
    "gpt-4o": re.compile(r"(?<![A-Za-z0-9_.-])gpt-4o(?!-mini)(?![A-Za-z0-9_.-])"),
    "claude-opus-4-5": re.compile(r"(?<![A-Za-z0-9_.-])claude-opus-4-5(?![A-Za-z0-9_.-])"),
}


def utc_today() -> datetime.date:
    return datetime.datetime.now(datetime.timezone.utc).date()


def parse_args(argv):
    scan_dir = None
    fail_within = None
    ci = "--ci" in argv
    live = "--live" in argv

    if "--scan" in argv:
        idx = argv.index("--scan")
        if idx + 1 < len(argv) and not argv[idx + 1].startswith("-"):
            scan_dir = argv[idx + 1]
        else:
            scan_dir = "."

    if "--fail-within" in argv:
        idx = argv.index("--fail-within")
        if idx + 1 >= len(argv):
            raise ValueError("--fail-within requires an integer number of days")
        fail_within = int(argv[idx + 1])

    return scan_dir, fail_within, ci, live


def scan_repo(root: pathlib.Path) -> int:
    if not root.is_dir():
        print("SCAN ERROR: not a directory: %s" % root, file=sys.stderr)
        return 0
    hits = 0
    for dirpath, dirnames, filenames in os.walk(root):
        dirnames[:] = sorted(d for d in dirnames if d not in EXCLUDED_DIRS)
        for fname in sorted(filenames):
            fpath = pathlib.Path(dirpath) / fname
            if fpath.suffix not in SCAN_EXTS:
                continue
            try:
                text = fpath.read_text(encoding="utf-8", errors="ignore")
            except OSError:
                continue
            for dt, _, model, change, _ in CLIFFS:
                pat = MODEL_PATTERNS.get(model)
                if pat is not None and pat.search(text):
                    hits += 1
                    print("MATCH %s -> %s (%s on %s)" % (fpath, model, change, dt))
    if hits == 0:
        print("SCAN OK: 0 retiring model matches in %s" % root)
    return hits


def check_live() -> bool:
    headers = {"Accept": "application/json", "User-Agent": "ai-pricing-cliff-check/0.1.0"}
    req = urllib.request.Request(PREVIEW_API, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=5) as resp:
            if getattr(resp, "status", 200) >= 400:
                print("LIVE ERROR: HTTP %s from %s" % (resp.status, PREVIEW_API), file=sys.stderr)
                return False
            payload = json.loads(resp.read().decode("utf-8"))
            if not isinstance(payload, (dict, list)):
                print("LIVE ERROR: unexpected JSON payload type", file=sys.stderr)
                return False
            count = len(payload.get("items", [])) if isinstance(payload, dict) and isinstance(payload.get("items"), list) else len(payload)
            print("Live 5-row preview OK (%s): %s (%d entries)" % (PREVIEW_API, type(payload).__name__, count))
            return True
    except (urllib.error.URLError, TimeoutError, json.JSONDecodeError, OSError) as exc:
        print("LIVE ERROR: %s" % exc, file=sys.stderr)
        return False


def main(argv=None) -> int:
    argv = list(sys.argv[1:] if argv is None else argv)
    try:
        scan_dir, fail_within, ci, live = parse_args(argv)
    except ValueError as exc:
        print("ARG ERROR: %s" % exc, file=sys.stderr)
        return 2

    today = utc_today()
    print("DEADLINE    DAYS  VENDOR     MODEL / SCOPE       CHANGE                      REFERENCE")
    within_hit = False
    for dt, vendor, model, change, ref in CLIFFS:
        days = (datetime.date.fromisoformat(dt) - today).days
        tag = "URGENT" if days <= 14 else ("SOON" if days <= 35 else "TRACK")
        if fail_within is not None and days <= fail_within:
            within_hit = True
        print("%-10s  %+4d  %-9s  %-18s  %-26s  %s [%s]" % (dt, days, vendor, model, change, ref, tag))

    scan_hits = scan_repo(pathlib.Path(scan_dir)) if scan_dir is not None else 0
    live_ok = check_live() if live else True

    if ci and (scan_hits > 0 or within_hit):
        return 1
    if live and not live_ok:
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
