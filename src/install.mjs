import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const SKILL = join(here, '..', 'skills', 'app-recon', 'SKILL.md');

const body = () => readFileSync(SKILL, 'utf8');
const stripFront = (s) => s.replace(/^---[\s\S]*?---\s*/, '');

export const TARGETS = {
  claude: { file: '.claude/skills/app-recon/SKILL.md', content: () => body() },
  codex: { file: '.agents/skills/app-recon/SKILL.md', content: () => body() },
  agents: { file: '.agents/skills/app-recon/SKILL.md', content: () => body() },
  cursor: {
    file: '.cursor/rules/app-recon.mdc',
    content: () =>
      `---\ndescription: Read-only exposure map of the user's own live app (BlitzHash App Recon). Use when asked what the app exposes or before launch.\nalwaysApply: false\n---\n\n${stripFront(body())}`,
  },
  windsurf: { file: '.windsurf/rules/app-recon.md', content: () => stripFront(body()) },
};

export function planInstall(targets, dir = '.') {
  return targets.map((t) => {
    const spec = TARGETS[t];
    if (!spec) throw new Error(`Unknown target "${t}". Use one of: ${Object.keys(TARGETS).join(', ')}`);
    const path = resolve(dir, spec.file);
    return { target: t, path, exists: existsSync(path), content: spec.content() };
  });
}

export function applyInstall(plan, { force = false } = {}) {
  const done = [];
  for (const p of plan) {
    if (p.exists && !force) {
      done.push({ ...p, skipped: 'exists (use --force to overwrite)' });
      continue;
    }
    mkdirSync(dirname(p.path), { recursive: true });
    writeFileSync(p.path, p.content);
    done.push({ ...p, written: true });
  }
  return done;
}
