/* Mali SVG graf-engine: tjedni stupci (složeni), tjedne linije i vremenski nizovi.
   Boje dolaze iz CSS varijabli, tekst nikad ne nosi boju serije, svaki graf ima čitač vrijednosti i tablicu. */
(function () {
  'use strict';
  const PL = (window.PL = window.PL || {});

  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const f2 = (n) => Math.round(n * 100) / 100;

  function num(v, dec) {
    if (v == null || isNaN(v)) return '–';
    const s = Math.abs(v).toFixed(dec || 0);
    const parts = s.split('.');
    const i = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    return (v < 0 ? '−' : '') + i + (parts[1] ? ',' + parts[1] : '');
  }
  function axisNum(v, dec) {
    if (Math.abs(v) >= 10000) return num(v / 1000, 0) + 'K';
    return num(v, dec || 0);
  }

  function niceTicks(min, max, count) {
    if (!(max > min)) max = min + 1;
    const span = max - min;
    const raw = span / (count || 4);
    const mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const norm = raw / mag;
    const step = (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10) * mag;
    const lo = Math.floor(min / step + 1e-9) * step;
    const hi = Math.ceil(max / step - 1e-9) * step;
    const ticks = [];
    for (let v = lo; v <= hi + step * 1e-6; v += step) ticks.push(Math.round(v * 1e6) / 1e6);
    return { lo, hi, step, ticks };
  }
  function decFor(step) {
    return step >= 1 ? 0 : step >= 0.1 ? 1 : 2;
  }

  function colPath(x, y, w, h, r) {
    r = Math.max(0, Math.min(r, h, w / 2));
    return 'M' + f2(x) + ',' + f2(y + h) + ' L' + f2(x) + ',' + f2(y + r) + ' Q' + f2(x) + ',' + f2(y) + ' ' + f2(x + r) + ',' + f2(y) +
      ' L' + f2(x + w - r) + ',' + f2(y) + ' Q' + f2(x + w) + ',' + f2(y) + ' ' + f2(x + w) + ',' + f2(y + r) + ' L' + f2(x + w) + ',' + f2(y + h) + ' Z';
  }
  function linePath(pts) {
    let d = '';
    let pen = false;
    pts.forEach((p) => {
      if (!p) {
        pen = false;
        return;
      }
      d += (pen ? ' L' : ' M') + f2(p[0]) + ',' + f2(p[1]);
      pen = true;
    });
    return d.trim();
  }

  /* ---------- zajednički dijelovi kartice ---------- */
  const registry = [];

  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function key(css, kind) {
    const k = el('i', 'k ' + kind);
    if (css) k.style.setProperty('--kc', css);
    return k;
  }

  function buildLegend(card, spec) {
    const lg = card.querySelector('.legend');
    lg.textContent = '';
    const items = spec.legend || [];
    if (items.length < 2 && !spec.legendAlways) return;
    items.forEach((it) => {
      const s = el('span', 'lg');
      s.appendChild(key(it.css, it.kind || 'sw'));
      s.appendChild(document.createTextNode(it.name));
      lg.appendChild(s);
    });
  }

  function buildTable(card, spec) {
    const wrap = card.querySelector('.tw');
    wrap.textContent = '';
    if (!spec.table) return;
    const t = document.createElement('table');
    const thead = document.createElement('thead');
    const tr = document.createElement('tr');
    spec.table.head.forEach((h, i) => {
      const th = document.createElement('th');
      th.textContent = h;
      if (i > 0) th.className = 'n';
      tr.appendChild(th);
    });
    thead.appendChild(tr);
    t.appendChild(thead);
    const tb = document.createElement('tbody');
    spec.table.rows.forEach((r) => {
      const row = document.createElement('tr');
      r.forEach((c, i) => {
        const td = document.createElement('td');
        td.textContent = c == null ? '–' : c;
        if (i > 0) td.className = 'n';
        row.appendChild(td);
      });
      tb.appendChild(row);
    });
    t.appendChild(tb);
    wrap.appendChild(t);
  }

  function setReadout(card, spec, i) {
    const ro = card.querySelector('.readout');
    ro.textContent = '';
    const info = spec.readout(i);
    if (!info) {
      ro.appendChild(el('span', 'ro-t', spec.emptyText || 'Nema podataka'));
      return;
    }
    ro.appendChild(el('span', 'ro-t', info.title));
    info.items.forEach((it) => {
      const s = el('span', 'ri' + (it.ghost ? ' ghost' : ''));
      if (it.css) s.appendChild(key(it.css, it.kind || 'ln'));
      s.appendChild(el('b', null, it.value));
      s.appendChild(el('span', 'rn', it.name));
      ro.appendChild(s);
    });
  }

  /* ---------- tjedni graf ---------- */
  function drawWeek(card, spec) {
    const host = card.querySelector('.plot');
    const W = Math.max(280, Math.floor(host.clientWidth) || 320);
    const H = spec.h || 210;
    const m = { l: 42, r: 8, t: spec.phases ? 22 : 10, b: 24 };
    const n = spec.x.length;
    const pw = W - m.l - m.r;
    const ph = H - m.t - m.b;
    const slot = pw / Math.max(n, 1);
    const stack = spec.mode === 'stack';

    const vals = [];
    const totals = [];
    if (stack) {
      for (let i = 0; i < n; i++) {
        let t = 0;
        spec.series.forEach((s) => (t += s.vals[i] || 0));
        totals.push(t);
        vals.push(t);
      }
      if (spec.marks) spec.marks.vals.forEach((v) => v != null && vals.push(v));
    } else {
      spec.series.forEach((s) => {
        s.vals.forEach((v) => v != null && vals.push(v));
        if (s.ghost) s.ghost.forEach((v) => v != null && vals.push(v));
      });
    }
    const hasData = stack ? vals.some((v) => v > 0) : vals.length > 0;
    let lo = 0;
    let hi = 1;
    if (hasData) {
      if (stack) {
        hi = Math.max.apply(null, vals) * 1.05;
      } else {
        lo = Math.min.apply(null, vals);
        hi = Math.max.apply(null, vals);
        const pad = (hi - lo || Math.abs(hi) * 0.1 || 1) * 0.15;
        lo -= pad;
        hi += pad;
        if (spec.yMax != null) hi = Math.min(hi, spec.yMax);
        if (spec.yFloor != null) lo = Math.max(lo, spec.yFloor);
      }
    }
    const T = niceTicks(lo, hi, 4);
    const dec = decFor(T.step);
    const yFmt = spec.yFmt || ((v) => axisNum(v, dec));
    const Y = (v) => m.t + ph - ((v - T.lo) / (T.hi - T.lo)) * ph;
    const X = (i) => m.l + slot * (i + 0.5);

    const p = [];
    p.push('<svg class="svg" viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '" tabindex="0" role="img" aria-label="' + esc(spec.aria || spec.title) + '">');

    // faze
    if (spec.phases) {
      spec.phases.forEach((g, gi) => {
        const x0 = m.l + slot * g.from;
        const w = slot * (g.to - g.from + 1);
        if (gi % 2 === 0) p.push('<rect x="' + f2(x0) + '" y="' + m.t + '" width="' + f2(w) + '" height="' + ph + '" class="band"/>');
        if (w >= g.abbr.length * 6.4 + 2) p.push('<text x="' + f2(x0 + w / 2) + '" y="' + (m.t - 7) + '" text-anchor="middle" class="tk ph">' + esc(g.abbr) + '</text>');
      });
    }
    // mreža i os y
    T.ticks.forEach((t) => {
      const y = Y(t);
      p.push('<line x1="' + m.l + '" x2="' + (W - m.r) + '" y1="' + f2(y) + '" y2="' + f2(y) + '" class="' + (Math.abs(t - T.lo) < 1e-9 ? 'axis' : 'grid') + '"/>');
      p.push('<text x="' + (m.l - 6) + '" y="' + f2(y + 3.5) + '" text-anchor="end" class="tk">' + esc(yFmt(t)) + '</text>');
    });
    // os x
    for (let i = 0; i < n; i++) {
      const show = n <= 14 ? true : i === 0 || (spec.x[i].num % 5 === 0);
      if (show) p.push('<text x="' + f2(X(i)) + '" y="' + (H - 7) + '" text-anchor="middle" class="tk">' + esc(spec.x[i].label) + '</text>');
    }

    p.push('<rect class="hl" x="0" y="' + m.t + '" width="' + f2(slot) + '" height="' + ph + '" visibility="hidden"/>');

    if (stack) {
      const bw = Math.min(24, Math.max(3, slot - 3));
      for (let i = 0; i < n; i++) {
        let cum = 0;
        let top = -1;
        spec.series.forEach((s, si) => {
          if ((s.vals[i] || 0) > 0) top = si;
        });
        spec.series.forEach((s, si) => {
          const v = s.vals[i] || 0;
          if (v <= 0) return;
          const yHi = Y(cum + v);
          const yLo = Y(cum) - (cum > 0 ? 2 : 0);
          const h = Math.max(1, yLo - yHi);
          const x0 = X(i) - bw / 2;
          if (si === top) p.push('<path d="' + colPath(x0, yHi, bw, h, 4) + '" style="fill:' + s.css + '"/>');
          else p.push('<rect x="' + f2(x0) + '" y="' + f2(yHi) + '" width="' + f2(bw) + '" height="' + f2(h) + '" style="fill:' + s.css + '"/>');
          cum += v;
        });
        if (spec.marks && spec.marks.vals[i] != null && spec.marks.vals[i] > 0) {
          const y = Y(spec.marks.vals[i]);
          p.push('<line x1="' + f2(X(i) - bw / 2) + '" x2="' + f2(X(i) + bw / 2) + '" y1="' + f2(y) + '" y2="' + f2(y) + '" class="mark"/>');
        }
      }
    } else {
      spec.series.forEach((s) => {
        if (s.ghost) p.push('<path d="' + linePath(s.ghost.map((v, i) => (v == null ? null : [X(i), Y(v)]))) + '" class="ln ghostln" style="stroke:' + s.css + '"/>');
      });
      spec.series.forEach((s) => {
        p.push('<path d="' + linePath(s.vals.map((v, i) => (v == null ? null : [X(i), Y(v)]))) + '" class="ln" style="stroke:' + s.css + '"/>');
        let last = -1;
        s.vals.forEach((v, i) => {
          if (v != null) last = i;
        });
        if (last >= 0) p.push('<circle cx="' + f2(X(last)) + '" cy="' + f2(Y(s.vals[last])) + '" r="4" style="fill:' + s.css + '" class="dot"/>');
      });
      p.push('<line class="xh" x1="0" x2="0" y1="' + m.t + '" y2="' + (m.t + ph) + '" visibility="hidden"/>');
      spec.series.forEach((s, si) => p.push('<circle class="hd" data-s="' + si + '" r="4.5" style="fill:' + s.css + '" visibility="hidden"/>'));
    }
    if (!hasData) p.push('<text x="' + f2(m.l + pw / 2) + '" y="' + f2(m.t + ph / 2) + '" text-anchor="middle" class="tk empty">' + esc(spec.emptyText || 'Još nema podataka') + '</text>');
    p.push('</svg>');
    host.innerHTML = p.join('');

    const svg = host.querySelector('svg');
    const hl = svg.querySelector('.hl');
    const xh = svg.querySelector('.xh');
    const hds = svg.querySelectorAll('.hd');
    let cur = spec.defIdx != null ? clamp(spec.defIdx, 0, n - 1) : n - 1;
    const def = cur;

    function activate(i, sticky) {
      i = clamp(i, 0, n - 1);
      cur = i;
      if (stack) {
        hl.setAttribute('x', f2(m.l + slot * i));
        hl.setAttribute('visibility', 'visible');
      } else {
        xh.setAttribute('x1', f2(X(i)));
        xh.setAttribute('x2', f2(X(i)));
        xh.setAttribute('visibility', 'visible');
        spec.series.forEach((s, si) => {
          const v = s.vals[i];
          const d = hds[si];
          if (v == null) d.setAttribute('visibility', 'hidden');
          else {
            d.setAttribute('cx', f2(X(i)));
            d.setAttribute('cy', f2(Y(v)));
            d.setAttribute('visibility', 'visible');
          }
        });
      }
      setReadout(card, spec, i);
      if (sticky) card.dataset.sticky = '1';
    }
    function idxOf(ev) {
      const r = svg.getBoundingClientRect();
      const x = (ev.clientX - r.left) * (W / r.width);
      return clamp(Math.floor((x - m.l) / slot), 0, n - 1);
    }
    svg.addEventListener('pointermove', (ev) => activate(idxOf(ev)));
    svg.addEventListener('pointerdown', (ev) => activate(idxOf(ev), true));
    svg.addEventListener('pointerleave', () => {
      if (!card.dataset.sticky) reset();
    });
    function reset() {
      delete card.dataset.sticky;
      hl.setAttribute('visibility', 'hidden');
      if (xh) xh.setAttribute('visibility', 'hidden');
      hds.forEach((d) => d.setAttribute('visibility', 'hidden'));
      cur = def;
      setReadout(card, spec, def);
    }
    svg.addEventListener('keydown', (ev) => {
      if (ev.key === 'ArrowLeft') activate(cur - 1, true);
      else if (ev.key === 'ArrowRight') activate(cur + 1, true);
      else if (ev.key === 'Home') activate(0, true);
      else if (ev.key === 'End') activate(n - 1, true);
      else if (ev.key === 'Escape') reset();
      else return;
      ev.preventDefault();
    });
    svg.addEventListener('blur', () => {
      if (!card.dataset.sticky) reset();
    });
    setReadout(card, spec, def);
  }

  /* ---------- vremenski graf (dnevni unosi + 7-dnevni prosjek) ---------- */
  function drawTime(card, spec) {
    const host = card.querySelector('.plot');
    const W = Math.max(280, Math.floor(host.clientWidth) || 320);
    const H = spec.h || 190;
    const m = { l: 42, r: 10, t: 12, b: 24 };
    const pw = W - m.l - m.r;
    const ph = H - m.t - m.b;
    const parse = PL.core.parse;
    const t0 = parse(spec.t0);
    const days = Math.max(1, PL.core.dayDiff(parse(spec.t1), t0));
    const N = days + 1;
    const dayIdx = (iso) => PL.core.dayDiff(parse(iso), t0);
    const X = (k) => m.l + 6 + (k / Math.max(1, days)) * (pw - 12);

    const vals = [];
    spec.pts.forEach((p) => vals.push(p.v));
    spec.avg.forEach((p) => vals.push(p.v));
    (spec.refs || []).forEach((r) => vals.push(r.y));
    if (spec.band) {
      vals.push(spec.band.lo);
      vals.push(spec.band.hi);
    }
    (spec.line2 || []).forEach((p) => vals.push(p.v));
    const hasData = spec.pts.length > 0;
    let lo = 0;
    let hi = 1;
    if (vals.length) {
      lo = Math.min.apply(null, vals);
      hi = Math.max.apply(null, vals);
      const pad = (hi - lo || 1) * 0.12;
      lo -= pad;
      hi += pad;
      if (spec.yFloor != null) lo = Math.max(lo, spec.yFloor);
    }
    const T = niceTicks(lo, hi, 4);
    const dec = Math.min(spec.dec != null ? spec.dec : 9, decFor(T.step));
    const Y = (v) => m.t + ph - ((v - T.lo) / (T.hi - T.lo)) * ph;

    const p = [];
    p.push('<svg class="svg" viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '" tabindex="0" role="img" aria-label="' + esc(spec.aria || spec.title) + '">');
    if (spec.band) {
      const y1 = Y(spec.band.hi);
      const y2 = Y(spec.band.lo);
      p.push('<rect x="' + m.l + '" y="' + f2(y1) + '" width="' + pw + '" height="' + f2(y2 - y1) + '" class="band"/>');
      p.push('<text x="' + (W - m.r - 4) + '" y="' + f2(y1 + 11) + '" text-anchor="end" class="tk">' + esc(spec.band.label) + '</text>');
    }
    T.ticks.forEach((t) => {
      const y = Y(t);
      p.push('<line x1="' + m.l + '" x2="' + (W - m.r) + '" y1="' + f2(y) + '" y2="' + f2(y) + '" class="' + (Math.abs(t - T.lo) < 1e-9 ? 'axis' : 'grid') + '"/>');
      p.push('<text x="' + (m.l - 6) + '" y="' + f2(y + 3.5) + '" text-anchor="end" class="tk">' + esc(num(t, dec)) + '</text>');
    });
    // oznake datuma
    const nt = Math.min(5, N);
    for (let q = 0; q < nt; q++) {
      const k = nt === 1 ? 0 : Math.round((q * days) / (nt - 1));
      const d = PL.core.isoOf(new Date(t0.getFullYear(), t0.getMonth(), t0.getDate() + k));
      p.push('<text x="' + f2(X(k)) + '" y="' + (H - 7) + '" text-anchor="' + (q === 0 ? 'start' : q === nt - 1 ? 'end' : 'middle') + '" class="tk">' + esc(PL.core.fmtD(d)) + '</text>');
    }
    (spec.refs || []).forEach((r) => {
      const y = Y(r.y);
      p.push('<line x1="' + m.l + '" x2="' + (W - m.r) + '" y1="' + f2(y) + '" y2="' + f2(y) + '" class="ref"/>');
      p.push('<text x="' + (W - m.r - 4) + '" y="' + f2(y - 4) + '" text-anchor="end" class="tk">' + esc(r.label) + '</text>');
    });
    if (spec.line2 && spec.line2.length > 1) {
      p.push('<path d="' + linePath(spec.line2.map((q) => [X(dayIdx(q.d)), Y(q.v)])) + '" class="ln plan2"/>');
    }
    const many = spec.pts.length > 45;
    if (many) p.push('<path d="' + linePath(spec.pts.map((q) => [X(dayIdx(q.d)), Y(q.v)])) + '" class="ln raw" style="stroke:' + spec.css + '"/>');
    if (spec.avg.length > 1) p.push('<path d="' + linePath(spec.avg.map((q) => [X(dayIdx(q.d)), Y(q.v)])) + '" class="ln" style="stroke:' + spec.css + '"/>');
    if (!many) spec.pts.forEach((q) => p.push('<circle cx="' + f2(X(dayIdx(q.d))) + '" cy="' + f2(Y(q.v)) + '" r="4" style="fill:' + spec.css + '" class="dot"/>'));
    else if (spec.pts.length) {
      const q = spec.pts[spec.pts.length - 1];
      p.push('<circle cx="' + f2(X(dayIdx(q.d))) + '" cy="' + f2(Y(q.v)) + '" r="4" style="fill:' + spec.css + '" class="dot"/>');
    }
    p.push('<line class="xh" x1="0" x2="0" y1="' + m.t + '" y2="' + (m.t + ph) + '" visibility="hidden"/>');
    p.push('<circle class="hd" r="5.5" fill="none" style="stroke:' + spec.css + '" stroke-width="2" visibility="hidden"/>');
    if (!hasData) p.push('<text x="' + f2(m.l + pw / 2) + '" y="' + f2(m.t + ph / 2) + '" text-anchor="middle" class="tk empty">' + esc(spec.emptyText || 'Još nema unosa') + '</text>');
    p.push('</svg>');
    host.innerHTML = p.join('');

    const svg = host.querySelector('svg');
    const xh = svg.querySelector('.xh');
    const hd = svg.querySelector('.hd');
    const list = spec.pts.map((q) => ({ k: dayIdx(q.d), d: q.d, v: q.v }));
    let cur = list.length - 1;
    const def = cur;

    function activate(i, sticky) {
      if (!list.length) return;
      i = clamp(i, 0, list.length - 1);
      cur = i;
      const q = list[i];
      xh.setAttribute('x1', f2(X(q.k)));
      xh.setAttribute('x2', f2(X(q.k)));
      xh.setAttribute('visibility', 'visible');
      hd.setAttribute('cx', f2(X(q.k)));
      hd.setAttribute('cy', f2(Y(q.v)));
      hd.setAttribute('visibility', 'visible');
      setReadout(card, spec, i);
      if (sticky) card.dataset.sticky = '1';
    }
    function nearest(ev) {
      const r = svg.getBoundingClientRect();
      const x = (ev.clientX - r.left) * (W / r.width);
      let best = 0;
      let bd = 1e9;
      list.forEach((q, i) => {
        const dd = Math.abs(X(q.k) - x);
        if (dd < bd) {
          bd = dd;
          best = i;
        }
      });
      return best;
    }
    function reset() {
      delete card.dataset.sticky;
      xh.setAttribute('visibility', 'hidden');
      hd.setAttribute('visibility', 'hidden');
      cur = def;
      setReadout(card, spec, def);
    }
    svg.addEventListener('pointermove', (ev) => activate(nearest(ev)));
    svg.addEventListener('pointerdown', (ev) => activate(nearest(ev), true));
    svg.addEventListener('pointerleave', () => {
      if (!card.dataset.sticky) reset();
    });
    svg.addEventListener('keydown', (ev) => {
      if (ev.key === 'ArrowLeft') activate(cur - 1, true);
      else if (ev.key === 'ArrowRight') activate(cur + 1, true);
      else if (ev.key === 'Home') activate(0, true);
      else if (ev.key === 'End') activate(list.length - 1, true);
      else if (ev.key === 'Escape') reset();
      else return;
      ev.preventDefault();
    });
    svg.addEventListener('blur', () => {
      if (!card.dataset.sticky) reset();
    });
    setReadout(card, spec, def);
  }

  /* ---------- javno sučelje ---------- */
  function draw(card, spec) {
    buildLegend(card, spec);
    buildTable(card, spec);
    if (spec.kind === 'time') drawTime(card, spec);
    else drawWeek(card, spec);
  }
  function mount(parent, spec) {
    const card = el('section', 'chart');
    card.id = 'ch-' + spec.id;
    const head = el('header', 'ch-head');
    head.appendChild(el('h3', null, spec.title));
    if (spec.sub) head.appendChild(el('p', 'sub', spec.sub));
    card.appendChild(head);
    card.appendChild(el('div', 'readout'));
    card.querySelector('.readout').setAttribute('aria-live', 'polite');
    card.appendChild(el('div', 'plot'));
    card.appendChild(el('div', 'legend'));
    const det = document.createElement('details');
    det.className = 'tbl';
    det.appendChild(el('summary', null, 'Prikaži tablicu'));
    det.appendChild(el('div', 'tw'));
    card.appendChild(det);
    parent.appendChild(card);
    draw(card, spec);
    registry.push({ card, spec });
    return card;
  }
  function clear() {
    registry.length = 0;
  }
  let rt = null;
  window.addEventListener('resize', () => {
    clearTimeout(rt);
    rt = setTimeout(() => registry.forEach((r) => r.card.isConnected && r.card.offsetParent !== null && draw(r.card, r.spec)), 160);
  });

  PL.charts = { mount, clear, num, axisNum };
})();
