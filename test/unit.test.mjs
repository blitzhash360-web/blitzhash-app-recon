import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findKeys, mask } from '../src/keys.mjs';
import { extractApiPaths, extractStorage, extractChunkRefs, parseRobots, extractRoutes, sourceMapRef } from '../src/extract.mjs';
import { identifyService } from '../src/services.mjs';
import { sameAsBaseline } from '../src/leftovers.mjs';

const b64u = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt = (p) => `${b64u({ alg: 'HS256' })}.${b64u(p)}.${'s'.repeat(43)}`;

test('service_role JWT is high, anon JWT is public by design', () => {
  const ks = findKeys(`a="${jwt({ role: 'service' + '_role' })}" b="${jwt({ role: 'anon' })}"`, 'x');
  assert.equal(ks.find((k) => k.rule === 'supabase-service-role').level, 'high');
  const anon = ks.find((k) => k.rule === 'supabase-anon');
  assert.equal(anon.level, 'info');
  assert.equal(anon.publicByDesign, true);
});

test('keys are never returned in full', () => {
  const key = 'sk_' + 'live_' + 'A1b2C3d4E5f6G7h8I9j0K1l2';
  const [k] = findKeys(`const s="${key}"`, 'x');
  assert.equal(k.level, 'high');
  assert.ok(!JSON.stringify(k).includes(key));
  assert.match(mask(key), /…\(\d+ chars\)$/);
});

test('placeholders are ignored', () => {
  assert.equal(findKeys('OPENAI_API_KEY="sk-proj-xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"', 'x').length, 0);
});

test('publishable Stripe key is info', () => {
  const [k] = findKeys('pk_' + 'test_' + 'abcdefghijklmnop1234', 'x');
  assert.equal(k.level, 'info');
});

test('API paths, routes, chunks, source maps', () => {
  assert.deepEqual(extractApiPaths('fetch("/api/users");fetch(`/rest/v1/x?select=*`);"/about"').sort(), ['/api/users', '/rest/v1/x']);
  assert.deepEqual(extractRoutes('{path:"/admin"},{path:"/"}').sort(), ['/', '/admin']);
  assert.ok(extractChunkRefs('import("./c-1.js")', 'https://a.test/assets/app.js').includes('https://a.test/assets/c-1.js'));
  assert.equal(extractChunkRefs('import("https://cdn.other/x.js")', 'https://a.test/app.js').length, 0);
  assert.equal(sourceMapRef('x\n//# sourceMappingURL=app.js.map\n'), 'app.js.map');
});

test('storage buckets', () => {
  const s = extractStorage('"https://my-bucket.s3.us-east-1.amazonaws.com/a.png" storageBucket: "proj.appspot.com"');
  assert.equal(s.find((x) => x.provider === 'AWS S3').listUrl, 'https://my-bucket.s3.amazonaws.com/');
  assert.ok(s.some((x) => x.provider === 'Firebase Storage'));
});

test('robots', () => {
  const r = parseRobots('User-agent: *\nDisallow: /admin\nDisallow: /\nSitemap: https://a.test/s.xml');
  assert.deepEqual(r, { disallow: ['/admin'], sitemaps: ['https://a.test/s.xml'] });
});

test('services', () => {
  assert.equal(identifyService('api.openai.com').kind, 'AI provider');
  assert.equal(identifyService('abc.supabase.co').name, 'Supabase');
  assert.equal(identifyService('supabase.com'), null);
});

test('SPA catch-all is not a finding', () => {
  const shell = { status: 200, body: '<html>'.padEnd(500, 'x') };
  assert.ok(sameAsBaseline({ status: 200, body: shell.body }, shell));
  assert.ok(!sameAsBaseline({ status: 200, body: 'ref: refs/heads/main' }, shell));
});
