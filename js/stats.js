/* Kartica "Grafovi": tjedni volumen i intenzitet iz upisanih serija, plus tijelo i oporavak. */
(function () {
  'use strict';
  const PL = window.PL;
  const C = PL.core;
  const U = PL.ui;
  const CH = PL.charts;
  const { esc, $ } = U;
  const WEEKS = C.WEEKS;
  const num = (v, d) => CH.num(v, d);

  const LIFTS = [
    ['S', 'Čučanj', 'var(--c-s)'],
    ['B', 'Bench', 'var(--c-b)'],
    ['D', 'Mrtvo dizanje', 'var(--c-d)'],
  ];
  const GROUPS4 = LIFTS.concat([['O', 'Ostalo', 'var(--c-o)']]);
  const ZN = [
    ['< 70 %', 'var(--z1)'],
    ['70–80 %', 'var(--z2)'],
    ['80–90 %', 'var(--z3)'],
    ['≥ 90 %', 'var(--z4)'],
  ];

  /* ---------- tjedni grafovi ---------- */
  function weekCtx() {
    const plan = [];
    const act = [];
    for (let w = 1; w <= WEEKS.length; w++) {
      plan.push(C.weekAgg(w, 'plan'));
      act.push(C.weekAgg(w, 'actual'));
    }
    const x = WEEKS.map((w) => ({ num: w.n, label: String(w.n), title: 'Tjedan ' + w.n }));
    const phases = [];
    WEEKS.forEach((w, i) => {
      const g = phases[phases.length - 1];
      if (g && g.phase === w.phase) g.to = i;
      else phases.push({ phase: w.phase, abbr: U.PH_ABBR[w.phase] || '', from: i, to: i });
    });
    return { plan, act, x, phases, defIdx: U.nowWeek() - 1 };
  }
  const tTitle = (i) => 'Tj. ' + (i + 1) + ' · ' + WEEKS[i].phase;
  const sum = (arr) => arr.reduce((s, v) => s + v, 0);
  const tonOf = (a) => (a.ton.S + a.ton.B + a.ton.D) / 1000;
  const r2 = (v) => Math.round(v * 100) / 100;

  function chSets(K) {
    return {
      id: 'sets',
      title: 'Volumen: serije',
      sub: 'Odrađene serije po tjednu i grupi. Crtica je plan za taj tjedan.',
      x: K.x,
      phases: K.phases,
      mode: 'stack',
      defIdx: K.defIdx,
      series: GROUPS4.map(([k, n, css]) => ({ name: n, css, vals: K.act.map((a) => a.sets[k]) })),
      marks: { vals: K.plan.map((p) => p.total) },
      legend: GROUPS4.map(([k, n, css]) => ({ name: n, css, kind: 'sw' })).concat([{ name: 'Plan', css: 'var(--fg)', kind: 'tick' }]),
      emptyText: 'Još nema odrađenih serija',
      table: { head: ['Tj.', 'Čučanj', 'Bench', 'Mrtvo', 'Ostalo', 'Ukupno', 'Plan'], rows: K.act.map((a, i) => [String(i + 1), a.sets.S, a.sets.B, a.sets.D, a.sets.O, a.total, K.plan[i].total]) },
      readout: (i) => ({
        title: tTitle(i),
        items: GROUPS4.map(([k, n, css]) => ({ css, kind: 'sw', value: String(K.act[i].sets[k]), name: n.toLowerCase() })).concat([{ value: K.act[i].total + ' / ' + K.plan[i].total, name: 'ukupno / plan' }]),
      }),
      aria: 'Složeni stupčasti graf: odrađene serije po tjednu i grupi mišića, s planom kao crticom.',
    };
  }

  function chTon(K) {
    return {
      id: 'ton',
      title: 'Volumen: tonaža',
      sub: 'Kilaže × ponavljanja glavnih dizanja, u tonama. Crtica je plan.',
      x: K.x,
      phases: K.phases,
      mode: 'stack',
      defIdx: K.defIdx,
      series: LIFTS.map(([k, n, css]) => ({ name: n, css, vals: K.act.map((a) => r2(a.ton[k] / 1000)) })),
      marks: { vals: K.plan.map((p) => r2(tonOf(p))) },
      legend: LIFTS.map(([k, n, css]) => ({ name: n, css, kind: 'sw' })).concat([{ name: 'Plan', css: 'var(--fg)', kind: 'tick' }]),
      emptyText: 'Još nema odrađenih serija',
      table: { head: ['Tj.', 'Čučanj (t)', 'Bench (t)', 'Mrtvo (t)', 'Ukupno (t)', 'Plan (t)'], rows: K.act.map((a, i) => [String(i + 1), num(a.ton.S / 1000, 1), num(a.ton.B / 1000, 1), num(a.ton.D / 1000, 1), num(tonOf(a), 1), num(tonOf(K.plan[i]), 1)]) },
      readout: (i) => ({
        title: tTitle(i),
        items: LIFTS.map(([k, n, css]) => ({ css, kind: 'sw', value: num(K.act[i].ton[k] / 1000, 1) + ' t', name: n.toLowerCase() })).concat([{ value: num(tonOf(K.act[i]), 1) + ' / ' + num(tonOf(K.plan[i]), 1) + ' t', name: 'ukupno / plan' }]),
      }),
      aria: 'Složeni stupčasti graf: tonaža glavnih dizanja po tjednu.',
    };
  }

  function lineChart(K, o) {
    return {
      id: o.id,
      title: o.title,
      sub: o.sub,
      x: K.x,
      phases: K.phases,
      mode: 'line',
      defIdx: K.defIdx,
      h: 200,
      yFmt: o.yFmt,
      yMax: o.yMax,
      series: o.series,
      legend: o.series.map((s) => ({ name: s.name, css: s.css, kind: 'ln' })).concat(o.ghost ? [{ name: 'Plan (blijeda linija)', css: 'var(--fg)', kind: 'ghostk' }] : []),
      emptyText: o.empty,
      table: o.table,
      readout: o.readout,
      aria: o.aria,
    };
  }

  function chIntensity(K) {
    const I = (a, k) => (a.iDen[k] ? (a.iNum[k] / a.iDen[k]) * 100 : null);
    const series = LIFTS.map(([k, n, css]) => ({ name: n, css, vals: K.act.map((a) => I(a, k)), ghost: K.plan.map((p) => I(p, k)) }));
    const f = (v) => (v == null ? '–' : num(v, 0) + ' %');
    return lineChart(K, {
      id: 'int',
      title: 'Intenzitet: prosjek',
      sub: 'Prosječni postotak maksimuma glavnih dizanja, vagano ponavljanjima.',
      series,
      ghost: true,
      yFmt: (v) => num(v, 0) + '%',
      empty: 'Još nema odrađenih serija',
      aria: 'Linijski graf prosječnog intenziteta po tjednu za čučanj, bench i mrtvo dizanje.',
      table: { head: ['Tj.', 'Čučanj', 'Bench', 'Mrtvo', 'Plan Č', 'Plan B', 'Plan M'], rows: K.act.map((a, i) => [String(i + 1), f(I(a, 'S')), f(I(a, 'B')), f(I(a, 'D')), f(I(K.plan[i], 'S')), f(I(K.plan[i], 'B')), f(I(K.plan[i], 'D'))]) },
      readout: (i) => ({
        title: tTitle(i),
        items: LIFTS.map(([k, n, css]) => ({ css, kind: 'ln', value: f(I(K.act[i], k)), name: n.toLowerCase() + ' (plan ' + f(I(K.plan[i], k)) + ')' })),
      }),
    });
  }

  function chPeak(K) {
    const P = (a, k) => (a.iMax[k] > 0 ? a.iMax[k] * 100 : null);
    const series = LIFTS.map(([k, n, css]) => ({ name: n, css, vals: K.act.map((a) => P(a, k)), ghost: K.plan.map((p) => P(p, k)) }));
    const f = (v) => (v == null ? '–' : num(v, 0) + ' %');
    return lineChart(K, {
      id: 'peak',
      title: 'Intenzitet: najteža serija',
      sub: 'Najveći postotak maksimuma u tjednu za svako dizanje.',
      series,
      ghost: true,
      yFmt: (v) => num(v, 0) + '%',
      empty: 'Još nema odrađenih serija',
      aria: 'Linijski graf najteže serije u tjednu kao postotka maksimuma.',
      table: { head: ['Tj.', 'Čučanj', 'Bench', 'Mrtvo', 'Plan Č', 'Plan B', 'Plan M'], rows: K.act.map((a, i) => [String(i + 1), f(P(a, 'S')), f(P(a, 'B')), f(P(a, 'D')), f(P(K.plan[i], 'S')), f(P(K.plan[i], 'B')), f(P(K.plan[i], 'D'))]) },
      readout: (i) => ({
        title: tTitle(i),
        items: LIFTS.map(([k, n, css]) => ({ css, kind: 'ln', value: f(P(K.act[i], k)), name: n.toLowerCase() + ' (plan ' + f(P(K.plan[i], k)) + ')' })),
      }),
    });
  }

  function chZones(K) {
    const planZ = K.plan.map((p) => sum(p.zones));
    return {
      id: 'zones',
      title: 'Intenzitet: zone',
      sub: 'Ponavljanja glavnih dizanja po zonama postotka maksimuma. Crtica je plan.',
      x: K.x,
      phases: K.phases,
      mode: 'stack',
      defIdx: K.defIdx,
      series: ZN.map(([n, css], z) => ({ name: n, css, vals: K.act.map((a) => a.zones[z]) })),
      marks: { vals: planZ },
      legend: ZN.map(([n, css]) => ({ name: n, css, kind: 'sw' })).concat([{ name: 'Plan', css: 'var(--fg)', kind: 'tick' }]),
      emptyText: 'Još nema odrađenih serija',
      table: { head: ['Tj.', '< 70 %', '70–80 %', '80–90 %', '≥ 90 %', 'Ukupno', 'Plan'], rows: K.act.map((a, i) => [String(i + 1), a.zones[0], a.zones[1], a.zones[2], a.zones[3], sum(a.zones), planZ[i]]) },
      readout: (i) => ({
        title: tTitle(i),
        items: ZN.map(([n, css], z) => ({ css, kind: 'sw', value: String(K.act[i].zones[z]), name: n })).concat([{ value: sum(K.act[i].zones) + ' / ' + planZ[i], name: 'ponavljanja / plan' }]),
      }),
      aria: 'Složeni stupčasti graf: ponavljanja po zonama intenziteta za svaki tjedan.',
    };
  }

  function chE1(K) {
    const E = (a, k) => (a.e1[k] > 0 ? a.e1[k] : null);
    const M = C.state.maxes;
    const f = (v) => (v == null ? '–' : num(v, 0) + ' kg');
    return lineChart(K, {
      id: 'e1',
      title: 'Procijenjeni max (e1RM)',
      sub: 'Najbolja procjena u tjednu iz serija s upisanim RPE (do 8 ponavljanja, RPE od 6). Maksimumi u aplikaciji: ' + M.S + ' / ' + M.B + ' / ' + M.D + ' kg.',
      series: LIFTS.map(([k, n, css]) => ({ name: n, css, vals: K.act.map((a) => E(a, k)) })),
      yFmt: (v) => num(v, 0),
      empty: 'Upiši RPE uz odrađene serije pa će se procjena pojaviti',
      aria: 'Linijski graf procijenjenog maksimuma po tjednu.',
      table: { head: ['Tj.', 'Čučanj', 'Bench', 'Mrtvo'], rows: K.act.map((a, i) => [String(i + 1), f(E(a, 'S')), f(E(a, 'B')), f(E(a, 'D'))]) },
      readout: (i) => ({ title: tTitle(i), items: LIFTS.map(([k, n, css]) => ({ css, kind: 'ln', value: f(E(K.act[i], k)), name: n.toLowerCase() })) }),
    });
  }

  function chRpe(K) {
    const R = (a) => (a.rpeN ? a.rpeSum / a.rpeN : null);
    const f = (v) => (v == null ? '–' : num(v, 1));
    return lineChart(K, {
      id: 'rpe',
      title: 'Napor: prosječni RPE',
      sub: 'Prosjek upisanih RPE vrijednosti. Ako RPE nije upisan, uzima se sredina planiranog raspona.',
      series: [{ name: 'RPE', css: 'var(--c-r)', vals: K.act.map(R), ghost: K.plan.map(R) }],
      ghost: true,
      yFmt: (v) => num(v, 1),
      yMax: 10,
      empty: 'Još nema odrađenih serija',
      aria: 'Linijski graf prosječnog RPE po tjednu.',
      table: { head: ['Tj.', 'RPE', 'Plan'], rows: K.act.map((a, i) => [String(i + 1), f(R(a)), f(R(K.plan[i]))]) },
      readout: (i) => ({ title: tTitle(i), items: [{ css: 'var(--c-r)', kind: 'ln', value: f(R(K.act[i])), name: 'RPE (plan ' + f(R(K.plan[i])) + ')' }] }),
    });
  }

  /* ---------- vremenski grafovi ---------- */
  let RB = null;
  function rangeBounds() {
    const R = C.state.ui.range || '90';
    const t1 = C.isoOf(C.today());
    let t0;
    if (R === 'all') {
      const first = WEEKS[0].days[0].date;
      const ds = C.wellDates();
      t0 = ds.length && ds[0] < first ? ds[0] : first;
    } else t0 = C.addDays(t1, -(+R - 1));
    if (C.dayDiff(C.parse(t1), C.parse(t0)) < 13) t0 = C.addDays(t1, -13);
    return { t0, t1 };
  }

  function timeSpec(o) {
    const ds = C.wellDates().filter((d) => d >= RB.t0 && d <= RB.t1 && C.getWell(d)[o.field] != null);
    const pts = ds.map((d) => ({ d, v: +C.getWell(d)[o.field] }));
    const avg = pts.length > 1
      ? pts.map((p) => {
          const lo = C.addDays(p.d, -6);
          const win = pts.filter((q) => q.d >= lo && q.d <= p.d);
          return { d: p.d, v: sum(win.map((q) => q.v)) / win.length };
        })
      : [];
    const unit = o.unit ? ' ' + o.unit : '';
    return {
      kind: 'time',
      id: o.id,
      title: o.title,
      sub: o.sub,
      t0: RB.t0,
      t1: RB.t1,
      pts,
      avg,
      css: o.css,
      refs: o.refs,
      band: o.band,
      dec: o.dec,
      yFloor: o.yFloor,
      line2: o.line2 ? o.line2(pts) : null,
      h: 190,
      legend: o.legend || [],
      emptyText: o.empty,
      table: { head: ['Datum', o.label, 'Prosjek 7 d'], rows: pts.map((p, i) => [C.fmtD(p.d), num(p.v, o.dec), avg[i] ? num(avg[i].v, o.dec) : '–']).reverse() },
      readout: (i) => {
        if (i < 0 || !pts[i]) return null;
        const p = pts[i];
        const items = [{ css: o.css, kind: 'ln', value: num(p.v, o.dec) + unit, name: o.label.toLowerCase() }];
        if (avg[i]) items.push({ value: num(avg[i].v, o.dec) + unit, name: 'prosjek 7 dana' });
        if (o.extra) o.extra(C.getWell(p.d)).forEach((x) => items.push(x));
        return { title: U.fmtLong(p.d), items };
      },
      aria: o.title + ': dnevni unosi i prosjek 7 dana.',
    };
  }

  // plan rezanja: 0,3 kg tjedno od prvog upisanog vaganja, ne ispod 83 kg
  function weightPlan(pts) {
    const all = C.wellDates().filter((d) => C.getWell(d).w != null);
    if (!pts.length || !all.length) return null;
    const d0 = all[0];
    const w0 = +C.getWell(d0).w;
    const at = (d) => Math.max(83, w0 - (0.3 * C.dayDiff(C.parse(d), C.parse(d0))) / 7);
    const a = d0 > RB.t0 ? d0 : RB.t0;
    if (a >= RB.t1) return null;
    return [
      { d: a, v: at(a) },
      { d: RB.t1, v: at(RB.t1) },
    ];
  }

  function timeCharts() {
    return [
      timeSpec({ id: 'w', title: 'Tjelesna težina', sub: 'Točke su dnevna vaganja, linija je prosjek 7 dana. Siva crta je 83 kg.', field: 'w', label: 'Težina', unit: 'kg', dec: 1, css: 'var(--c-s)', refs: [{ y: 83, label: '83 kg' }], line2: weightPlan, legend: [{ name: 'Težina', css: 'var(--c-s)', kind: 'ln' }, { name: 'Plan −0,3 kg tjedno', css: 'var(--muted)', kind: 'ln' }], empty: 'Upiši težinu na kartici Oporavak' }),
      timeSpec({ id: 'sleep', title: 'Spavanje', sub: 'Sati sna po noći, prosjek 7 dana i raspon 7–9 h.', field: 'sleepH', label: 'Spavanje', unit: 'h', dec: 1, css: 'var(--c-r)', band: { lo: 7, hi: 9, label: 'cilj 7–9 h' }, empty: 'Upiši san ili poveži Garmin na kartici Oporavak', extra: (rec) => (rec.score != null ? [{ value: String(rec.score), name: 'ocjena sna' }] : []) }),
      timeSpec({ id: 'hrv', title: 'HRV preko noći', sub: 'Prosječni noćni HRV u ms.', field: 'hrv', label: 'HRV', unit: 'ms', dec: 0, css: 'var(--c-d)', empty: 'Upiši HRV ili poveži Garmin na kartici Oporavak' }),
      timeSpec({ id: 'rhr', title: 'Puls u mirovanju', sub: 'Otkucaji u minuti.', field: 'rhr', label: 'Puls', unit: 'bpm', dec: 0, css: 'var(--c-b)', empty: 'Upiši puls ili poveži Garmin na kartici Oporavak' }),
      timeSpec({ id: 'feel', title: 'Osjećaj', sub: 'Subjektivna ocjena dana od 1 (loše) do 5 (odlično).', field: 'feel', label: 'Osjećaj', unit: '', dec: 0, css: 'var(--c-o)', empty: 'Ocijeni dan na kartici Oporavak' }),
    ];
  }

  /* ---------- sažetak ---------- */
  function tile(label, value, sub) {
    return '<div class="tile"><div class="lb">' + esc(label) + '</div><div class="vl">' + esc(value) + '</div><div class="sb">' + esc(sub) + '</div></div>';
  }
  function last7(field) {
    const t1 = C.isoOf(C.today());
    const lo = C.addDays(t1, -6);
    const v = C.wellDates().filter((d) => d >= lo && d <= t1 && C.getWell(d)[field] != null).map((d) => +C.getWell(d)[field]);
    return v;
  }
  function tiles() {
    const now = U.nowWeek();
    const a = C.weekAgg(now, 'actual');
    const p = C.weekAgg(now, 'plan');
    const sl = last7('sleepH');
    const hv = last7('hrv');
    const ws = C.wellDates().filter((d) => C.getWell(d).w != null);
    const wLast = ws.length ? +C.getWell(ws[ws.length - 1]).w : null;
    const t = [];
    t.push(tile('Serije, tjedan ' + now, a.total + ' / ' + p.total, 'odrađeno / plan'));
    t.push(tile('Tonaža, tjedan ' + now, num(tonOf(a), 1) + ' t', 'plan ' + num(tonOf(p), 1) + ' t'));
    t.push(tile('Spavanje, 7 dana', sl.length ? num(sum(sl) / sl.length, 1) + ' h' : '–', sl.length ? sl.length + ' unosa' : 'nema unosa'));
    t.push(tile('HRV, 7 dana', hv.length ? num(sum(hv) / hv.length, 0) + ' ms' : '–', hv.length ? hv.length + ' unosa' : 'nema unosa'));
    const rh = last7('rhr');
    t.push(tile('Puls u mirovanju, 7 dana', rh.length ? num(sum(rh) / rh.length, 0) + ' bpm' : '–', rh.length ? rh.length + ' unosa' : 'nema unosa'));
    t.push(tile('Težina', wLast != null ? num(wLast, 1) + ' kg' : '–', wLast != null ? (wLast > 83 ? 'još ' + num(wLast - 83, 1) + ' kg do 83' : 'u kategoriji 83 kg') : 'nema unosa'));
    return t.join('');
  }

  /* ---------- prikaz ---------- */
  function render(view) {
    CH.clear();
    RB = rangeBounds();
    const R = C.state.ui.range || '90';
    const seg = [['30', '30 dana'], ['90', '90 dana'], ['all', 'Od početka']];
    view.innerHTML =
      (C.anyDone() ? '' : '<div class="banner" style="margin-top:18px">Grafovi se pune dok označavaš odrađene serije kvačicom na kartici Trening. Crtice i blijede linije prikazuju plan.</div>') +
      '<div class="sec"><h2>Pregled</h2><div class="tiles">' + tiles() + '</div></div>' +
      '<div class="sec"><h2>Trening</h2><div class="charts" id="chW"></div></div>' +
      '<div class="sec"><div class="whead" style="margin:0 0 10px"><h2 style="margin:0;font-family:var(--f-display);font-size:26px;text-transform:uppercase">Tijelo i oporavak</h2>' +
      '<div class="seg" role="group" aria-label="Razdoblje">' + seg.map((s) => '<button type="button" data-range="' + s[0] + '" aria-pressed="' + (R === s[0]) + '">' + s[1] + '</button>').join('') + '</div></div>' +
      '<div class="charts" id="chT"></div></div>';
    const K = weekCtx();
    const cw = $('#chW', view);
    [chSets, chTon, chIntensity, chPeak, chZones, chE1, chRpe].forEach((f) => CH.mount(cw, f(K)));
    const ct = $('#chT', view);
    timeCharts().forEach((s) => CH.mount(ct, s));
  }

  function click(e) {
    const b = e.target.closest('button');
    if (!b || !b.dataset.range) return;
    C.state.ui.range = b.dataset.range;
    C.save();
    const y = window.scrollY;
    PL.nav.repaint();
    window.scrollTo(0, y);
  }

  PL.views.g = { render, click };
})();
