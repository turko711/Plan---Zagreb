// Cloudflare Worker: posrednik izmedju Plan do Zagreba i Garmin Connect Personal API.
// Samo prosljedjuje pozive prema personal.connectapi.garmin.com i dodaje CORS zaglavlja.
// Ne sprema nista. Dopusta pozive samo sa stranice turko711.github.io.
const TARGET = 'https://personal.connectapi.garmin.com';
const ORIGIN = 'https://turko711.github.io';

export default {
  async fetch(request) {
    const cors = {
      'Access-Control-Allow-Origin': ORIGIN,
      'Access-Control-Allow-Headers': 'Authorization, Content-Type, Accept',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Max-Age': '86400',
      'Vary': 'Origin',
    };
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (request.headers.get('Origin') !== ORIGIN) return new Response('Forbidden', { status: 403 });
    if (request.method !== 'GET' && request.method !== 'POST') return new Response('Method not allowed', { status: 405, headers: cors });
    const url = new URL(request.url);
    const headers = new Headers();
    for (const h of ['Authorization', 'Accept', 'Content-Type']) {
      const v = request.headers.get(h);
      if (v) headers.set(h, v);
    }
    try {
      const r = await fetch(TARGET + url.pathname + url.search, {
        method: request.method,
        headers,
        body: request.method === 'POST' ? await request.text() : undefined,
      });
      const out = new Headers(cors);
      out.set('Content-Type', r.headers.get('Content-Type') || 'text/plain');
      return new Response(await r.arrayBuffer(), { status: r.status, headers: out });
    } catch (e) {
      return new Response('Posrednik nije uspio doci do Garmina: ' + e, { status: 502, headers: cors });
    }
  },
};
