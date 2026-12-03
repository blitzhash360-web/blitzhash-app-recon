# BlitzHash App Recon

**See your live app the way a stranger does: which keys, services, endpoints, hidden pages and leftover files anyone can find, explained in plain English.**

[![CI](https://github.com/blitzhash360-web/blitzhash-app-recon/actions/workflows/ci.yml/badge.svg)](https://github.com/blitzhash360-web/blitzhash-app-recon/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Node >=18](https://img.shields.io/badge/node-%3E%3D18-brightgreen)](https://nodejs.org)
[![Zero dependencies](https://img.shields.io/badge/dependencies-0-success)](package.json)
[![Read-only](https://img.shields.io/badge/scans-read--only-informational)](#ground-rules)
[![Agent skill](https://img.shields.io/badge/agent%20skill-Claude%20%7C%20Cursor%20%7C%20Codex-8A2BE2)](skills/app-recon/SKILL.md)

Built your app with Lovable, Bolt, Replit, v0 or Cursor? Everything your users' browsers download, a stranger can download too. App Recon reads those same public files and tells you what they give away: before someone else finds out first.

![App Recon scanning its built-in demo app](docs/screenshot.png)
<sub>Real output from the built-in demo app (`app-recon demo`). The demo's keys are fake and generated at runtime.</sub>

## Using an AI coding agent? Paste this prompt

```text
Set up https://github.com/blitzhash360-web/blitzhash-app-recon for this project (skill, live scan of my app, CI) by following its AGENTS.md completely (every step, not just the install), then run the verification steps and tell me the results.
```

Works with Cursor, Claude Code, Codex, Copilot, Windsurf and other agents that read [`AGENTS.md`](AGENTS.md), which holds the full step-by-step procedure, a Definition of done and rollback steps.

## Quick start (3 steps)

You need [Node.js 18 or newer](https://nodejs.org). No account, no API keys, nothing to install.

```bash
# 1. See what a report looks like (scans a built-in demo app on your machine)
npx -y github:blitzhash360-web/blitzhash-app-recon demo

# 2. Scan your own live app (asks you to confirm you own it)
npx -y github:blitzhash360-web/blitzhash-app-recon https://your-app.com

# 3. Open the plain-English report it writes
open app-recon-report.md    # Windows: start app-recon-report.md
```

Want your AI coding agent to run it and explain the results? Add the skill to your project:

```bash
npx -y github:blitzhash360-web/blitzhash-app-recon install-skill claude,cursor,agents --dry-run   # preview
npx -y github:blitzhash360-web/blitzhash-app-recon install-skill claude,cursor,agents             # write
```

Then ask: *"Use the app-recon skill on my live app."* Targets: `claude` (`.claude/skills/`), `cursor` (`.cursor/rules/`), `agents`/`codex` (`.agents/skills/`), `windsurf`. Existing files are never overwritten unless you pass `--force`.

## What it maps

| Section | What it finds | Example of what it tells you |
|---|---|---|
| **Keys and config in your public code** | 20+ key types in pages, inline scripts and JS bundles (including lazy-loaded chunks). Separates keys that are **public by design** (Supabase anon/publishable, Stripe `pk_`, Firebase browser keys) from keys that never should be (Stripe secret, Supabase `service_role`/secret, OpenAI, Anthropic, AWS, GitHub, database URLs with passwords) | "A Supabase service_role key. This key skips every database access rule." |
| **Services your browser talks to** | 45+ services: AI providers, databases, auth, payments, analytics, session recorders, preview hosts | "Your browser talks straight to OpenAI. That usually means the API key is in the browser too." |
| **Backend endpoints in your JavaScript** | `/api/…`, `/rest/v1/…`, `/functions/…`, `/trpc/…`, GraphQL and more, with sensitive-sounding ones flagged | "Anyone can call these directly, outside your UI." |
| **Pages and routes a stranger can find** | Linked pages, routes named in your JS router, sitemap, and the paths robots.txt points at | "Hidden pages are not private pages." |
| **File storage** | S3, Google Cloud Storage, Firebase Storage, Azure Blob, DigitalOcean Spaces, R2 and Supabase public buckets referenced in your code. `--check-storage` adds one GET per bucket to see if its file list is public | "Anyone can list every file in your bucket." |
| **Developer leftovers** | Downloadable source maps, `.git`, `.env` files, public API docs (OpenAPI/Swagger), phpinfo, server-status, WordPress user lists, debug error pages, `security.txt` | "Your original source code is downloadable." |

It knows about single-page-app hosting (Lovable, Vite, Netlify, Vercel), where every unknown URL returns your app with status 200, so it does not report false alarms like "your .env is public" when it isn't.

Every key is **masked** in the output (`sk-proj-…(56 chars)`). Full values are never printed or saved.

## Options

```
app-recon <url> [options]
  --yes              confirm you own the app (needed in scripts/CI)
  --out <file>       Markdown report path (default app-recon-report.md)
  --json             JSON output
  --check-storage    one extra GET per referenced bucket: is its file list public?
  --no-leftovers     skip the well-known files check
  --max-pages <n>    same-site pages to read (default 8)
  --fail-on <level>  exit 1 on findings at this level or worse: high | medium
  --no-color         plain output
```

### Run it on every deploy (GitHub Action)

```yaml
- uses: blitzhash360-web/blitzhash-app-recon@main
  with:
    url: https://your-app.com   # an app you own
    fail-on: high               # or medium, or none
```

The report is added to the job summary.

## Ground rules

- **Your apps only.** Scan apps you own or have written permission to test. The CLI asks you to confirm (or takes `--yes`).
- **Read-only.** It sends ordinary GET requests for the same pages and files a visitor's browser loads, plus a short list of well-known files (about 30–60 requests in total, 4 at a time, with a clear user agent). It never signs in, submits forms, guesses passwords or calls the endpoints it lists.
- **Nothing leaves your machine.** No telemetry, no uploads, zero dependencies.

## Going to production? What this doesn't cover

App Recon is an outside-in map. It is a good first look, not a security review. It does **not**:

- check whether your database access rules actually stop one user from reading another user's data;
- test sign-in, password reset, sessions or account takeover;
- look at your server code, your API's permission checks, or your payment webhooks;
- check your dependencies for known vulnerabilities, or your cloud account settings;
- load-test anything, or tell you what breaks when real users arrive.

"Nothing found" means nothing was visible from the outside today, not that nothing is there. If real customers, payments or personal data are involved, have someone senior review the app before launch.

## Credits

- Inspired by [REA: Reverse Engineer Anything](https://github.com/morluto/rea) by morluto (MIT). REA is a full reverse-engineering toolkit for agents. App Recon is a separate, much smaller tool focused on one job: a founder's read-only view of their own live web app. No REA code is included. The agent skill can optionally use REA, if you have it installed, for a deeper look at your own app. This project is not affiliated with or endorsed by REA or its authors.
- Service and product names are trademarks of their owners and are used only to describe what the scanner detects.

## License

[MIT](LICENSE)

---

Want a person to read your results? 15-minute launch review: [blitzhash.com/check?utm_source=github&utm_medium=readme&utm_campaign=blitzhash-app-recon](https://blitzhash.com/check?utm_source=github&utm_medium=readme&utm_campaign=blitzhash-app-recon)
