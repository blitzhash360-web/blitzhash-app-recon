// Pure text extractors (no network). Regex-based on purpose: fast, dependency-free,
// and good enough for a first-pass exposure map.

export function safeUrl(u, base) {
  try {
    return new URL(u, base);
  } catch {
    return null;
  }
}

export function extractScriptSrcs(html, base) {
  const out = new Set();
  for (const m of html.matchAll(/<script\b[^>]*\bsrc\s*=\s*["']([^"']+)["'][^>]*>/gi)) {
    const u = safeUrl(m[1], base);
    if (u) out.add(u.href);
  }
  for (const m of html.matchAll(/<link\b[^>]*>/gi)) {
    const tag = m[0];
    if (!/rel\s*=\s*["'](?:modulepreload|preload|prefetch)["']/i.test(tag)) continue;
    if (/rel\s*=\s*["'](?:preload|prefetch)["']/i.test(tag) && !/as\s*=\s*["']script["']/i.test(tag)) continue;
    const h = tag.match(/href\s*=\s*["']([^"']+)["']/i);
    const u = h && safeUrl(h[1], base);
    if (u) out.add(u.href);
  }
  return [...out];
}

export function extractInlineScripts(html) {
  const out = [];
  for (const m of html.matchAll(/<script\b(?![^>]*\bsrc\s*=)[^>]*>([\s\S]*?)<\/script>/gi)) {
    if (m[1].trim()) out.push(m[1]);
  }
  return out;
}

export function extractLinks(html, base) {
  const out = new Set();
  for (const m of html.matchAll(/<(?:a|form|iframe|area)\b[^>]*\b(?:href|action|src)\s*=\s*["']([^"'#]+)["']/gi)) {
    if (/^(mailto|tel|javascript|data):/i.test(m[1])) continue;
    const u = safeUrl(m[1], base);
    if (u) out.add(u.href.split('#')[0]);
  }
  return [...out];
}

export function extractAbsoluteUrls(text) {
  const out = new Set();
  for (const m of text.matchAll(/\b(?:https?|wss?):\/\/[A-Za-z0-9.-]+(?::\d+)?(?:\/[^\s"'`<>\\)(,]*)?/g)) {
    let u = m[0].replace(/[.;:]+$/, '');
    if (u.includes('${')) u = u.slice(0, u.indexOf('${'));
    const p = safeUrl(u);
    if (p && p.hostname.includes('.') || p?.hostname === 'localhost') out.add(p.href);
  }
  return [...out];
}

// Relative API-looking paths inside JS: "/api/users", `/rest/v1/profiles`, "/functions/v1/x"
const API_PATH =
  /["'`](\/(?:api|v\d+|graphql|gql|trpc|rest|functions|rpc|auth|internal|webhooks?|ajax|wp-json)(?:\/[\w\-.:{}$]*)*)["'`?]/g;

export function extractApiPaths(text) {
  const out = new Set();
  for (const m of text.matchAll(API_PATH)) {
    let p = m[1];
    if (p.includes('${')) p = p.slice(0, p.indexOf('${')).replace(/\/$/, '') + '/…';
    if (p.length > 2 && p.length < 160) out.add(p);
  }
  return [...out];
}

// Client-side routes: React Router `path: "/x"`, Next.js build manifest keys, Vue routes.
export function extractRoutes(text) {
  const out = new Set();
  for (const m of text.matchAll(/\bpath\s*:\s*["'`](\/[\w\-/:.*[\]]*)["'`]/g)) out.add(m[1]);
  for (const m of text.matchAll(/"(\/[\w\-/[\].]*)"\s*:\s*\[/g)) {
    if (!/\.(js|css|map)$/.test(m[1])) out.add(m[1]);
  }
  for (const m of text.matchAll(/<Route\b[^>]*\bpath\s*=\s*["'](\/[^"']*)["']/g)) out.add(m[1]);
  return [...out].filter((r) => r.length < 120);
}

// Lazily loaded JS chunks referenced from a bundle (Vite/webpack/Next).
export function extractChunkRefs(js, scriptUrl) {
  const out = new Set();
  const origin = new URL(scriptUrl).origin;
  for (const m of js.matchAll(/["'`]((?:\.{1,2}\/|\/)?(?:[\w\-.@]+\/)*[\w\-.@]+\.m?js)["'`]/g)) {
    const ref = m[1];
    if (!/[/.]/.test(ref) || ref.length > 200) continue;
    const candidates = ref.startsWith('/')
      ? [new URL(ref, origin)]
      : ref.startsWith('.')
        ? [new URL(ref, scriptUrl)]
        : [new URL(ref, scriptUrl), new URL('/' + ref, origin)];
    for (const c of candidates) if (c.origin === origin) out.add(c.href);
  }
  return [...out];
}

export function sourceMapRef(js, headers = {}) {
  const h = headers['sourcemap'] || headers['x-sourcemap'];
  if (h) return h;
  const m = js.match(/\/\/[#@]\s*sourceMappingURL=([^\s'"]+)\s*$/m);
  if (m && !m[1].startsWith('data:')) return m[1];
  return null;
}

export function parseRobots(text) {
  const disallow = new Set();
  const sitemaps = new Set();
  for (const line of text.split(/\r?\n/)) {
    const d = line.match(/^\s*disallow\s*:\s*(\S+)/i);
    if (d && d[1] !== '/') disallow.add(d[1]);
    const s = line.match(/^\s*sitemap\s*:\s*(\S+)/i);
    if (s) sitemaps.add(s[1]);
  }
  return { disallow: [...disallow], sitemaps: [...sitemaps] };
}

export function parseSitemap(xml, base) {
  return [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)].map((m) => safeUrl(m[1], base)?.href).filter(Boolean);
}

const STORAGE = [
  { provider: 'AWS S3', re: /https?:\/\/([a-z0-9][a-z0-9.-]{1,61}[a-z0-9])\.s3(?:[.-][a-z0-9-]+)?\.amazonaws\.com/gi,
    list: (b) => `https://${b}.s3.amazonaws.com/` },
  { provider: 'AWS S3', re: /https?:\/\/s3(?:[.-][a-z0-9-]+)?\.amazonaws\.com\/([a-z0-9][a-z0-9.-]{1,61}[a-z0-9])\//gi,
    list: (b) => `https://${b}.s3.amazonaws.com/` },
  { provider: 'Google Cloud Storage', re: /https?:\/\/storage\.googleapis\.com\/([a-z0-9][a-z0-9._-]{1,61}[a-z0-9])\//gi,
    list: (b) => `https://storage.googleapis.com/${b}` },
  { provider: 'Firebase Storage', re: /firebasestorage\.googleapis\.com\/v0\/b\/([a-z0-9._-]+)\//gi, list: null },
  { provider: 'Firebase Storage', re: /["']?storageBucket["']?\s*:\s*["']([a-z0-9._-]+\.(?:appspot\.com|firebasestorage\.app))["']/gi, list: null },
  { provider: 'Azure Blob', re: /https?:\/\/([a-z0-9]{3,24})\.blob\.core\.windows\.net\/([a-z0-9-]{3,63})/gi,
    list: (a, c) => `https://${a}.blob.core.windows.net/${c}?restype=container&comp=list` },
  { provider: 'DigitalOcean Spaces', re: /https?:\/\/([a-z0-9-]{3,63})\.([a-z0-9]+)\.digitaloceanspaces\.com/gi,
    list: (b, r) => `https://${b}.${r}.digitaloceanspaces.com/` },
  { provider: 'Cloudflare R2 (public)', re: /https?:\/\/(pub-[a-f0-9]{32})\.r2\.dev/gi, list: null },
  { provider: 'Supabase Storage (public bucket)', re: /https?:\/\/([a-z0-9]{20})\.supabase\.co\/storage\/v1\/object\/public\/([\w-]+)/gi, list: null },
];

export function extractStorage(text) {
  const out = new Map();
  for (const s of STORAGE) {
    for (const m of text.matchAll(s.re)) {
      const name = m[2] && !s.provider.startsWith('DigitalOcean') ? `${m[1]}/${m[2]}` : m[1];
      const key = s.provider + '|' + name;
      if (out.has(key) || /\$\{|example/i.test(name)) continue;
      out.set(key, { provider: s.provider, bucket: name, listUrl: s.list ? s.list(m[1], m[2]) : null });
    }
  }
  return [...out.values()];
}

const SENSITIVE = /(^|\/)(admin|administrator|dashboard|internal|staff|debug|test|testing|staging|dev|backup|backups|config|setup|install|billing|superuser|root|manage|manager|console|swagger|graphql|phpmyadmin|wp-admin|private|secret|export|uploads|reports)(\/|$|[-_.])/i;
export const looksSensitive = (p) => SENSITIVE.test(p);
