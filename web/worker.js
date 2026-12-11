// Landing Worker: serves the static site from ./dist and one read-only JSON route,
// GET /api/latest-signal, which returns a trimmed copy of the newest public live trigger
// from the production API. No secrets, no cookies, no user data; cached for 5 minutes.

const SIGNALS_URL = 'https://tradefolio-api.tradefolio-backend.workers.dev/v1/signals';
const GRADES = new Set(['EVIDENCE_QUALIFIED', 'NO_EDGE', 'INSUFFICIENT_EVIDENCE', 'PENDING']);
const RESOLUTIONS = new Set(['TP', 'SL', 'TIMEOUT', 'GAP', 'NO_FILL']);

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === '/api/latest-signal') {
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        return new Response('Method not allowed', { status: 405, headers: { allow: 'GET, HEAD' } });
      }
      return latestSignal(url, ctx);
    }
    return env.ASSETS.fetch(request);
  },
};

function json(body, status, cacheControl) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': cacheControl,
      'x-content-type-options': 'nosniff',
    },
  });
}

function pick(s) {
  if (!s || typeof s !== 'object') return null;
  const ts = Number(s.trigger_close_ts);
  if (!Number.isFinite(ts)) return null;
  const market = typeof s.market_id === 'string' && /^[A-Z]{2,6}-USD-1H$/.test(s.market_id) ? s.market_id : null;
  if (!market) return null;
  return {
    market_id: market,
    direction: s.direction === 'LONG' || s.direction === 'SHORT' ? s.direction : null,
    rule_name: typeof s.rule_name === 'string' ? s.rule_name.slice(0, 80) : null,
    evidence_grade: GRADES.has(s.evidence_grade) ? s.evidence_grade : null,
    trigger_close_ts: ts,
    resolution: RESOLUTIONS.has(s.resolution) ? s.resolution : null,
    record_hash: typeof s.record_hash === 'string' && /^[0-9a-f]{12,}$/.test(s.record_hash) ? s.record_hash.slice(0, 12) : null,
  };
}

async function latestSignal(url, ctx) {
  const cache = caches.default;
  const key = new Request(`${url.origin}/api/latest-signal`);
  const hit = await cache.match(key);
  if (hit) return hit;

  let latest = null;
  try {
    const upstream = await fetch(SIGNALS_URL, { headers: { accept: 'application/json' } });
    if (!upstream.ok) throw new Error(`upstream ${upstream.status}`);
    const data = await upstream.json();
    const list = Array.isArray(data && data.signals) ? data.signals : [];
    for (const raw of list) {
      const s = pick(raw);
      if (s && (!latest || s.trigger_close_ts > latest.trigger_close_ts)) latest = s;
    }
  } catch {
    return json({ signal: null, error: 'unavailable' }, 502, 'no-store');
  }

  const res = json({ signal: latest }, 200, 'public, max-age=300');
  ctx.waitUntil(cache.put(key, res.clone()));
  return res;
}
