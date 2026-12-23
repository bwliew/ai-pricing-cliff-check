# ai-pricing-cliff-check

[![AI Cliff Countdown](https://priceory.com/badge/ai-cliff-countdown.svg)](https://priceory.com/changes?utm_source=gh_readme)
[![AI Rate Cliffs Tracker](https://priceory.com/badge/ai-rate-cliffs.svg)](https://priceory.com/changes?utm_source=gh_readme)
[![Voice AI Cliff](https://priceory.com/badge/voice-cliff.svg)](https://priceory.com/vs/gemini-live-vs-openai-realtime?utm_source=gh_readme#vs-be)

Zero-dependency MIT CLI (Python 3.9+ and Node 20+ stdlib only) that checks repositories and CI pipelines against confirmed Q1 2027 AI API shutdowns and billing multipliers.

## Q1 2027 Deadlines Tracked

- **2027-01-01**: Google `gemini-3.8-flash` 2x list rate hike
- **2027-01-06**: OpenAI `tts-1` endpoint shutdown
- **2027-01-12**: Google `gemini-cache-write` 1.25x implicit cache-write multiplier
- **2027-01-14**: OpenAI `gpt-4o` endpoint shutdown (does not flag `gpt-4o-mini`)
- **2027-01-22**: Anthropic `claude-opus-4-5` endpoint shutdown

## Quick Start

Print the UTC countdown table (Python or Node):

```bash
python3 cliff_check.py
node bin/cliff-check.mjs
```

Scan a local repository for retiring model IDs (automatically skips `.git`, `node_modules`, `target`, `.venv`, `venv`, `dist`, `build`, and `__pycache__`):

```bash
python3 cliff_check.py --scan .
node bin/cliff-check.mjs --scan .
```

Gate CI runs (exits `1` only when `--scan` finds retiring model matches or when `--fail-within <days>` matches an active deadline):

```bash
python3 cliff_check.py --scan . --ci
node bin/cliff-check.mjs --scan . --ci
python3 cliff_check.py --fail-within 14 --ci
node bin/cliff-check.mjs --fail-within 14 --ci
```

Check the live read-only 5-row public preview endpoint:

```bash
python3 cliff_check.py --live
node bin/cliff-check.mjs --live
```

## Public 5-Row Preview Endpoints & Break-Even Calculators

Published vendor notices tracked across **270 providers** and **1,471 plans** with zero external packages or telemetry:

- Read-only 5-row JSON previews:
  - `https://priceory.com/api/v1/price-changes`
  - `https://priceory.com/api/v1/llm-apis`
  - `https://priceory.com/api/v1/gpu`
  - `https://priceory.com/api/v1/probe-status`
- Voice AI Duplex & TTS Break-Even: `https://priceory.com/vs/gemini-live-vs-openai-realtime?utm_source=gh_readme#vs-be`
- Gemini Cache-Hit & Jan 12 1.25x Write Calculator: `https://priceory.com/vs/gemini-helium-vs-gemini-hydrogen#vs-be`
- Flat-Renewal Cloud & VPS Audit: `https://priceory.com/deals/no-renewal-hike-cloud`
- Recurring Cloud & SaaS Bill Cutter: `https://priceory.com/save`
- Pricing Changelog: `https://priceory.com/changes?utm_source=gh_readme`

License: MIT | Corrections & notices: priceory@gmail.com
