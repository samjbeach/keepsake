// Keepsake import relay: an optional Cloudflare Worker (free plan is plenty).
//
// Browsers won't let a web app read another site's pages, so Keepsake asks this
// relay to fetch the shop page and hand back the HTML. The app then picks out the
// name, image and price on your phone. The relay stores nothing.
//
// Settings (Worker → Settings → Variables and Secrets):
//   KEEPSAKE_KEY    Secret. A long random string; enter the same one in Keepsake.
//   ALLOWED_ORIGIN  Text. Where Keepsake is hosted, e.g. https://yourname.github.io
//                   Comma-separate several.

const MAX_BYTES = 2_000_000;
const USER_AGENT = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36';

export default {
  async fetch(request, env) {
    const allowed = String(env.ALLOWED_ORIGIN || '').split(',').map(s => originOf(s.trim())).filter(Boolean);
    const origin = request.headers.get('Origin') || '';
    const cors = {
      'Access-Control-Allow-Origin': allowed.includes(origin) ? origin : allowed[0] || 'null',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, X-Keepsake-Key',
      'Access-Control-Expose-Headers': 'X-Final-Url',
      'Access-Control-Max-Age': '86400',
      'Vary': 'Origin',
    };
    const reply = (body, status, headers = {}) => new Response(body, { status, headers: { ...cors, 'Cache-Control': 'no-store', ...headers } });

    if (request.method === 'OPTIONS') return reply(null, 204);
    if (request.method !== 'POST') return reply('Keepsake import relay is running.', 405);
    if (!env.KEEPSAKE_KEY || env.KEEPSAKE_KEY.length < 16) return reply('Set KEEPSAKE_KEY (16+ characters) on this Worker.', 500);
    if (!sameSecret(request.headers.get('X-Keepsake-Key') || '', env.KEEPSAKE_KEY)) return reply('Wrong key.', 401);

    let url;
    try { url = publicUrl((await request.json()).url); } catch { return reply('Send {"url": "https://…"}.', 400); }

    try {
      let response;
      for (let hop = 0; hop < 5; hop++) {
        response = await fetch(url, {
          redirect: 'manual',
          headers: { 'User-Agent': USER_AGENT, 'Accept': 'text/html,application/xhtml+xml', 'Accept-Language': 'en-AU,en;q=0.9' },
          signal: AbortSignal.timeout(12000),
        });
        if (response.status < 300 || response.status >= 400) break;
        const next = response.headers.get('Location');
        if (!next) break;
        url = publicUrl(new URL(next, url).toString());
      }
      if (!response.ok) return reply('The shop refused the request (' + response.status + ').', 502);
      if (!/text\/html|application\/xhtml/i.test(response.headers.get('Content-Type') || '')) return reply('Not a web page.', 415);

      const reader = response.body.getReader(), chunks = [];
      let size = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.length;
        if (size > MAX_BYTES) { await reader.cancel(); return reply('Page too large.', 413); }
        chunks.push(value);
      }
      const html = new TextDecoder().decode(concat(chunks, size));
      return reply(html, 200, { 'Content-Type': 'text/html; charset=utf-8', 'X-Final-Url': url });
    } catch {
      return reply('The shop could not be reached.', 502);
    }
  },
};

// Only ordinary public web addresses: no IP literals, local names or odd ports.
function publicUrl(raw) {
  const u = new URL(String(raw));
  const h = u.hostname.toLowerCase();
  if (!['https:', 'http:'].includes(u.protocol) || u.username || u.password || (u.port && !['80', '443'].includes(u.port))
    || !h.includes('.') || h.includes(':') || /^\d+(\.\d+)*$/.test(h)
    || /(^|\.)(localhost|local|internal|test|invalid|example|lan|home|arpa)$/.test(h)) throw new Error('Not a public URL');
  u.hash = '';
  return u.toString();
}

// The site's full address works too: only the https://name part counts.
function originOf(value) { try { return new URL(value).origin; } catch { return value; } }

function sameSecret(given, expected) {
  const a = new TextEncoder().encode(given), b = new TextEncoder().encode(expected);
  return a.length === b.length && crypto.subtle.timingSafeEqual(a, b);
}

function concat(chunks, size) {
  const out = new Uint8Array(size);
  let offset = 0;
  for (const c of chunks) { out.set(c, offset); offset += c.length; }
  return out;
}
