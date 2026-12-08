/* Garmin Connect Personal API (službeni, samo za čitanje vlastitih podataka).
   Tok: osobni API ključ -> POST na token endpoint -> Bearer token (24 h) -> GET sleep / HRV / težina / dnevni sažetak.
   Putanje su iz Garminovog službenog Python klijenta. Oblik odgovora parsiran je tolerantno jer
   nije moguće provjeriti sve varijante bez stvarnog računa. */
(function () {
  'use strict';
  const PL = (window.PL = window.PL || {});
  const DEFAULT_BASE = 'https://personal.connectapi.garmin.com';

  function base() {
    try {
      return localStorage.getItem('pl27-garmin-base') || DEFAULT_BASE; // samo za testiranje
    } catch (e) {
      return DEFAULT_BASE;
    }
  }

  function setBase(url) {
    try {
      url = (url || '').trim().replace(/\/+$/, '');
      if (!url) localStorage.removeItem('pl27-garmin-base');
      else localStorage.setItem('pl27-garmin-base', url);
    } catch (e) {}
  }

  class GarminError extends Error {
    constructor(kind, msg, extra) {
      super(msg);
      this.kind = kind; // network | auth | http | parse
      Object.assign(this, extra || {});
    }
  }

  let cache = null; // { key, token, exp }

  function jwtExp(t) {
    try {
      const p = t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
      const j = JSON.parse(atob(p));
      return j.exp ? j.exp * 1000 : null;
    } catch (e) {
      return null;
    }
  }

  async function getToken(key) {
    if (cache && cache.key === key && cache.exp - Date.now() > 5 * 60e3) return cache.token;
    let r;
    try {
      r = await fetch(base() + '/personalapitoken-service/personal-api/personal-api-key/token', {
        method: 'POST',
        headers: { Authorization: 'ApiKey ' + key },
      });
    } catch (e) {
      throw new GarminError('network', 'Preglednik nije uspio doći do Garmina.');
    }
    const txt = (await r.text()).trim();
    if (r.status === 401 || r.status === 403) throw new GarminError('auth', 'Garmin je odbio ključ (neispravan, istekao ili obrisan).', { status: r.status });
    if (!r.ok) throw new GarminError('http', 'Garmin je pri dohvatu tokena vratio HTTP ' + r.status + '.', { status: r.status, body: txt.slice(0, 300) });
    let t = txt;
    if (t.startsWith('{')) {
      try {
        const j = JSON.parse(t);
        t = j.access_token || j.token || t;
      } catch (e) {
        /* ostaje tekst */
      }
    }
    t = t.replace(/^"|"$/g, '');
    if (!t) throw new GarminError('parse', 'Garmin nije vratio token.');
    cache = { key, token: t, exp: jwtExp(t) || Date.now() + 23 * 3600e3 };
    return t;
  }

  async function get(path, params, token) {
    const q = params ? '?' + new URLSearchParams(params).toString() : '';
    let r;
    try {
      r = await fetch(base() + path + q, { headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' } });
    } catch (e) {
      throw new GarminError('network', 'Preglednik nije uspio doći do Garmina.');
    }
    const txt = await r.text();
    if (r.status === 401) {
      cache = null;
      throw new GarminError('auth', 'Token je odbijen (401).', { status: 401 });
    }
    if (!r.ok) throw new GarminError('http', 'HTTP ' + r.status + ' za ' + path, { status: r.status, body: txt.slice(0, 300) });
    try {
      return JSON.parse(txt);
    } catch (e) {
      return txt;
    }
  }

  /* ---------- tolerantno čitanje JSON-a ---------- */
  // prvi pronađeni ključ (BFS), vraća bilo što osim undefined/null
  function deepGet(obj, key) {
    const q = [obj];
    let n = 0;
    while (q.length && n++ < 500) {
      const o = q.shift();
      if (!o || typeof o !== 'object') continue;
      if (!Array.isArray(o) && o[key] != null) return o[key];
      const vals = Array.isArray(o) ? o : Object.values(o);
      for (const v of vals) if (v && typeof v === 'object') q.push(v);
    }
    return undefined;
  }
  // prvi broj u rasponu cije ime kljuca odgovara obrascu (BFS)
  function findNum(obj, re, lo, hi) {
    const q = [obj];
    let n = 0;
    while (q.length && n++ < 800) {
      const o = q.shift();
      if (!o || typeof o !== 'object') continue;
      for (const [k, v] of Object.entries(o)) {
        if (v && typeof v === 'object') q.push(v);
        else if (re.test(k) && v !== '' && v != null && !isNaN(+v) && +v >= lo && +v <= hi) return +v;
      }
    }
    return null;
  }
  // za dijagnostiku: putanje i vrijednosti kljuceva koji odgovaraju obrascu
  function flatKeys(obj, re, max) {
    const out = {};
    const walk = (o, path, depth) => {
      if (!o || typeof o !== 'object' || depth > 5 || Object.keys(out).length >= max) return;
      for (const [k, v] of Object.entries(o)) {
        const p = path ? path + '.' + k : k;
        if (v && typeof v === 'object') walk(v, p, depth + 1);
        else if (re.test(k)) out[p] = v;
      }
    };
    walk(obj, '', 0);
    return out;
  }
  const num = (v) => (v == null || v === '' || typeof v === 'object' || isNaN(+v) ? null : +v);
  const dateOf = (s) => (typeof s === 'string' && /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : null);
  function rows(j, ...keys) {
    if (Array.isArray(j)) return j;
    if (j && typeof j === 'object') {
      for (const k of keys) if (Array.isArray(j[k])) return j[k];
      for (const v of Object.values(j)) if (Array.isArray(v)) return v;
    }
    return [];
  }
  const round = (v, d) => Math.round(v * Math.pow(10, d)) / Math.pow(10, d);

  function parseSleep(j) {
    const out = [];
    rows(j, 'dailySleepSummaries', 'dailySleepDTOs', 'sleepSummaries', 'summaries').forEach((it) => {
      const d = dateOf(deepGet(it, 'calendarDate'));
      let secs = num(deepGet(it, 'sleepTimeSeconds'));
      if (secs == null) {
        const parts = ['deepSleepSeconds', 'lightSleepSeconds', 'remSleepSeconds'].map((k) => num(deepGet(it, k)));
        if (parts.some((x) => x != null)) secs = parts.reduce((a, b) => a + (b || 0), 0);
      }
      const overall = deepGet(it, 'overall');
      let score = overall && typeof overall === 'object' ? num(overall.value) : num(overall);
      if (score == null) score = num(deepGet(it, 'overallScore'));
      if (score == null) score = num(deepGet(it, 'sleepScore'));
      if (!d) return;
      let hrv = num(deepGet(it, 'avgOvernightHrv'));
      if (hrv != null) hrv = Math.round(hrv);
      let rhr = num(deepGet(it, 'restingHeartRate'));
      if (rhr != null && !(rhr > 25 && rhr < 150)) rhr = null;
      if (secs != null && secs > 0) out.push({ d, sleepH: round(secs / 3600, 2), score, hrv, rhr });
      else if (score != null) out.push({ d, sleepH: null, score, hrv, rhr });
    });
    return out;
  }
  function parseHrv(j) {
    const out = [];
    rows(j, 'hrvSummaries').forEach((it) => {
      const d = dateOf(deepGet(it, 'calendarDate'));
      let v = num(deepGet(it, 'lastNightAvg'));
      if (v == null) v = num(deepGet(it, 'avgOvernightHrv'));
      if (d && v != null) out.push({ d, hrv: Math.round(v) });
    });
    return out;
  }
  function parseWeight(j) {
    const out = [];
    rows(j, 'dateWeightList', 'dailyWeightSummaries', 'allWeightMetrics').forEach((it) => {
      const d = dateOf(deepGet(it, 'calendarDate'));
      let v = num(deepGet(it, 'weight'));
      if (v != null && v > 400) v = v / 1000; // gram -> kg
      if (d && v != null && v > 20 && v < 400) out.push({ d, w: round(v, 1) });
    });
    return out;
  }
  function parseDaily(j) {
    const out = [];
    rows(j, 'dailySummaries', 'summaries').forEach((it) => {
      const d = dateOf(deepGet(it, 'calendarDate'));
      let v = num(deepGet(it, 'restingHeartRate'));
      if (v == null) v = num(deepGet(it, 'restingHeartRateInBeatsPerMinute'));
      if (v == null) v = num(deepGet(deepGet(it, 'heartRate') || {}, 'restingValue'));
      if (v == null) v = findNum(it, /rest.*(heart|hr|bpm)|(heart|hr).*rest/i, 25, 150);
      if (d && v != null && v > 25 && v < 150) out.push({ d, rhr: Math.round(v) });
    });
    return out;
  }

  function windows(start, end, n) {
    const out = [];
    let a = start;
    while (a <= end) {
      let b = PL.core.addDays(a, n - 1);
      if (b > end) b = end;
      out.push([a, b]);
      a = PL.core.addDays(b, 1);
    }
    return out;
  }

  /* ---------- sinkronizacija ---------- */
  async function sync(key, days, onProgress) {
    const say = onProgress || function () {};
    const end = PL.core.isoOf(PL.core.today());
    const start = PL.core.addDays(end, -(days - 1));
    say('Dohvaćam token…');
    const token = await getToken(key);
    const entries = {};
    const errors = [];
    const raw = {};
    const counts = { sleep: 0, hrv: 0, weight: 0, rhr: 0 };
    const put = (d, f, v) => {
      if (!d || v == null) return;
      (entries[d] = entries[d] || {})[f] = v;
    };
    const sleepHrv = {};
    const sleepRhr = {};
    const step = async (label, fn) => {
      try {
        await fn();
      } catch (e) {
        if (e.kind === 'network' || e.kind === 'auth') throw e;
        errors.push(label + ': ' + e.message + (e.body ? ' (' + e.body.slice(0, 120) + ')' : ''));
      }
    };

    await step('Spavanje', async () => {
      for (const [a, b] of windows(start, end, 28)) {
        say('Spavanje ' + PL.core.fmtD(a) + '–' + PL.core.fmtD(b));
        const j = await get('/sleep-service/sleep/dailySleepSummariesByDate', { startDate: a, endDate: b }, token);
        raw.sleep = j;
        parseSleep(j).forEach((x) => {
          put(x.d, 'sleepH', x.sleepH);
          put(x.d, 'score', x.score);
          counts.sleep++;
          if (x.hrv != null) sleepHrv[x.d] = x.hrv;
          if (x.rhr != null) sleepRhr[x.d] = x.rhr;
        });
      }
    });
    await step('HRV', async () => {
      for (const [a, b] of windows(start, end, 28)) {
        say('HRV ' + PL.core.fmtD(a) + '–' + PL.core.fmtD(b));
        const j = await get('/hrv-service/hrv/daily/' + a + '/' + b, null, token);
        raw.hrv = j;
        parseHrv(j).forEach((x) => {
          put(x.d, 'hrv', x.hrv);
          counts.hrv++;
        });
      }
    });
    if (!counts.hrv) {
      // zadnji pokusaj: HRV po danima (zadnja 3 dana)
      for (let i = 0; i < 3; i++) {
        const d = PL.core.addDays(end, -i);
        try {
          const j = await get('/hrv-service/hrv/' + d, null, token);
          (raw.hrvDay = raw.hrvDay || {})[d] = typeof j === 'string' ? j.slice(0, 120) : JSON.stringify(j).slice(0, 300);
          parseHrv(j && j.hrvSummary ? [j.hrvSummary] : [j]).forEach((x) => {
            put(x.d || d, 'hrv', x.hrv);
            counts.hrv++;
          });
        } catch (e) {
          (raw.hrvDay = raw.hrvDay || {})[d] = e.message;
        }
      }
    }
    await step('Puls u mirovanju', async () => {
      for (const [a, b] of windows(start, end, 28)) {
        say('Dnevni sažetak ' + PL.core.fmtD(a) + '–' + PL.core.fmtD(b));
        const j = await get('/usersummary-service/v2/dailysummaries', { startDate: a, endDate: b }, token);
        raw.daily = j;
        if (!raw.dailyKeys) {
          const first = rows(j, 'dailySummaries', 'summaries')[0];
          if (first) {
            raw.dailyKeys = flatKeys(first, /heart|rest|hrv|bpm/i, 20);
            raw.dailyTop = Object.keys(first).join(',');
          }
        }
        parseDaily(j).forEach((x) => {
          put(x.d, 'rhr', x.rhr);
          counts.rhr++;
        });
      }
    });
    await step('Težina', async () => {
      for (const [a, b] of windows(start, end, 90)) {
        say('Težina ' + PL.core.fmtD(a) + '–' + PL.core.fmtD(b));
        const j = await get('/weight-service/weight/range/' + a + '/' + b, { includeAll: 'true' }, token);
        raw.weight = j;
        parseWeight(j).forEach((x) => {
          put(x.d, 'w', x.w);
          counts.weight++;
        });
      }
    });
    // dopune iz podataka o spavanju, samo za dane koje drugi izvori nisu pokrili
    Object.keys(sleepHrv).forEach((d) => {
      if (!(entries[d] && entries[d].hrv != null)) {
        put(d, 'hrv', sleepHrv[d]);
        counts.hrv++;
      }
    });
    Object.keys(sleepRhr).forEach((d) => {
      if (!(entries[d] && entries[d].rhr != null)) {
        put(d, 'rhr', sleepRhr[d]);
        counts.rhr++;
      }
    });
    return { entries, errors, raw, counts, start, end };
  }

  PL.garmin = { sync, getToken, GarminError, parseSleep, parseHrv, parseWeight, parseDaily, base, setBase, DEFAULT_BASE };
})();
