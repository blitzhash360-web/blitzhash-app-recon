// Polite, read-only HTTP fetcher with hard limits (requests, bytes, time, concurrency).
export const USER_AGENT =
  'blitzhash-app-recon/1.0 (+https://github.com/blitzhash360-web/blitzhash-app-recon; read-only)';

export function makeFetcher({
  timeoutMs = 10000,
  maxBytes = 5_000_000,
  maxRequests = 150,
  concurrency = 4,
  userAgent = USER_AGENT,
} = {}) {
  let active = 0;
  let count = 0;
  const queue = [];
  const cache = new Map();

  const acquire = () =>
    new Promise((resolve) => {
      const go = () => {
        active++;
        resolve();
      };
      if (active < concurrency) go();
      else queue.push(go);
    });
  const release = () => {
    active--;
    const next = queue.shift();
    if (next) next();
  };

  async function readCapped(res) {
    if (!res.body) return { text: '', truncated: false };
    const reader = res.body.getReader();
    const chunks = [];
    let size = 0;
    let truncated = false;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > maxBytes) {
        chunks.push(value.subarray(0, value.length - (size - maxBytes)));
        truncated = true;
        await reader.cancel().catch(() => {});
        break;
      }
      chunks.push(value);
    }
    return { text: Buffer.concat(chunks.map((c) => Buffer.from(c))).toString('utf8'), truncated };
  }

  async function get(url) {
    if (cache.has(url)) return cache.get(url);
    const p = (async () => {
      if (count >= maxRequests) return { url, status: 0, error: 'request budget reached', body: '', headers: {} };
      count++;
      await acquire();
      try {
        const res = await fetch(url, {
          method: 'GET',
          redirect: 'follow',
          headers: { 'user-agent': userAgent, accept: '*/*' },
          signal: AbortSignal.timeout(timeoutMs),
        });
        const { text, truncated } = await readCapped(res);
        return {
          url,
          finalUrl: res.url || url,
          redirected: res.redirected,
          status: res.status,
          headers: Object.fromEntries(res.headers.entries()),
          body: text,
          truncated,
        };
      } catch (err) {
        return { url, status: 0, error: String(err?.cause?.code || err?.name || err), body: '', headers: {} };
      } finally {
        release();
      }
    })();
    cache.set(url, p);
    return p;
  }

  return { get, stats: () => ({ requests: count }) };
}
