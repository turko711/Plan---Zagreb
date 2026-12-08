/* Zajednički pomoćnici za sučelje: tekst, brojevi, faze, obavijesti. */
(function () {
  'use strict';
  const PL = (window.PL = window.PL || {});
  const C = PL.core;
  const WEEKS = C.WEEKS;

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));

  const PH = { 'Volumen 1': 'Volumen1', 'Volumen 2': 'Volumen2', 'Rasterećenje': 'Rasterecenje', 'Snaga 1': 'Snaga1', 'Snaga 2': 'Snaga2', 'Vrhunac': 'Vrhunac', 'Taper / otvarači': 'Taper', 'Natjecateljski tjedan': 'Meet' };
  const PH_ABBR = { 'Volumen 1': 'V1', 'Volumen 2': 'V2', 'Rasterećenje': 'R', 'Snaga 1': 'S1', 'Snaga 2': 'S2', 'Vrhunac': 'Vrh', 'Taper / otvarači': 'T', 'Natjecateljski tjedan': 'M' };
  const PH_TXT = {
    'Volumen 1': 'Više serija i ponavljanja uz umjeren RPE. Gradiš radni kapacitet i tehniku.',
    'Volumen 2': 'Volumen ostaje visok, postotci rastu u odnosu na prvu fazu.',
    'Rasterećenje': 'Manje serija, iste vježbe. Cilj je oporavak prije sljedeće faze.',
    'Snaga 1': 'Manje ponavljanja i teža opterećenja.',
    'Snaga 2': 'Najteži rad u pripremi. Težine su blizu natjecateljskih.',
    'Vrhunac': 'Kratki treninzi bez dodatnih vježbi. Tjedan 25 je simulacija meeta s otvaračem i drugim pokušajem.',
    'Taper / otvarači': 'Smanjen volumen i probni otvarači. Cilj je svježina.',
    'Natjecateljski tjedan': 'Primer u ponedjeljak, odmor do natjecanja.',
  };
  const phVar = (name) => 'var(--ph-' + (PH[name] || 'Meet') + ')';
  const LIFT = { S: 'Čučanj', B: 'Bench', D: 'Mrtvo dizanje' };
  const DOW = ['ned', 'pon', 'uto', 'sri', 'čet', 'pet', 'sub'];

  // 1 -> "1", 142.5 -> "142,5"
  function fmtKg(x) {
    if (x == null || isNaN(x)) return '';
    const r = Math.round(x * 100) / 100;
    return String(r).replace('.', ',');
  }
  const fmtNum = (v, dec) => PL.charts.num(v, dec);
  const fmtLong = (iso) => {
    const d = C.parse(iso);
    return DOW[d.getDay()] + ' ' + C.fmtD(iso) + d.getFullYear() + '.';
  };

  // Čita unos iz polja: zarez ili točka, prazno znači "vrati na zadano".
  function parseVal(f, text) {
    const t = String(text == null ? '' : text).trim().replace(',', '.');
    if (t === '') return { ok: true, v: null };
    if (!/^\d+(\.\d+)?$/.test(t)) return { ok: false, msg: 'Upiši broj, npr. 142,5' };
    let v = parseFloat(t);
    if (f === 'kg') {
      if (v > 1000) return { ok: false, msg: 'Kilaža je prevelika' };
      v = Math.round(v * 100) / 100;
    } else if (f === 'reps') {
      if (v > 100) return { ok: false, msg: 'Previše ponavljanja' };
      if (!Number.isInteger(v)) return { ok: false, msg: 'Ponavljanja su cijeli broj' };
    } else if (f === 'rpe') {
      if (v < 1 || v > 10) return { ok: false, msg: 'RPE je od 1 do 10' };
      v = Math.round(v * 2) / 2;
    }
    return { ok: true, v };
  }

  function nowWeek() {
    const start = C.parse(WEEKS[0].days[0].date);
    const diff = C.dayDiff(C.today(), start);
    if (diff < 0) return 1;
    return Math.min(WEEKS.length, Math.floor(diff / 7) + 1);
  }
  function weekRange(w) {
    const f = w.days[0].date;
    const l = w.days[w.days.length - 1].date;
    return C.fmtD(f) + ' – ' + C.fmtD(l);
  }
  function split(name) {
    const parts = String(name).split(' - ');
    return { t: parts[0], q: parts.slice(1).join(' · ') };
  }

  let tt = null;
  function toast(msg) {
    const t = $('#toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('on');
    clearTimeout(tt);
    tt = setTimeout(() => t.classList.remove('on'), 2800);
  }

  PL.views = PL.views || {};
  PL.ui = { esc, $, $$, PH, PH_ABBR, PH_TXT, phVar, LIFT, fmtKg, fmtNum, fmtLong, parseVal, nowWeek, weekRange, split, toast, version: '3.0.2' };
})();
