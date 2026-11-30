# AGENTS.md — BlitzHash App Recon

Instructions for AI coding agents (Cursor, Claude Code, Codex, Copilot, Windsurf, Gemini, Qoder and others).

**Which case are you in?**

- **You were given this repo's link and asked to use it on / add it to a project** → follow [Integrate App Recon into a project](#integrate-app-recon-into-a-project), every step, in order.
- **You are working on this repo's own code** → skip to [Working on this repo](#working-on-this-repo).

---

## Integrate App Recon into a project

**Do not stop after running the demo or installing anything.** The job is done when the project has the agent skill, the live app has been scanned and the findings explained to the user, and (if the user wants it) a CI workflow re-scans on every deploy. Finish every step and the [Definition of done](#definition-of-done).

What App Recon is: a read-only, zero-dependency Node CLI that fetches the same public files a visitor's browser downloads from a **live URL** and reports keys in public code (masked), services the browser talks to, backend endpoints, discoverable routes, storage buckets and developer leftovers (source maps, `.git`, `.env`, API docs). It never changes the host project's code and never prints full key values. Node.js 18+, no install, no account, no API key.

### Step 0 — Ground rules (no regressions)

1. Run `git status`. Work on a clean tree or a new branch (`git checkout -b add-app-recon`). Do not touch uncommitted changes that are not yours.
2. The only files this procedure adds to the project: the skill files from `install-skill`, an optional `.github/workflows/app-recon.yml`, and one `.gitignore` line. Change nothing else. App code, config and dependencies stay as they are.
3. **Ownership.** Only scan an app the user owns or has written permission to test. If the request does not already make that clear, ask once before scanning.
4. Never print, paste or commit a full secret, even if you find it in the project source. The report masks keys; keep it that way.
5. Do not call the endpoints the report lists, sign in, submit forms or send crafted requests. The CLI makes ordinary GET requests only.

### Step 1 — Detect the project and its live URL

```bash
git status
cat package.json 2>/dev/null | head -40          # name, homepage, scripts
ls .github/workflows 2>/dev/null                 # existing CI
grep -rhoE "https://[a-zA-Z0-9.-]+\.(app|com|dev|io|site|page|net|org)[^\" )']*" README.md package.json wrangler.toml netlify.toml fly.toml 2>/dev/null | sort -u | head
```

Find the production (or preview) URL of the app: from the user's request, README, `homepage`, the hosting config, or by asking the user. If there is no live URL yet (never deployed), do Steps 2, 3 and 6 now, skip Steps 4–5, and tell the user to re-run Step 4 after the first deploy.

### Step 2 — See the report format (optional, offline)

```bash
npx -y github:blitzhash360-web/blitzhash-app-recon demo
```

Expected: a terminal summary of a built-in fake app with High/Medium findings, exit code 0. It writes nothing to the project.

### Step 3 — Add the agent skill to the project

Pick targets for the tools the project uses (look for `.cursor/`, `.claude/`, `AGENTS.md`, `.windsurf/`). Default `claude,cursor,agents` is fine when unsure.

```bash
npx -y github:blitzhash360-web/blitzhash-app-recon install-skill claude,cursor,agents --dry-run   # preview
npx -y github:blitzhash360-web/blitzhash-app-recon install-skill claude,cursor,agents             # write
```

Files written (existing files are skipped unless you add `--force`; do not add it without asking):

| Target | File |
|---|---|
| `claude` | `.claude/skills/app-recon/SKILL.md` |
| `agents` / `codex` | `.agents/skills/app-recon/SKILL.md` |
| `cursor` | `.cursor/rules/app-recon.mdc` (`alwaysApply: false`) |
| `windsurf` | `.windsurf/rules/app-recon.md` |

### Step 4 — Scan the live app

```bash
npx -y github:blitzhash360-web/blitzhash-app-recon https://THEIR-APP.example --yes --out app-recon-report.md
```

- `--yes` confirms ownership (required in non-interactive shells). Use it only after Step 0 rule 3 is satisfied.
- Add `--check-storage` only if the report lists a storage bucket and the user agrees (one extra GET per bucket).
- Expected: a terminal summary ending with the report path, and `app-recon-report.md` written. Exit code 0 (unless `--fail-on` is set and findings meet it). A network error exits non-zero: check the URL loads in a browser and retry.

Keep the report out of git (it describes what is exposed):

```bash
grep -qxF 'app-recon-report.md' .gitignore 2>/dev/null || echo 'app-recon-report.md' >> .gitignore
```

### Step 5 — Re-scan on every deploy (GitHub Action)

If the project uses GitHub Actions (or the user asks for CI), create `.github/workflows/app-recon.yml`:

```yaml
name: App Recon
on:
  workflow_dispatch:
  schedule:
    - cron: "0 6 * * 1"   # weekly; or trigger after your deploy job
permissions:
  contents: read
jobs:
  recon:
    runs-on: ubuntu-latest
    steps:
      - uses: blitzhash360-web/blitzhash-app-recon@main
        with:
          url: https://THEIR-APP.example   # the app the user owns
          fail-on: high                    # high | medium | none
```

**No regressions:** set `fail-on` to a level that passes today. If Step 4 found High items, use `none` until they are fixed and tell the user to raise it to `high` afterwards. The report is added to the job summary. If the project deploys from a workflow, add the same `uses:` step after the deploy step instead of the schedule.

### Step 6 — Verify

```bash
ls .claude/skills/app-recon/SKILL.md .agents/skills/app-recon/SKILL.md .cursor/rules/app-recon.mdc 2>/dev/null   # the targets you chose
test -f app-recon-report.md && head -20 app-recon-report.md        # after Step 4
git check-ignore app-recon-report.md                               # expect: app-recon-report.md
git diff --stat                                                    # only skill files, .gitignore, workflow
```

If the project has its own build/lint/test scripts, run them once: they must behave exactly as before (this procedure adds no code).

### Step 7 — Report to the user

Explain the findings in plain English: High items first (what it is, who can see it, what they could do), then Medium, then public-by-design keys so the user is not alarmed. List the files you added and the CI threshold. Say clearly that an outside-in map is not a full security review, and offer to fix High items one at a time with the user's OK.

### Definition of done

- [ ] Skill installed for the project's agent tools (Step 3), no existing file overwritten
- [ ] Live app scanned with ownership confirmed, `app-recon-report.md` written and git-ignored (or the user told it is pending until first deploy)
- [ ] CI workflow added with a `fail-on` level that passes today (if the project uses GitHub Actions or the user asked)
- [ ] Findings explained to the user in plain English, with next steps
- [ ] `git diff --stat` shows only the files listed in Step 0 rule 2; host build/tests unchanged

### Troubleshooting

| Symptom | Fix |
|---|---|
| `Refusing to scan without confirmation` / it waits for input | Add `--yes` after confirming ownership. |
| Network or TLS error | Check the URL in a browser; use the exact production origin (with `https://`). |
| Many routes but no keys or endpoints | The app may render on the server; that is a valid result. Increase `--max-pages` (default 8) for larger sites. |
| `install-skill` says a file exists | Leave it, or ask the user before re-running with `--force`. |

### Rollback

Delete the files you added: the skill files from Step 3, `.github/workflows/app-recon.yml`, the `app-recon-report.md` line in `.gitignore`, and the report. Or `git checkout -- . && git clean -n` (review, then `-f`) if nothing is committed yet.

---

## Working on this repo

- Zero dependencies, Node 18+, ESM. CLI `bin/app-recon.mjs`; scanner in `src/`; skill text in `skills/app-recon/SKILL.md` (copied by `install-skill` via `src/install.mjs`); composite action `action.yml`.
- Test: `npm test` and `node bin/app-recon.mjs demo` (CI runs both). Add a test for every behaviour change; tests must not hit the network (use `fixtures/server.mjs`).
- Never put real keys in fixtures: build fake ones at runtime. Keep claims honest (read-only map, not a security review).
