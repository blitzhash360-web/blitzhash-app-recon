// Demo "vibe-coded" app with typical exposures. All keys are FAKE and generated at
// runtime (never stored in this repo), so secret scanners and push protection stay quiet.
import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';

const rnd = (n) => randomBytes(n).toString('base64').replace(/[^A-Za-z0-9]/g, '').padEnd(n, 'x').slice(0, n);
const b64u = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt = (payload) => `${b64u({ alg: 'HS256', typ: 'JWT' })}.${b64u(payload)}.${rnd(43)}`;

export function makeFixture({ leaky = true } = {}) {
  const ref = 'abcdefghijklmnopqrst';
  const anon = jwt({ iss: 'supabase', ref, role: 'anon', iat: 1700000000, exp: 2000000000 });
  const service = jwt({ iss: 'supabase', ref, role: 'service' + '_role', iat: 1700000000, exp: 2000000000 });
  const openai = 'sk-' + 'proj-' + rnd(48);
  const stripePk = 'pk_' + 'live_' + rnd(24);

  const appJs = leaky
    ? `// fixture bundle
const SUPABASE_URL = "https://${ref}.supabase.co";
const SUPABASE_ANON_KEY = "${anon}";
const ADMIN_KEY = "${service}";
const OPENAI_KEY = "${openai}";
const STRIPE_PK = "${stripePk}";
const routes = [{ path: "/dashboard" }, { path: "/admin/users" }, { path: "/pricing" }];
export async function ask(q){ return fetch("https://api.openai.com/v1/chat/completions",{method:"POST",headers:{Authorization:"Bearer "+OPENAI_KEY},body:q}); }
export const listUsers = () => fetch("/api/admin/users");
export const me = () => fetch("/api/me");
const avatars = "https://demo-uploads-bucket.s3.amazonaws.com/avatars/";
const preview = "https://my-app-git-main.vercel.app";
import("./chunk-billing.js");
//# sourceMappingURL=app.js.map
`
    : `const SUPABASE_URL = "https://${ref}.supabase.co";
const SUPABASE_ANON_KEY = "${anon}";
const STRIPE_PK = "${stripePk}";
export const me = () => fetch("/api/me");
`;
  const chunk = `export const invoices = () => fetch("/api/internal/invoices");`;
  const map = JSON.stringify({ version: 3, sources: ['src/App.tsx', 'src/lib/admin.ts', 'src/lib/ai.ts'], sourcesContent: ['//', '//', '//'], mappings: '' });

  const spa = `<!doctype html><html><head><title>Demo App</title>
<script type="module" src="/assets/app.js"></script>
<script src="https://www.googletagmanager.com/gtag/js?id=G-TEST"></script>
</head><body><div id="root"></div><a href="/pricing">Pricing</a> <a href="/login">Log in</a></body></html>`;

  const files = {
    '/assets/app.js': ['application/javascript', appJs],
    '/robots.txt': ['text/plain', leaky ? 'User-agent: *\nDisallow: /admin\nDisallow: /internal-reports\nSitemap: /sitemap.xml\n' : 'User-agent: *\nAllow: /\n'],
    '/sitemap.xml': ['application/xml', '<?xml version="1.0"?><urlset><url><loc>/</loc></url><url><loc>/pricing</loc></url></urlset>'],
    '/.well-known/security.txt': ['text/plain', 'Contact: mailto:security@example.org\n'],
  };
  if (leaky) {
    files['/assets/chunk-billing.js'] = ['application/javascript', chunk];
    files['/assets/app.js.map'] = ['application/json', map];
    files['/.git/HEAD'] = ['text/plain', 'ref: refs/heads/main\n'];
    files['/openapi.json'] = ['application/json', '{"openapi": "3.0.0", "paths": {}}'];
  }

  return createServer((req, res) => {
    const path = new URL(req.url, 'http://x').pathname;
    if (req.method !== 'GET') { res.writeHead(405); return res.end(); }
    const f = files[path];
    if (f) { res.writeHead(200, { 'content-type': f[0] }); return res.end(f[1]); }
    // SPA catch-all: every unknown path returns the app shell with 200 (like Lovable/Vite hosts).
    res.writeHead(200, { 'content-type': 'text/html' });
    res.end(spa);
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const port = Number(process.env.PORT || 8787);
  makeFixture({ leaky: process.argv[2] !== 'clean' }).listen(port, '127.0.0.1', () =>
    console.log(`Demo app on http://127.0.0.1:${port}`));
}
