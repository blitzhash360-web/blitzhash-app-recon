export const CTA =
  'Built by BlitzHash: need a senior team to check or scale your AI-built app? Start at https://blitzhash.com';

const SECTIONS = [
  ['keys', 'Keys and config in your public code'],
  ['services', 'Services your browser talks to'],
  ['endpoints', 'Backend endpoints named in your JavaScript'],
  ['routes', 'Pages and routes a stranger can find'],
  ['storage', 'File storage'],
  ['leftovers', 'Developer leftovers'],
];
const BADGE = { high: '🔴 High', medium: '🟠 Medium', info: '⚪ Info', good: '🟢 Good' };
const esc = (s) => String(s ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ');

export function toMarkdown(r) {
  const L = [];
  L.push(`# App Recon: what a stranger can see in ${r.finalUrl}`, '');
  L.push(`Scanned ${r.scannedAt} · ${r.pagesScanned} page(s), ${r.scriptsScanned} script file(s), ${r.requests} read-only requests.`, '');
  L.push('## Summary', '');
  L.push(`**${r.counts.high} high · ${r.counts.medium} medium · ${r.counts.info} info · ${r.counts.good} good**`, '');
  const top = r.findings.filter((f) => f.level === 'high' || f.level === 'medium');
  if (top.length) {
    L.push('Look at these first:', '');
    for (const f of top) L.push(`- ${BADGE[f.level]}: **${f.title}**. ${f.impact}`);
  } else {
    L.push('Nothing high or medium found from the outside. That is a good sign, not a clean bill of health: see "What this does not cover".');
  }
  L.push('');
  for (const [id, name] of SECTIONS) {
    const fs = r.findings.filter((f) => f.section === id);
    L.push(`## ${name}`, '');
    if (!fs.length) {
      L.push('_Nothing found._', '');
      continue;
    }
    L.push('| Level | What | Detail | Why it matters |', '|---|---|---|---|');
    for (const f of fs) {
      const where = f.where?.length ? `<br><sub>${esc(f.where.join('; '))}</sub>` : '';
      const pub = f.publicByDesign ? ' (public by design)' : '';
      L.push(`| ${BADGE[f.level]} | ${esc(f.title)}${pub} | \`${esc(f.detail)}\`${where} | ${esc(f.impact)} |`);
    }
    for (const f of fs.filter((x) => x.items?.length > 0 && x.section === 'routes' && x.level === 'info' && x.items.length <= 300)) {
      L.push('', `<details><summary>All ${f.items.length} routes</summary>`, '', f.items.map((i) => `\`${esc(i)}\``).join(' · '), '', '</details>');
    }
    if (id === 'services' && r.otherHosts.length) {
      L.push('', `Other hosts named in your code: ${r.otherHosts.slice(0, 30).map((h) => `\`${h}\``).join(', ')}${r.otherHosts.length > 30 ? ' …' : ''}`);
    }
    L.push('');
  }
  L.push('## What this does not cover', '');
  L.push('This is an outside-in map from the public pages and files any visitor\'s browser downloads. It does not sign in, test your database access rules, try passwords, or look at your server code. "Not found" here does not mean "not there".', '');
  L.push('---', '', CTA, '');
  return L.join('\n');
}

const C = {
  high: '\x1b[31m', medium: '\x1b[33m', info: '\x1b[90m', good: '\x1b[32m', bold: '\x1b[1m', dim: '\x1b[2m', reset: '\x1b[0m', cyan: '\x1b[36m',
};

export function toTerminal(r, { color = true } = {}) {
  const c = (k, s) => (color ? C[k] + s + C.reset : s);
  const L = [];
  L.push(c('bold', `App Recon · ${r.finalUrl}`));
  L.push(c('dim', `${r.pagesScanned} page(s), ${r.scriptsScanned} script file(s), ${r.requests} read-only requests`));
  L.push('');
  L.push(`${c('high', `${r.counts.high} high`)}  ${c('medium', `${r.counts.medium} medium`)}  ${c('info', `${r.counts.info} info`)}  ${c('good', `${r.counts.good} good`)}`);
  for (const [id, name] of SECTIONS) {
    const fs = r.findings.filter((f) => f.section === id);
    if (!fs.length) continue;
    L.push('', c('cyan', name));
    for (const f of fs) {
      const tag = { high: 'HIGH', medium: 'MED ', info: 'info', good: 'good' }[f.level];
      L.push(`  ${c(f.level, tag)}  ${f.title}${f.publicByDesign ? c('dim', ' (public by design)') : ''}`);
      const d = String(f.detail);
      L.push(c('dim', `        ${d.length > 110 ? d.slice(0, 107) + '...' : d}`));
      if (f.level === 'high' || f.level === 'medium') L.push(`        → ${f.impact}`);
    }
  }
  L.push('', c('dim', 'Outside-in only: no sign-in, no attacks. See the full report for details.'));
  L.push(c('dim', CTA));
  return L.join('\n');
}
