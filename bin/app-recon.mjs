#!/usr/bin/env node
// BlitzHash: one link as the last line in an interactive terminal. Written to stderr, so
// stdout (reports, --json, --md, files) is unchanged. Off when stderr is not a TTY, with
// --json/--quiet/--version, or with BLITZHASH_NO_FOOTER=1.
process.on('exit', () => {
  const args = process.argv.slice(2);
  const off = ['--json', '--quiet', '-q', '--silent', '--version', '-V'];
  if (!process.stderr.isTTY || process.env.BLITZHASH_NO_FOOTER || args.some((a) => off.includes(a))) return;
  process.stderr.write('\nWant a person to read your results? 15-minute launch review: https://blitzhash.com/check?utm_source=github&utm_medium=readme&utm_campaign=blitzhash-app-recon\n');
});
import { writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import { recon } from '../src/recon.mjs';
import { toMarkdown, toTerminal } from '../src/report.mjs';
import { planInstall, applyInstall, TARGETS } from '../src/install.mjs';

const HELP = `BlitzHash App Recon: see what your live app shows a stranger, in plain English.

Usage
  app-recon <url> [options]          scan a live app you own (read-only)
  app-recon demo                     scan a built-in demo app (no network needed)
  app-recon install-skill [targets]  add the agent skill to this project
                                     targets: ${Object.keys(TARGETS).join(', ')} (default: claude,cursor,agents)

Options
  --yes              confirm you own the app / have permission (needed when not interactive)
  --out <file>       write the full Markdown report (default: app-recon-report.md)
  --json             print JSON instead of the terminal summary
  --check-storage    one extra GET per referenced bucket: is its file list public?
  --no-leftovers     skip the well-known files check (.git, .env, API docs, ...)
  --max-pages <n>    same-site pages to read (default 8)
  --fail-on <level>  exit 1 if any finding is at this level or worse: high | medium
  --no-color         plain terminal output
  --dry-run          (install-skill) show what would be written, write nothing
  --force            (install-skill) overwrite existing files
`;

const argv = process.argv.slice(2);
const flag = (n) => argv.includes(n);
const opt = (n, d) => { const i = argv.indexOf(n); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };
const positional = argv.filter((a, i) => !a.startsWith('--') && !['--out', '--max-pages', '--fail-on'].includes(argv[i - 1]));

async function confirmOwnership(url) {
  const host = new URL(url).hostname;
  if (flag('--yes') || /^(localhost|127\.|0\.0\.0\.0|\[::1\])/.test(host)) return true;
  if (!process.stdin.isTTY) {
    console.error('Refusing to scan without confirmation. Re-run with --yes if you own this app or have written permission to test it.');
    return false;
  }
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const a = await rl.question(`Do you own ${host}, or have written permission to test it? (y/N) `);
  rl.close();
  return /^y(es)?$/i.test(a.trim());
}

async function scan(url, { demo = false } = {}) {
  const r = await recon(url, {
    maxPages: Number(opt('--max-pages', 8)),
    checkStorage: flag('--check-storage') && !demo,
    checkLeftovers: !flag('--no-leftovers'),
  });
  const out = opt('--out', 'app-recon-report.md');
  if (!(demo && !argv.includes('--out'))) writeFileSync(out, toMarkdown(r));
  if (flag('--json')) console.log(JSON.stringify(r, null, 2));
  else {
    console.log(toTerminal(r, { color: !flag('--no-color') && (process.stdout.isTTY === true || !!process.env.FORCE_COLOR) }));
    if (!(demo && !argv.includes('--out'))) console.log(`\nFull report: ${out}`);
  }
  const failOn = opt('--fail-on');
  if (failOn === 'high' && r.counts.high) process.exitCode = 1;
  if (failOn === 'medium' && (r.counts.high || r.counts.medium)) process.exitCode = 1;
  return r;
}

async function main() {
  if (!positional.length || flag('--help') || flag('-h')) return console.log(HELP);
  const [cmd, ...rest] = positional;
  if (cmd === 'install-skill') {
    const targets = rest.length ? rest.flatMap((t) => t.split(',')) : ['claude', 'cursor', 'agents'];
    const plan = planInstall([...new Set(targets)]).filter((p, i, a) => a.findIndex((x) => x.path === p.path) === i);
    for (const p of plan) console.log(`${flag('--dry-run') ? 'would write' : 'writing'}: ${p.path}${p.exists ? ' (exists)' : ''}`);
    if (flag('--dry-run')) return;
    for (const d of applyInstall(plan, { force: flag('--force') })) if (d.skipped) console.log(`skipped ${d.path}: ${d.skipped}`);
    return console.log('Done. Ask your agent: "Use the app-recon skill on my live app."');
  }
  if (cmd === 'demo') {
    const { makeFixture } = await import('../fixtures/server.mjs');
    const server = makeFixture({ leaky: !rest.includes('clean') });
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    try {
      await scan(`http://127.0.0.1:${server.address().port}/`, { demo: true });
    } finally {
      server.close();
    }
    return;
  }
  const url = /^https?:\/\//i.test(cmd) ? cmd : `https://${cmd}`;
  if (!(await confirmOwnership(url))) { process.exitCode = 2; return; }
  await scan(url);
}

main().catch((e) => { console.error(`app-recon: ${e.message}`); process.exitCode = 2; });
