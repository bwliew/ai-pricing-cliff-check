#!/usr/bin/env node
// MIT License - ai-pricing-cliff-check (zero-dependency Node 20+ CLI)
import fs from "node:fs";
import path from "node:path";

const CLIFFS = [
  ["2027-01-01", "Google", "gemini-3.8-flash", "2x rate hike", "https://priceory.com/changes"],
  ["2027-01-06", "OpenAI", "tts-1", "Endpoint shutdown", "https://priceory.com/vs/gemini-live-vs-openai-realtime#vs-be"],
  ["2027-01-12", "Google", "gemini-cache-write", "1.25x implicit cache write", "https://priceory.com/vs/gemini-helium-vs-gemini-hydrogen#vs-be"],
  ["2027-01-14", "OpenAI", "gpt-4o", "Endpoint shutdown", "https://priceory.com/changes"],
  ["2027-01-22", "Anthropic", "claude-opus-4-5", "Endpoint shutdown", "https://priceory.com/changes"],
];

const PREVIEW_API = "https://priceory.com/api/v1/price-changes";
const SCAN_EXTS = new Set([".py", ".js", ".mjs", ".cjs", ".ts", ".tsx", ".rs", ".env", ".toml", ".yaml", ".yml", ".json"]);
const EXCLUDED_DIRS = new Set([".git", "node_modules", "target", ".venv", "venv", "dist", "build", "__pycache__"]);

const MODEL_PATTERNS = new Map([
  ["gemini-3.8-flash", /(?<![A-Za-z0-9_.-])gemini-3\.8-flash(?![A-Za-z0-9_.-])/],
  ["tts-1", /(?<![A-Za-z0-9_.-])tts-1(?![A-Za-z0-9_.-])/],
  ["gpt-4o", /(?<![A-Za-z0-9_.-])gpt-4o(?!-mini)(?![A-Za-z0-9_.-])/],
  ["claude-opus-4-5", /(?<![A-Za-z0-9_.-])claude-opus-4-5(?![A-Za-z0-9_.-])/],
]);

function utcTodayMs() {
  const now = new Date();
  return Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
}

export function daysTo(isoDate, baseMs = utcTodayMs()) {
  const targetMs = Date.parse(`${isoDate}T00:00:00Z`);
  return Math.round((targetMs - baseMs) / 86400000);
}

export function fmtDays(n) {
  return (n >= 0 ? `+${n}` : String(n)).padStart(4, " ");
}

function pad(v, w) {
  return String(v).padEnd(w, " ");
}

function parseArgs(argv) {
  const ci = argv.includes("--ci");
  const live = argv.includes("--live");
  let scanDir = null;
  let failWithin = null;

  const scanIdx = argv.indexOf("--scan");
  if (scanIdx !== -1) {
    const next = argv[scanIdx + 1];
    scanDir = next && !next.startsWith("-") ? next : ".";
  }

  const fwIdx = argv.indexOf("--fail-within");
  if (fwIdx !== -1) {
    const raw = argv[fwIdx + 1];
    if (!raw || !/^-?\d+$/.test(raw)) {
      throw new Error("--fail-within requires an integer number of days");
    }
    failWithin = Number.parseInt(raw, 10);
  }

  return { scanDir, failWithin, ci, live };
}

function scanRepo(rootDir) {
  let stat;
  try {
    stat = fs.statSync(rootDir);
  } catch {
    console.error(`SCAN ERROR: not a directory: ${rootDir}`);
    return 0;
  }
  if (!stat.isDirectory()) {
    console.error(`SCAN ERROR: not a directory: ${rootDir}`);
    return 0;
  }

  let hits = 0;
  const walk = (dir) => {
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
    } catch {
      return;
    }
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (!EXCLUDED_DIRS.has(entry.name)) walk(fullPath);
        continue;
      }
      if (!entry.isFile() || !SCAN_EXTS.has(path.extname(entry.name))) continue;
      let text;
      try {
        text = fs.readFileSync(fullPath, "utf8");
      } catch {
        continue;
      }
      for (const [dt, , model, change] of CLIFFS) {
        const pat = MODEL_PATTERNS.get(model);
        if (pat && pat.test(text)) {
          hits += 1;
          console.log(`MATCH ${fullPath} -> ${model} (${change} on ${dt})`);
        }
      }
    }
  };

  walk(rootDir);
  if (hits === 0) {
    console.log(`SCAN OK: 0 retiring model matches in ${rootDir}`);
  }
  return hits;
}

async function checkLive() {
  try {
    const resp = await fetch(PREVIEW_API, {
      headers: { Accept: "application/json", "User-Agent": "ai-pricing-cliff-check/0.1.0" },
      signal: AbortSignal.timeout(5000),
    });
    if (!resp.ok) {
      console.error(`LIVE ERROR: HTTP ${resp.status} from ${PREVIEW_API}`);
      return false;
    }
    const payload = await resp.json();
    if (!payload || typeof payload !== "object") {
      console.error("LIVE ERROR: unexpected JSON payload");
      return false;
    }
    const count = Array.isArray(payload.items)
      ? payload.items.length
      : Array.isArray(payload)
        ? payload.length
        : Object.keys(payload).length;
    console.log(`Live 5-row preview OK (${PREVIEW_API}): ${Array.isArray(payload) ? "array" : "object"} (${count} entries)`);
    return true;
  } catch (err) {
    console.error(`LIVE ERROR: ${err instanceof Error ? err.message : String(err)}`);
    return false;
  }
}

async function main() {
  let args;
  try {
    args = parseArgs(process.argv.slice(2));
  } catch (err) {
    console.error(`ARG ERROR: ${err instanceof Error ? err.message : String(err)}`);
    process.exitCode = 2;
    return;
  }

  const baseMs = utcTodayMs();
  let withinHit = false;
  console.log("DEADLINE    DAYS  VENDOR     MODEL / SCOPE       CHANGE                      REFERENCE");
  for (const [dt, vendor, model, change, ref] of CLIFFS) {
    const d = daysTo(dt, baseMs);
    const tag = d <= 14 ? "URGENT" : d <= 35 ? "SOON" : "TRACK";
    if (args.failWithin !== null && d <= args.failWithin) withinHit = true;
    console.log([pad(dt, 10), fmtDays(d), pad(vendor, 9), pad(model, 18), pad(change, 26), `${ref} [${tag}]`].join("  "));
  }

  const scanHits = args.scanDir !== null ? scanRepo(args.scanDir) : 0;
  const liveOk = args.live ? await checkLive() : true;

  if (args.ci && (scanHits > 0 || withinHit)) {
    process.exitCode = 1;
  } else if (args.live && !liveOk) {
    process.exitCode = 1;
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  await main();
}
