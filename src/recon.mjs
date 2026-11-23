import { makeFetcher } from './fetcher.mjs';
import { findKeys } from './keys.mjs';
import { identifyService, isNoiseHost } from './services.mjs';
import {
  extractScriptSrcs, extractInlineScripts, extractLinks, extractAbsoluteUrls, extractApiPaths,
  extractRoutes, extractChunkRefs, sourceMapRef, parseRobots, parseSitemap, extractStorage, looksSensitive, safeUrl,
} from './extract.mjs';
import { PATHS, DEBUG_PAGE, sameAsBaseline } from './leftovers.mjs';

const LEVELS = ['high', 'medium', 'info', 'good'];

export async function recon(target, opts = {}) {
  const {
    maxPages = 8, maxScripts = 40, checkStorage = false, checkLeftovers = true, fetcher = makeFetcher(opts),
  } = opts;
  const startUrl = new URL(/^https?:\/\//i.test(target) ? target : `https://${target}`);
  const origin = startUrl.origin;
  const findings = [];
  const add = (f) => findings.push(f);

  const home = await fetcher.get(startUrl.href);
  if (!home.status) throw new Error(`Could not reach ${startUrl.href} (${home.error || 'no response'})`);
  const finalOrigin = new URL(home.finalUrl || startUrl.href).origin;
  const sameSite = (u) => {
    const p = safeUrl(u);
    return p && (p.origin === origin || p.origin === finalOrigin);
  };

  // 1. Pages: homepage + a few same-site links.
  const pages = [home];
  const links = extractLinks(home.body, home.finalUrl).filter(sameSite);
  const pageQueue = links.filter((u) => !/\.(png|jpe?g|gif|svg|webp|ico|pdf|zip|css|js|mp4|woff2?)$/i.test(new URL(u).pathname));
  for (const u of pageQueue.slice(0, Math.max(0, maxPages - 1))) {
    const r = await fetcher.get(u);
    if (r.status === 200 && /html/i.test(r.headers['content-type'] || '')) pages.push(r);
  }
  const allLinks = new Set(links.map((u) => new URL(u).pathname));
  for (const p of pages.slice(1)) extractLinks(p.body, p.finalUrl).filter(sameSite).forEach((u) => allLinks.add(new URL(u).pathname));

  // 2. Scripts: <script src>, modulepreload, inline, then one level of lazy chunks.
  const scriptUrls = new Set();
  const inline = [];
  for (const p of pages) {
    extractScriptSrcs(p.body, p.finalUrl).forEach((u) => scriptUrls.add(u));
    extractInlineScripts(p.body).forEach((s) => inline.push({ where: `inline <script> on ${new URL(p.finalUrl).pathname}`, text: s }));
  }
  const scripts = [];
  const fetchScripts = async (urls) => {
    for (const u of urls) {
      if (scripts.length >= maxScripts) break;
      if (scripts.some((s) => s.url === u)) continue;
      if (!sameSite(u)) { scripts.push({ url: u, external: true, body: '' }); continue; }
      const r = await fetcher.get(u);
      if (r.status === 200 && !/^\s*</.test(r.body.slice(0, 50))) scripts.push({ url: u, body: r.body, headers: r.headers });
    }
  };
  await fetchScripts([...scriptUrls]);
  const chunkRefs = new Set();
  for (const s of scripts.filter((x) => !x.external)) extractChunkRefs(s.body, s.url).forEach((u) => chunkRefs.add(u));
  await fetchScripts([...chunkRefs].filter((u) => !scriptUrls.has(u)).slice(0, maxScripts));
  const ownScripts = scripts.filter((s) => !s.external);

  const texts = [
    ...pages.map((p) => ({ where: `page ${new URL(p.finalUrl).pathname}`, text: p.body })),
    ...inline,
    ...ownScripts.map((s) => ({ where: `script ${new URL(s.url).pathname}`, text: s.body })),
  ];

  // 3. Keys and config.
  const keySeen = new Map();
  for (const t of texts) {
    for (const k of findKeys(t.text, t.where)) {
      const prev = keySeen.get(k.fingerprint);
      if (prev) { if (!prev.where.includes(k.where)) prev.where.push(k.where); continue; }
      const f = { section: 'keys', level: k.level, title: k.what, detail: k.masked, impact: k.impact,
        publicByDesign: k.publicByDesign, where: [k.where], rule: k.rule };
      keySeen.set(k.fingerprint, f);
      add(f);
    }
  }

  // 4. Services, endpoints, routes, storage.
  const hosts = new Map();
  const apiPaths = new Set();
  const routes = new Set();
  const storage = new Map();
  for (const s of scripts.filter((x) => x.external)) {
    const host = new URL(s.url).hostname;
    const svc = identifyService(host);
    if (!svc) continue;
    const h = hosts.get(host) || { host, service: svc, where: new Set(), samples: new Set() };
    h.where.add('third-party <script> tag');
    hosts.set(host, h);
  }
  for (const t of texts) {
    for (const u of extractAbsoluteUrls(t.text)) {
      const p = new URL(u);
      const host = p.hostname;
      const svc = identifyService(host);
      if (!svc && isNoiseHost(host)) continue;
      if (!svc && (p.origin === origin || p.origin === finalOrigin)) continue;
      const h = hosts.get(host) || { host, service: svc, where: new Set(), samples: new Set() };
      h.where.add(t.where);
      if (h.samples.size < 3 && p.pathname.length > 1) h.samples.add(p.pathname.slice(0, 80));
      hosts.set(host, h);
    }
    extractApiPaths(t.text).forEach((x) => apiPaths.add(x));
    if (t.where.startsWith('script') || t.where.startsWith('inline')) extractRoutes(t.text).forEach((x) => routes.add(x));
    for (const s of extractStorage(t.text)) storage.set(s.provider + s.bucket, s);
  }

  const aiKeyFound = findings.some((f) => f.section === 'keys' && ['openai', 'anthropic', 'groq', 'replicate'].includes(f.rule));
  for (const h of hosts.values()) {
    if (!h.service) continue;
    let level = h.service.level;
    if (h.service.kind === 'AI provider' && aiKeyFound) level = 'high';
    if (h.service.kind === 'AI provider' && /^(localhost|127)/.test(h.host)) level = 'info';
    add({ section: 'services', level, title: `${h.service.name} (${h.service.kind})`, detail: h.host,
      impact: h.service.note, where: [...h.where].slice(0, 3) });
  }
  const STORAGE_HOST = /(\.s3[.-]?[a-z0-9-]*\.amazonaws\.com|blob\.core\.windows\.net|digitaloceanspaces\.com|\.r2\.dev|storage\.googleapis\.com|firebasestorage\.googleapis\.com)$/;
  const otherHosts = [...hosts.values()].filter((h) => !h.service && !STORAGE_HOST.test(h.host)).map((h) => h.host).sort();

  if (apiPaths.size) {
    const list = [...apiPaths].sort();
    const sensitive = list.filter(looksSensitive);
    add({ section: 'endpoints', level: sensitive.length ? 'medium' : 'info',
      title: `Your JavaScript names ${list.length} backend endpoint${list.length === 1 ? '' : 's'}`,
      detail: list.slice(0, 25).join(', ') + (list.length > 25 ? ` … +${list.length - 25} more` : ''),
      impact: sensitive.length
        ? `Anyone can call these directly, outside your UI. ${sensitive.length} sound sensitive (${sensitive.slice(0, 4).join(', ')}): each must check who is asking on the server, not just hide the button.`
        : 'Anyone can call these directly, outside your UI. Each one must check who is asking on the server.',
      items: list });
  }

  // 5. Routes: links, JS routes, robots, sitemap.
  const robotsRes = await fetcher.get(new URL('/robots.txt', finalOrigin).href);
  const robots = robotsRes.status === 200 && !/<html/i.test(robotsRes.body) ? parseRobots(robotsRes.body) : { disallow: [], sitemaps: [] };
  let sitemapUrls = [];
  const smList = (robots.sitemaps.length ? robots.sitemaps : ['/sitemap.xml']).map((x) => safeUrl(x, finalOrigin)?.href).filter(Boolean);
  for (const sm of smList.slice(0, 2)) {
    if (!sameSite(sm)) continue;
    const r = await fetcher.get(sm);
    if (r.status === 200 && /<urlset|<sitemapindex/i.test(r.body)) sitemapUrls.push(...parseSitemap(r.body, finalOrigin));
  }
  sitemapUrls = [...new Set(sitemapUrls)];
  const allRoutes = new Set([...routes, ...allLinks, ...robots.disallow]);
  sitemapUrls.forEach((u) => { const p = safeUrl(u); if (p) allRoutes.add(p.pathname); });
  const sensitiveRoutes = [...allRoutes].filter(looksSensitive).sort();
  add({ section: 'routes', level: 'info',
    title: `${allRoutes.size} pages and routes are discoverable without signing in`,
    detail: `${allLinks.size} linked, ${routes.size} named in JavaScript, ${sitemapUrls.length} in the sitemap, ${robots.disallow.length} listed in robots.txt`,
    impact: 'This is the map a stranger starts from. Hidden pages are not private pages.', items: [...allRoutes].sort() });
  if (sensitiveRoutes.length) {
    add({ section: 'routes', level: 'medium',
      title: `${sensitiveRoutes.length} sensitive-sounding route${sensitiveRoutes.length === 1 ? '' : 's'} a stranger can find`,
      detail: sensitiveRoutes.slice(0, 20).join(', '),
      impact: 'Names like admin, internal or debug are the first places people look. Each must refuse strangers on the server.',
      items: sensitiveRoutes });
  }
  if (robots.disallow.length) {
    add({ section: 'routes', level: 'info', title: 'robots.txt lists paths you would rather hide',
      detail: robots.disallow.slice(0, 15).join(', '),
      impact: 'robots.txt asks search engines to stay away. People read it too, as a list of interesting places.' });
  }

  // 6. Storage.
  for (const s of storage.values()) {
    const f = { section: 'storage', level: 'info', title: `${s.provider} bucket referenced`, detail: s.bucket,
      impact: 'Files here are served to anyone with the link. Make sure nothing private shares the bucket.' };
    if (checkStorage && s.listUrl) {
      const r = await fetcher.get(s.listUrl);
      if (r.status === 200 && /<ListBucketResult|<EnumerationResults|"kind"\s*:\s*"storage#objects"/.test(r.body)) {
        f.level = 'high';
        f.title = `Anyone can list every file in your ${s.provider} bucket`;
        f.impact = 'A stranger can download the full file list, then every file: uploads, exports, backups.';
      } else {
        f.detail += ' (file listing is not public)';
      }
    }
    add(f);
  }

  // 7. Developer leftovers: source maps, debug pages, well-known files.
  const maps = [];
  for (const s of ownScripts.slice(0, 15)) {
    const ref = sourceMapRef(s.body, s.headers);
    if (!ref) continue;
    const mapUrl = new URL(ref, s.url).href;
    if (!sameSite(mapUrl)) continue;
    const r = await fetcher.get(mapUrl);
    if (r.status === 200 && /"sources"\s*:/.test(r.body.slice(0, 200000))) {
      let files = 0;
      try { files = JSON.parse(r.body).sources?.length || 0; } catch { files = (r.body.match(/"sources"\s*:\s*\[([^\]]*)\]/)?.[1].split(',').length) || 0; }
      maps.push({ script: new URL(s.url).pathname, files, hasContent: /"sourcesContent"\s*:/.test(r.body) });
    }
  }
  if (maps.length) {
    const total = maps.reduce((a, m) => a + m.files, 0);
    add({ section: 'leftovers', level: maps.some((m) => m.hasContent) ? 'medium' : 'info',
      title: 'Your original source code is downloadable (source maps)',
      detail: `${maps.length} map file${maps.length === 1 ? '' : 's'}, ${total} source files${maps.some((m) => m.hasContent) ? ', with full code inside' : ''}`,
      impact: 'A stranger reads your app the way your team does: comments, internal names, hidden features and logic.',
      where: maps.map((m) => m.script).slice(0, 5) });
  }

  if (checkLeftovers) {
    const baseline = await fetcher.get(new URL(`/blitzhash-recon-${Date.now().toString(36)}-404`, finalOrigin).href);
    for (const [re, label] of DEBUG_PAGE) {
      if (re.test(baseline.body)) {
        add({ section: 'leftovers', level: 'high', title: label, detail: 'seen on your normal "page not found" response',
          impact: 'Error pages that show code, file paths or settings give a stranger a guided tour of your server.' });
        break;
      }
    }
    const results = await Promise.all(PATHS.map(async (p) => [p, await fetcher.get(new URL(p.path, finalOrigin).href)]));
    for (const [p, r] of results) {
      if (!r.status || r.status >= 400 && p.path !== '/graphql') continue;
      if (r.status >= 500) continue;
      if (sameAsBaseline(r, baseline)) continue;
      if (r.redirected && new URL(r.finalUrl).pathname !== p.path) continue;
      if (!p.test(r.body, r)) continue;
      add({ section: 'leftovers', level: p.level, title: p.title, detail: p.path, impact: p.impact });
    }
  }

  findings.sort((a, b) => LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level));
  const counts = Object.fromEntries(LEVELS.map((l) => [l, findings.filter((f) => f.level === l).length]));
  return {
    target: startUrl.href,
    finalUrl: home.finalUrl,
    scannedAt: new Date().toISOString(),
    requests: fetcher.stats().requests,
    pagesScanned: pages.length,
    scriptsScanned: ownScripts.length,
    externalScripts: scripts.filter((s) => s.external).map((s) => new URL(s.url).hostname),
    otherHosts,
    counts,
    findings,
  };
}
