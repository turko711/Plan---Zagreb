/* Stanje, uređivanje serija, zamjene vježbi, dnevnik oporavka i agregati za grafove. */
(function () {
  'use strict';
  const PL = (window.PL = window.PL || {});
  const PROG = window.PL_PROGRAM;
  const WEEKS = PROG.weeks;
  const MEET = PROG.meetDate;
  const LS_KEY = 'pl27-state-v2';

  const DEFAULT = () => ({
    v: 2,
    maxes: { S: 245, B: 145, D: 240 },
    log: {}, // "w-d-e": { n?, name?, s: { i: { kg?, reps?, rpe?, done? } } }
    swaps: [], // [{ orig, to, from }]
    custom: [], // [{ name, g }]
    well: {}, // "YYYY-MM-DD": { w, sleepH, score, hrv, rhr, feel, note, src: { polje: 'm' | 'g' } }
    notes: {}, // "w-d": tekst
    garmin: { key: '', last: null },
    ui: {},
  });
  let state = DEFAULT();
  let storageOk = true;

  /* ---------- datumi ---------- */
  const parse = (s) => {
    const [y, m, d] = s.split('-').map(Number);
    return new Date(y, m - 1, d);
  };
  const isoOf = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const fmtD = (s) => {
    const d = parse(s);
    return String(d.getDate()).padStart(2, '0') + '.' + String(d.getMonth() + 1).padStart(2, '0') + '.';
  };
  const dayDiff = (a, b) => Math.round((a - b) / 864e5);
  const today = () => {
    const n = new Date();
    return new Date(n.getFullYear(), n.getMonth(), n.getDate());
  };
  const addDays = (iso, n) => {
    const d = parse(iso);
    d.setDate(d.getDate() + n);
    return isoOf(d);
  };

  /* ---------- spremanje ---------- */
  function migrateV1() {
    try {
      const m = JSON.parse(localStorage.getItem('pl27-max') || 'null');
      if (m && m.S && m.B && m.D) state.maxes = { S: +m.S, B: +m.B, D: +m.D };
      const d = JSON.parse(localStorage.getItem('pl27-sets') || 'null');
      if (d) {
        Object.keys(d).forEach((k) => {
          const p = k.split('-').map(Number);
          if (p.length !== 4 || p.some(isNaN)) return;
          const key = p[0] + '-' + p[1] + '-' + p[2];
          const r = (state.log[key] = state.log[key] || { s: {} });
          const ex = exOf(p[0], p[1], p[2]);
          const kg = isTrain(ex) ? planKg(ex) : null;
          r.s[p[3]] = kg != null ? { done: true, pk: kg } : { done: true };
        });
      }
    } catch (e) {
      /* stara verzija nije obavezna */
    }
  }
  function load() {
    try {
      const raw = localStorage.getItem(LS_KEY);
      if (raw) {
        const o = JSON.parse(raw);
        state = Object.assign(DEFAULT(), o);
        state.maxes = Object.assign(DEFAULT().maxes, o.maxes || {});
        state.garmin = Object.assign(DEFAULT().garmin, o.garmin || {});
      } else {
        migrateV1();
        save();
      }
    } catch (e) {
      storageOk = false;
    }
    PL.lib.setCustom(state.custom);
  }
  function save() {
    try {
      localStorage.setItem(LS_KEY, JSON.stringify(state));
      storageOk = true;
    } catch (e) {
      storageOk = false;
    }
  }

  /* ---------- program ---------- */
  const REG_MAIN = /^(Čučanj|Bench press|Mrtvo dizanje)/;
  const exOf = (w, d, e) => WEEKS[w - 1] && WEEKS[w - 1].days[d] && WEEKS[w - 1].days[d].ex[e];
  const isTrain = (ex) => !!ex && !ex.rest && !ex.meet;
  const isMain = (ex) => !!(ex && ex.b && ex.p != null && REG_MAIN.test(ex.n));
  const rnd = (x) => Math.round(x / 2.5) * 2.5;
  const planKg = (ex) => (ex.b && ex.p != null ? rnd(state.maxes[ex.b] * ex.p) : null);
  const keyOf = (w, d, e) => w + '-' + d + '-' + e;
  const ord = (w, d, e) => (w * 10 + d) * 100 + e;

  function rpeMid(s) {
    if (s == null || s === '') return null;
    const m = String(s).match(/(\d+(?:[.,]\d+)?)(?:\s*-\s*(\d+(?:[.,]\d+)?))?/);
    if (!m) return null;
    const a = parseFloat(m[1].replace(',', '.'));
    const b = m[2] ? parseFloat(m[2].replace(',', '.')) : a;
    return (a + b) / 2;
  }

  function effName(w, ex, r) {
    if (r && r.name) return r.name;
    let best = null;
    for (const s of state.swaps) {
      if (s.orig === ex.n && s.from <= w && (!best || s.from >= best.from)) best = s;
    }
    return best ? best.to : ex.n;
  }

  // zadnja odrađena kilaža za istu vježbu (za dodatne vježbe bez planirane kilaže)
  function lastLogged(name, w, d, e) {
    const here = ord(w, d, e);
    let best = null;
    for (const k of Object.keys(state.log)) {
      const [kw, kd, ke] = k.split('-').map(Number);
      const o = ord(kw, kd, ke);
      if (o >= here) continue;
      const ex = exOf(kw, kd, ke);
      if (!isTrain(ex)) continue;
      const r = state.log[k];
      const nm = effName(kw, ex, r);
      if (nm !== name) continue;
      const pk = nm !== ex.n ? null : planKg(ex);
      const n = r.n != null ? r.n : ex.s;
      let kgLast = null;
      let reps = null;
      let cnt = 0;
      for (let i = 0; i < n; i++) {
        const s = (r.s && r.s[i]) || {};
        if (!s.done) continue;
        cnt++;
        const kg = s.kg !== undefined ? s.kg : s.pk !== undefined ? s.pk : pk;
        if (kg != null) {
          kgLast = kg;
          reps = s.reps !== undefined ? s.reps : ex.r;
        }
      }
      if (kgLast != null && (!best || o > best.o)) best = { o, w: kw, kg: kgLast, reps, count: cnt };
    }
    return best;
  }

  function instance(w, d, e) {
    const ex = exOf(w, d, e);
    const key = keyOf(w, d, e);
    const r = state.log[key] || {};
    const name = effName(w, ex, r);
    const swapped = name !== ex.n;
    const nPlan = ex.s || 0;
    const n = r.n != null ? r.n : nPlan;
    const pk = swapped ? null : planKg(ex);
    const last = pk == null ? lastLogged(name, w, d, e) : null;
    const defKg = pk != null ? pk : last ? last.kg : null;
    const sets = [];
    for (let i = 0; i < n; i++) {
      const o = (r.s && r.s[i]) || {};
      sets.push({
        i,
        kg: o.kg !== undefined ? o.kg : o.done && o.pk !== undefined ? o.pk : defKg,
        reps: o.reps !== undefined ? o.reps : ex.r,
        rpe: o.rpe !== undefined ? o.rpe : null,
        done: !!o.done,
        ov: { kg: o.kg !== undefined, reps: o.reps !== undefined, rpe: o.rpe !== undefined },
      });
    }
    const anyOv = sets.some((s) => s.ov.kg || s.ov.reps || s.ov.rpe);
    return { key, w, d, e, ex, name, swapped, n, nPlan, sets, defKg, planKg: pk, last, main: isMain(ex), modified: anyOv || n !== nPlan };
  }

  /* ---------- izmjene serija ---------- */
  function recFor(w, d, e, create) {
    const k = keyOf(w, d, e);
    let r = state.log[k];
    if (!r && create) r = state.log[k] = { s: {} };
    if (r && !r.s) r.s = {};
    return r;
  }
  function cleanup(w, d, e) {
    const k = keyOf(w, d, e);
    const r = state.log[k];
    if (!r) return;
    Object.keys(r.s || {}).forEach((i) => {
      if (!Object.keys(r.s[i]).length) delete r.s[i];
    });
    if (!Object.keys(r.s || {}).length && r.n == null && !r.name) delete state.log[k];
  }

  // Promjena polja jedne serije. Sljedeće serije koje su imale istu staru vrijednost slijede promjenu.
  function setField(w, d, e, i, f, v) {
    const it = instance(w, d, e);
    const def = { kg: it.defKg, reps: it.ex.r, rpe: null };
    const old = it.sets[i] ? it.sets[i][f] : null;
    const r = recFor(w, d, e, true);
    const changed = [];
    const apply = (j) => {
      const o = (r.s[j] = r.s[j] || {});
      const base = f === 'kg' && o.done && o.pk !== undefined ? o.pk : def[f];
      if (v === null || v === base) delete o[f];
      else o[f] = v;
      changed.push(j);
    };
    apply(i);
    for (let j = i + 1; j < it.n; j++) {
      const s = it.sets[j];
      if (!s.done && s[f] === old) apply(j);
    }
    cleanup(w, d, e);
    save();
    return changed;
  }
  // Pri kvačenju serije kilaža se "zamrzne" (pk), pa kasnija promjena maksimuma ne mijenja povijest.
  function toggleDone(w, d, e, i) {
    const it = instance(w, d, e);
    const r = recFor(w, d, e, true);
    const o = (r.s[i] = r.s[i] || {});
    if (o.done) {
      delete o.done;
      delete o.pk;
    } else {
      o.done = true;
      if (o.kg === undefined && it.defKg != null) o.pk = it.defKg;
    }
    const now = !!o.done;
    cleanup(w, d, e);
    save();
    return now;
  }
  function addSet(w, d, e) {
    const it = instance(w, d, e);
    const r = recFor(w, d, e, true);
    const last = it.sets[it.n - 1];
    r.n = it.n + 1;
    if (last) {
      const o = (r.s[it.n] = r.s[it.n] || {});
      if (last.kg !== it.defKg && last.kg != null) o.kg = last.kg;
      if (last.reps !== it.ex.r) o.reps = last.reps;
      if (last.rpe != null) o.rpe = last.rpe;
    }
    if (r.n === it.nPlan) delete r.n;
    cleanup(w, d, e);
    save();
  }
  function rmSet(w, d, e) {
    const it = instance(w, d, e);
    if (it.n <= 1) return;
    const r = recFor(w, d, e, true);
    delete r.s[it.n - 1];
    r.n = it.n - 1;
    if (r.n === it.nPlan) delete r.n;
    cleanup(w, d, e);
    save();
  }
  function resetEx(w, d, e) {
    const r = recFor(w, d, e, false);
    if (!r) return;
    Object.keys(r.s || {}).forEach((i) => {
      const o = r.s[i];
      delete o.kg;
      delete o.reps;
      delete o.rpe;
      if (!Object.keys(o).length) delete r.s[i];
    });
    delete r.n;
    // serije iznad planiranog broja više ne postoje, pa brišemo njihove oznake
    const ex = exOf(w, d, e);
    Object.keys(r.s || {}).forEach((i) => {
      if (+i >= ex.s) delete r.s[i];
    });
    cleanup(w, d, e);
    save();
  }

  /* ---------- zamjena vježbe ---------- */
  function setSwap(w, d, e, to, scope) {
    const ex = exOf(w, d, e);
    if (!isTrain(ex) || isMain(ex)) return false;
    if (scope === 'fwd') {
      state.swaps = state.swaps.filter((s) => !(s.orig === ex.n && s.from >= w));
      const earlier = state.swaps.some((s) => s.orig === ex.n && s.from < w);
      if (!(to === ex.n && !earlier)) state.swaps.push({ orig: ex.n, to, from: w });
      // pojedinačne zamjene u tekućem i kasnijim tjednima za istu vježbu više ne vrijede
      Object.keys(state.log).forEach((k) => {
        const [kw, kd, ke] = k.split('-').map(Number);
        const x = exOf(kw, kd, ke);
        if (kw >= w && x && x.n === ex.n && state.log[k].name) {
          delete state.log[k].name;
          cleanup(kw, kd, ke);
        }
      });
    } else {
      const byRule = effName(w, ex, null);
      if (to === byRule) {
        const r = recFor(w, d, e, false);
        if (r) {
          delete r.name;
          cleanup(w, d, e);
        }
      } else {
        const r = recFor(w, d, e, true);
        r.name = to;
      }
    }
    save();
    return true;
  }
  function addCustom(name, g) {
    name = String(name || '').trim().slice(0, 80);
    if (!name) return null;
    if (!PL.lib.find(name)) {
      state.custom.push({ name, g });
      PL.lib.setCustom(state.custom);
      save();
    }
    return name;
  }

  /* ---------- oporavak i težina ---------- */
  const WELL_FIELDS = ['w', 'sleepH', 'score', 'hrv', 'rhr', 'feel', 'note'];
  function getWell(date) {
    return state.well[date] || null;
  }
  // src: 'm' = ručni unos (prepisuje sve), 'g' = Garmin (ne prepisuje ručne vrijednosti)
  function setWell(date, fields, src) {
    const cur = state.well[date] || { src: {} };
    cur.src = cur.src || {};
    Object.keys(fields).forEach((k) => {
      const v = fields[k];
      const empty = v === null || v === undefined || v === '';
      if (src === 'g') {
        if (empty || cur.src[k] === 'm') return;
      }
      if (empty) {
        delete cur[k];
        delete cur.src[k];
      } else {
        cur[k] = v;
        cur.src[k] = src;
      }
    });
    if (!Object.keys(cur).some((k) => k !== 'src')) delete state.well[date];
    else state.well[date] = cur;
    save();
  }
  function delWell(date) {
    delete state.well[date];
    save();
  }
  const wellDates = () => Object.keys(state.well).sort();

  /* ---------- bilješke i postavke ---------- */
  function setNote(w, d, text) {
    const k = w + '-' + d;
    if (text) state.notes[k] = text;
    else delete state.notes[k];
    save();
  }
  function setMax(l, v) {
    state.maxes[l] = v;
    save();
  }

  /* ---------- statistika ---------- */
  function dayStat(w, d) {
    let done = 0;
    let total = 0;
    WEEKS[w - 1].days[d].ex.forEach((ex, e) => {
      if (!isTrain(ex)) return;
      const it = instance(w, d, e);
      total += it.n;
      done += it.sets.filter((s) => s.done).length;
    });
    return { done, total };
  }
  function anyDone() {
    return Object.keys(state.log).some((k) => Object.values(state.log[k].s || {}).some((s) => s.done));
  }

  // mode: 'plan' (sve planirane serije) ili 'actual' (samo odrađene, s upisanim vrijednostima)
  function setsFor(w, mode) {
    const out = [];
    WEEKS[w - 1].days.forEach((day, d) =>
      day.ex.forEach((ex, e) => {
        if (!isTrain(ex)) return;
        const main = isMain(ex);
        if (mode === 'plan') {
          const g = main ? ex.b : PL.lib.groupOf(ex.n);
          const kg = planKg(ex);
          const rpe = rpeMid(ex.rpe);
          for (let i = 0; i < ex.s; i++) out.push({ g, main, lift: main ? ex.b : null, kg, reps: ex.r, rpe, explicit: false });
        } else {
          const it = instance(w, d, e);
          const g = main ? ex.b : PL.lib.groupOf(it.name);
          it.sets.forEach((s) => {
            if (!s.done) return;
            out.push({ g, main, lift: main ? ex.b : null, kg: s.kg, reps: s.reps, rpe: s.rpe != null ? s.rpe : rpeMid(ex.rpe), explicit: s.rpe != null });
          });
        }
      })
    );
    return out;
  }

  const ZONES = [0.7, 0.8, 0.9];
  function weekAgg(w, mode) {
    const a = {
      sets: { S: 0, B: 0, D: 0, O: 0 },
      reps: { S: 0, B: 0, D: 0, O: 0 },
      ton: { S: 0, B: 0, D: 0 },
      iNum: { S: 0, B: 0, D: 0 },
      iDen: { S: 0, B: 0, D: 0 },
      iMax: { S: 0, B: 0, D: 0 },
      zones: [0, 0, 0, 0],
      rpeSum: 0,
      rpeN: 0,
      e1: { S: 0, B: 0, D: 0 },
      total: 0,
    };
    setsFor(w, mode).forEach((s) => {
      const gk = s.g === 'P' || s.g === 'C' ? 'O' : s.g;
      const reps = s.reps || 0;
      a.sets[gk]++;
      a.reps[gk] += reps;
      a.total++;
      if (s.main && s.kg != null && state.maxes[s.lift] > 0) {
        const L = s.lift;
        const pct = s.kg / state.maxes[L];
        a.ton[L] += s.kg * reps;
        a.iNum[L] += pct * reps;
        a.iDen[L] += reps;
        if (pct > a.iMax[L]) a.iMax[L] = pct;
        const z = pct < ZONES[0] ? 0 : pct < ZONES[1] ? 1 : pct < ZONES[2] ? 2 : 3;
        a.zones[z] += reps;
        if (mode === 'actual' && s.explicit && s.rpe >= 6 && reps >= 1 && reps <= 8 && s.kg > 0) {
          const e1 = s.kg * (1 + (reps + (10 - s.rpe)) / 30);
          if (e1 > a.e1[L]) a.e1[L] = e1;
        }
      }
      if (s.rpe != null) {
        a.rpeSum += s.rpe;
        a.rpeN++;
      }
    });
    return a;
  }

  /* ---------- izvoz i uvoz ---------- */
  function exportJson() {
    const o = JSON.parse(JSON.stringify(state));
    o.garmin = { key: '', last: o.garmin.last };
    return JSON.stringify({ app: 'plan-zagreb', exported: new Date().toISOString(), state: o }, null, 1);
  }
  function importJson(text) {
    const o = JSON.parse(text);
    const s = o && o.state ? o.state : o;
    if (!s || typeof s !== 'object' || !s.maxes || !s.log) throw new Error('Datoteka nije izvoz iz ove aplikacije.');
    const keepKey = state.garmin.key;
    state = Object.assign(DEFAULT(), s);
    state.maxes = Object.assign(DEFAULT().maxes, s.maxes);
    state.garmin = Object.assign(DEFAULT().garmin, s.garmin || {});
    state.garmin.key = keepKey;
    PL.lib.setCustom(state.custom);
    save();
  }
  function resetAll() {
    const key = state.garmin.key;
    state = DEFAULT();
    state.garmin.key = key;
    PL.lib.setCustom([]);
    save();
  }

  PL.core = {
    get state() {
      return state;
    },
    get storageOk() {
      return storageOk;
    },
    WEEKS,
    MEET,
    load,
    save,
    parse,
    isoOf,
    fmtD,
    dayDiff,
    today,
    addDays,
    exOf,
    isTrain,
    isMain,
    planKg,
    rpeMid,
    instance,
    setField,
    toggleDone,
    addSet,
    rmSet,
    resetEx,
    setSwap,
    addCustom,
    getWell,
    setWell,
    delWell,
    wellDates,
    WELL_FIELDS,
    setNote,
    setMax,
    dayStat,
    anyDone,
    weekAgg,
    exportJson,
    importJson,
    resetAll,
  };
})();
