import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, execFile } from 'node:child_process';
import { promisify } from 'node:util';
const run = promisify(execFile);
import { mkdtempSync, existsSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { makeFixture } from '../fixtures/server.mjs';
import { recon } from '../src/recon.mjs';
import { toMarkdown, CTA } from '../src/report.mjs';

let leaky, clean, L, C;
before(async () => {
  leaky = makeFixture({ leaky: true });
  clean = makeFixture({ leaky: false });
  await new Promise((r) => leaky.listen(0, '127.0.0.1', r));
  await new Promise((r) => clean.listen(0, '127.0.0.1', r));
  L = `http://127.0.0.1:${leaky.address().port}/`;
  C = `http://127.0.0.1:${clean.address().port}/`;
});
after(() => { leaky.close(); clean.close(); });

test('leaky demo app: expected exposure categories', async () => {
  const r = await recon(L);
  const has = (section, re) => r.findings.some((f) => f.section === section && re.test(f.title));
  assert.ok(has('keys', /service_role/), 'service_role key');
  assert.ok(has('keys', /OpenAI/), 'OpenAI key');
  assert.ok(has('services', /OpenAI/), 'browser calls OpenAI');
  assert.ok(has('services', /Supabase/), 'Supabase backend');
  assert.ok(has('endpoints', /backend endpoint/), 'API endpoints');
  assert.ok(r.findings.find((f) => f.section === 'endpoints').items.includes('/api/internal/invoices'), 'lazy chunk was read');
  assert.ok(has('routes', /sensitive-sounding/), 'sensitive routes');
  assert.ok(has('storage', /S3/), 'bucket');
  assert.ok(has('leftovers', /source maps/), 'source maps');
  assert.ok(has('leftovers', /git folder/), '.git');
  assert.ok(has('leftovers', /API map/), 'openapi');
  assert.ok(!has('leftovers', /\.env/), 'SPA catch-all must not look like a public .env');
  assert.ok(!has('leftovers', /admin page/i), 'SPA catch-all must not count as /admin');
  assert.ok(r.counts.high >= 3);
  assert.ok(r.requests < 60, `polite request count (${r.requests})`);
});

test('clean demo app: no high or medium', async () => {
  const r = await recon(C);
  assert.equal(r.counts.high, 0, JSON.stringify(r.findings.filter((f) => f.level === 'high')));
  assert.equal(r.counts.medium, 0, JSON.stringify(r.findings.filter((f) => f.level === 'medium')));
  assert.ok(r.findings.some((f) => f.publicByDesign), 'public-by-design keys are still listed');
});

test('markdown report masks keys and ends with the CTA', async () => {
  const r = await recon(L);
  const md = toMarkdown(r);
  assert.ok(!/sk-proj-[A-Za-z0-9]{20,}/.test(md));
  assert.ok(md.trim().endsWith(CTA));
});

test('CLI: refuses a remote URL without --yes when not interactive', () => {
  let code = 0;
  try { execFileSync('node', ['bin/app-recon.mjs', 'https://example.invalid'], { stdio: 'pipe', input: '' }); } catch (e) { code = e.status; }
  assert.equal(code, 2);
});

test('CLI: --fail-on high exits 1 on the leaky app and writes a report', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'recon-'));
  const out = join(dir, 'r.md');
  let code = 0;
  try { await run('node', ['bin/app-recon.mjs', L, '--fail-on', 'high', '--out', out]); } catch (e) { code = e.code; }
  assert.equal(code, 1);
  assert.ok(readFileSync(out, 'utf8').includes('What this does not cover'));
});

test('install-skill: dry run writes nothing, real run writes skill files', () => {
  const dir = mkdtempSync(join(tmpdir(), 'skill-'));
  const bin = join(process.cwd(), 'bin/app-recon.mjs');
  execFileSync('node', [bin, 'install-skill', 'claude,cursor', '--dry-run'], { cwd: dir });
  assert.ok(!existsSync(join(dir, '.claude/skills/app-recon/SKILL.md')));
  execFileSync('node', [bin, 'install-skill', 'claude,cursor'], { cwd: dir });
  assert.match(readFileSync(join(dir, '.claude/skills/app-recon/SKILL.md'), 'utf8'), /^---\nname: app-recon/);
  assert.match(readFileSync(join(dir, '.cursor/rules/app-recon.mdc'), 'utf8'), /alwaysApply: false/);
});
