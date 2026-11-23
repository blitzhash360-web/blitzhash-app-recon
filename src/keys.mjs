import { createHash } from 'node:crypto';

// Key / credential detection. Values are never printed in full: see mask().

export function mask(value) {
  const v = String(value);
  const keep = Math.min(8, Math.max(3, Math.floor(v.length / 6)));
  return `${v.slice(0, keep)}…(${v.length} chars)`;
}

function decodeJwtPayload(token) {
  try {
    const part = token.split('.')[1];
    return JSON.parse(Buffer.from(part.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8'));
  } catch {
    return null;
  }
}

// level: high = should never be public; medium = worth a look; info = public by design.
const RULES = [
  { id: 'private-key', re: /-----BEGIN (?:RSA |EC |OPENSSH |DSA |ENCRYPTED )?PRIVATE KEY-----/g, level: 'high',
    what: 'A private key block',
    impact: 'Whoever holds a private key can impersonate your server or sign things as you.' },
  { id: 'stripe-secret', re: /\b(?:sk|rk)_live_[0-9a-zA-Z]{16,}/g, level: 'high',
    what: 'A Stripe live secret key',
    impact: 'A stranger could issue refunds, read customer and payment data, or create charges on your Stripe account.' },
  { id: 'stripe-secret-test', re: /\b(?:sk|rk)_test_[0-9a-zA-Z]{16,}/g, level: 'medium',
    what: 'A Stripe test secret key',
    impact: 'Test mode only, but it shows secret keys are reaching the browser. The live key may follow the same path.' },
  { id: 'supabase-secret', re: /\bsb_secret_[A-Za-z0-9_-]{20,}/g, level: 'high',
    what: 'A Supabase secret key',
    impact: 'Secret keys skip your database access rules. A stranger could read, change or delete every row.' },
  { id: 'anthropic', re: /\bsk-ant-[A-Za-z0-9_-]{20,}/g, level: 'high',
    what: 'An Anthropic API key',
    impact: 'A stranger could run up your AI bill or use your account for their own app.' },
  { id: 'openai', re: /\bsk-(?:proj-|svcacct-|admin-)?[A-Za-z0-9_-]{32,}/g, level: 'high',
    what: 'An OpenAI-style API key',
    impact: 'A stranger could run up your AI bill or use your account for their own app.' },
  { id: 'aws-access-key', re: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g, level: 'high',
    what: 'An AWS access key ID',
    impact: 'If its secret half is nearby (it often is), a stranger gets into your AWS account and bill.' },
  { id: 'github-token', re: /\b(?:gh[pousr]_[A-Za-z0-9]{36}|github_pat_[A-Za-z0-9_]{40,})\b/g, level: 'high',
    what: 'A GitHub token',
    impact: 'A stranger could read or change your code, including private repositories.' },
  { id: 'slack-token', re: /\bxox[abprs]-[A-Za-z0-9-]{10,}/g, level: 'high',
    what: 'A Slack token', impact: 'A stranger could read or post messages in your workspace.' },
  { id: 'sendgrid', re: /\bSG\.[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{30,}/g, level: 'high',
    what: 'A SendGrid API key', impact: 'A stranger could send email as your domain (phishing your own users).' },
  { id: 'groq', re: /\bgsk_[A-Za-z0-9]{40,}/g, level: 'high',
    what: 'A Groq API key', impact: 'A stranger could run up your AI bill.' },
  { id: 'huggingface', re: /\bhf_[A-Za-z0-9]{30,}/g, level: 'high',
    what: 'A Hugging Face token', impact: 'A stranger could use your account and any private models or data.' },
  { id: 'replicate', re: /\br8_[A-Za-z0-9]{30,}/g, level: 'high',
    what: 'A Replicate API token', impact: 'A stranger could run up your AI bill.' },
  { id: 'mapbox-secret', re: /\bsk\.eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{10,}/g, level: 'high',
    what: 'A Mapbox secret token', impact: 'A stranger could change your Mapbox account and run up usage.' },
  { id: 'db-url', re: /\b(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?|rediss?):\/\/[^\s:@"'`/]+:[^\s@"'`]{3,}@[^\s"'`]+/g, level: 'high',
    what: 'A database connection string with a password',
    impact: 'A stranger could connect straight to your database and read or wipe it.' },
  { id: 'gcp-service-account', re: /"private_key_id"\s*:\s*"[a-f0-9]{20,}"/g, level: 'high',
    what: 'A Google Cloud service-account key', impact: 'A stranger could act as your cloud project.' },
  // Public by design (still listed, so the founder knows what is out there).
  { id: 'stripe-publishable', re: /\bpk_(?:live|test)_[0-9a-zA-Z]{16,}/g, level: 'info', publicByDesign: true,
    what: 'A Stripe publishable key', impact: 'Meant to be public. It can only start checkouts, not move money.' },
  { id: 'supabase-publishable', re: /\bsb_publishable_[A-Za-z0-9_-]{20,}/g, level: 'info', publicByDesign: true,
    what: 'A Supabase publishable key',
    impact: 'Meant to be public. Your data is only as safe as your database access rules.' },
  { id: 'google-api-key', re: /\bAIza[0-9A-Za-z_-]{35}\b/g, level: 'info', publicByDesign: true,
    what: 'A Google / Firebase browser key',
    impact: 'Usually public by design. It matters if it is unrestricted, because others can bill usage to you.' },
  { id: 'sentry-dsn', re: /https:\/\/[a-f0-9]{32}@o?[0-9a-z.-]*ingest[0-9a-z.-]*sentry\.io\/\d+/g, level: 'info', publicByDesign: true,
    what: 'A Sentry DSN', impact: 'Meant to be public. Others can send junk error reports, nothing more.' },
  { id: 'mapbox-public', re: /\bpk\.eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{10,}/g, level: 'info', publicByDesign: true,
    what: 'A Mapbox public token', impact: 'Meant to be public. Worth limiting to your own domain.' },
];

const JWT_RE = /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g;

export function findKeys(text, where) {
  const out = [];
  const seen = new Set();
  const push = (f) => {
    const k = f.rule + '|' + f.value;
    if (seen.has(k)) return;
    seen.add(k);
    out.push(f);
  };
  for (const r of RULES) {
    for (const m of text.matchAll(r.re)) {
      // Skip obvious placeholders.
      if (/x{8,}|your[_-]?key|example|placeholder|\.\.\./i.test(m[0])) continue;
      push({ rule: r.id, level: r.level, publicByDesign: !!r.publicByDesign, what: r.what, impact: r.impact, value: m[0], where });
    }
  }
  for (const m of text.matchAll(JWT_RE)) {
    if (m[0].startsWith('eyJ') && /\bpk\.$|\bsk\.$/.test(text.slice(Math.max(0, m.index - 3), m.index))) continue;
    const p = decodeJwtPayload(m[0]);
    if (!p) continue;
    const role = p.role || p.user_role;
    if (role === 'service_role') {
      push({ rule: 'supabase-service-role', level: 'high', publicByDesign: false, value: m[0], where,
        what: 'A Supabase service_role key',
        impact: 'This key skips every database access rule. A stranger could read, change or delete all your data.' });
    } else if (role === 'anon') {
      push({ rule: 'supabase-anon', level: 'info', publicByDesign: true, value: m[0], where,
        what: 'A Supabase anon key',
        impact: 'Meant to be public. Your data is only as safe as your database access rules.' });
    } else if (p.sub || p.email) {
      push({ rule: 'user-session-jwt', level: 'medium', publicByDesign: false, value: m[0], where,
        what: 'A signed-in user token baked into public code',
        impact: 'Anyone who copies it may act as that user until it expires.' });
    }
  }
  return out.map(({ value, ...f }) => ({
    ...f,
    masked: mask(value),
    fingerprint: createHash('sha256').update(value).digest('hex').slice(0, 12),
  }));
}
