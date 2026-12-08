/* Kartica "Trening": tjedan, dani, serije koje se uređuju, zamjena vježbe. */
(function () {
  'use strict';
  const PL = window.PL;
  const C = PL.core;
  const U = PL.ui;
  const L = PL.lib;
  const { esc, $, $$, fmtKg, split } = U;
  const WEEKS = C.WEEKS;

  const CHECK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';

  /* ---------- HTML ---------- */
  function planLine(it) {
    const ex = it.ex;
    const parts = ['Plan ' + it.nPlan + '×' + ex.r];
    if (!it.swapped && ex.p != null) parts.push(Math.round(ex.p * 1000) / 10 + ' %');
    if (ex.rpe) parts.push('RPE ' + String(ex.rpe).replace('-', '–'));
    return parts.join(' · ');
  }

  function setRow(it, s) {
    const ph = it.ex.rpe ? String(it.ex.rpe).replace('-', '–') : 'RPE';
    const n = s.i + 1;
    return (
      '<div class="srow' + (s.done ? ' done' : '') + '" data-i="' + s.i + '">' +
      '<span class="sn">' + n + '</span>' +
      '<input class="in' + (s.ov.kg ? ' chg' : '') + '" data-f="kg" type="text" inputmode="decimal" autocomplete="off" enterkeyhint="next" placeholder="kg" aria-label="Serija ' + n + ', kilaža u kg" value="' + esc(s.kg == null ? '' : fmtKg(s.kg)) + '">' +
      '<input class="in' + (s.ov.reps ? ' chg' : '') + '" data-f="reps" type="text" inputmode="numeric" autocomplete="off" enterkeyhint="next" placeholder="pon." aria-label="Serija ' + n + ', ponavljanja" value="' + esc(s.reps == null ? '' : s.reps) + '">' +
      '<input class="in' + (s.ov.rpe ? ' chg' : '') + '" data-f="rpe" type="text" inputmode="decimal" autocomplete="off" enterkeyhint="next" placeholder="' + esc(ph) + '" aria-label="Serija ' + n + ', RPE" value="' + esc(s.rpe == null ? '' : fmtKg(s.rpe)) + '">' +
      '<button type="button" class="chk" data-act="done" aria-pressed="' + (s.done ? 'true' : 'false') + '" aria-label="Serija ' + n + ' odrađena">' + CHECK + '</button>' +
      '</div>'
    );
  }

  function exHtml(w, d, e) {
    const ex = C.exOf(w, d, e);
    if (ex.rest) return '<div class="ex rest"><div class="name">' + esc(ex.n) + '</div>' + (ex.note ? '<div class="note">' + esc(ex.note) + '</div>' : '') + '</div>';
    if (ex.meet) return '<div class="ex meet"><div class="name">' + esc(ex.n) + '</div>' + (ex.note ? '<div class="note">' + esc(ex.note) + '</div>' : '') + '</div>';
    const it = C.instance(w, d, e);
    const nm = split(it.name);
    const allDone = it.n > 0 && it.sets.every((s) => s.done);
    let hint = '';
    if (it.planKg == null && it.last) hint = '<div class="hint">Zadnji put: ' + esc(fmtKg(it.last.kg)) + ' kg × ' + esc(it.last.reps) + ' (tjedan ' + it.last.w + ')</div>';
    return (
      '<div class="ex ' + (it.main ? 'main' : 'acc') + (allDone ? ' done' : '') + '" data-w="' + w + '" data-d="' + d + '" data-e="' + e + '">' +
      '<div class="exh"><div class="nm"><div class="name">' + esc(nm.t) + (nm.q ? '<span class="q">' + esc(nm.q) + '</span>' : '') + '</div>' +
      '<div class="planline">' + esc(planLine(it)) + '</div>' +
      (it.swapped ? '<div class="was">Umjesto: ' + esc(split(it.ex.n).t) + '</div>' : '') +
      hint +
      '</div>' +
      (it.main ? '' : '<button type="button" class="swapbtn" data-act="swap" aria-label="Zamijeni vježbu ' + esc(nm.t) + '">Zamijeni</button>') +
      '</div>' +
      '<div class="shead" aria-hidden="true"><span>#</span><span>kg</span><span>pon.</span><span>RPE</span><span></span></div>' +
      it.sets.map((s) => setRow(it, s)).join('') +
      '<div class="exact">' +
      '<button type="button" data-act="addset">+ Serija</button>' +
      '<button type="button" data-act="rmset"' + (it.n <= 1 ? ' hidden' : '') + '>− Serija</button>' +
      '<button type="button" data-act="reset"' + (it.modified ? '' : ' hidden') + '>Vrati plan</button>' +
      '</div>' +
      (ex.note ? '<div class="note">' + esc(ex.note) + '</div>' : '') +
      '</div>'
    );
  }

  function dayHtml(w, d, todayIso) {
    const day = WEEKS[w - 1].days[d];
    const st = C.dayStat(w, d);
    const isToday = day.date === todayIso;
    const note = C.state.notes[w + '-' + d] || '';
    return (
      '<article class="day' + (isToday ? ' today' : '') + '" data-w="' + w + '" data-d="' + d + '">' +
      '<div class="dh"><h3>' + esc(day.d) + '</h3><span class="date">' + C.fmtD(day.date) + '</span>' + (isToday ? '<span class="tag">Danas</span>' : '') + '<span class="sp"></span>' +
      (st.total ? '<span class="prog' + (st.done === st.total ? ' full' : '') + '">' + st.done + '/' + st.total + ' serija</span>' : '') +
      '</div>' +
      day.ex.map((_, e) => exHtml(w, d, e)).join('') +
      (st.total ? '<div class="dnote"><textarea rows="2" data-note placeholder="Bilješka za ovaj trening (osjećaj, tehnika, bolovi)…" aria-label="Bilješka za trening">' + esc(note) + '</textarea></div>' : '') +
      '</article>'
    );
  }

  let firstPaint = true;
  function render(view) {
    const cur = PL.route.week;
    const w = WEEKS[cur - 1];
    const NOW = U.nowWeek();
    const start = C.parse(WEEKS[0].days[0].date);
    const todayIso = C.isoOf(C.today());
    const M = C.state.maxes;
    let banner = '';
    if (!C.storageOk) banner += '<div class="banner warn">Pohrana u pregledniku nije dostupna, pa se upisi neće sačuvati.</div>';
    if (C.today() < start) banner += '<div class="banner">Program počinje u ponedjeljak ' + C.fmtD(WEEKS[0].days[0].date) + '2026. (za ' + C.dayDiff(start, C.today()) + ' dana).</div>';
    view.innerHTML =
      banner +
      '<div class="whead"><div>' +
      '<h2>Tjedan ' + cur + ' <small>· ' + esc(U.weekRange(w)) + '</small></h2>' +
      '<div class="phase" style="--c:' + U.phVar(w.phase) + '">' + esc(w.phase) + '</div>' +
      '<p class="wsub">' + esc(U.PH_TXT[w.phase] || '') + '</p></div>' +
      '<div class="nav">' +
      (cur !== NOW ? '<button type="button" class="btn primary" data-go="now">Ovaj tjedan</button>' : '') +
      '<button type="button" class="btn" data-go="prev"' + (cur === 1 ? ' disabled' : '') + '>← Prethodni</button>' +
      '<button type="button" class="btn" data-go="next"' + (cur === WEEKS.length ? ' disabled' : '') + '>Sljedeći →</button>' +
      '</div></div>' +
      '<div class="days">' + w.days.map((d, di) => dayHtml(cur, di, todayIso)).join('') + '</div>' +
      '<p class="small" style="margin-top:14px">Kilaže se računaju iz maksimuma (' + M.S + ' / ' + M.B + ' / ' + M.D + ' kg) i zaokružuju na 2,5 kg. Svako polje možeš promijeniti: izmjena vrijedi za tu i sljedeće serije koje još nisu odrađene. Plave vrijednosti odstupaju od plana. Kvačica zamrzava kilažu serije, pa kasnija promjena maksimuma ne mijenja povijest.</p>';
    if (firstPaint) {
      firstPaint = false;
      if (cur === NOW && !location.hash) {
        /* danas, a ako je dan odmora, sljedeći trening ovog tjedna */
        let t = $('.day.today', view);
        if (!t) {
          const di = w.days.findIndex((d) => d.date >= todayIso);
          if (di > 0) t = $('.day[data-d="' + di + '"]', view);
        }
        if (t) setTimeout(() => t.scrollIntoView({ block: 'start' }), 60);
      }
    }
  }

  /* ---------- pomoćne ---------- */
  const ctxOf = (el) => {
    const x = el.closest('.ex');
    return { el: x, w: +x.dataset.w, d: +x.dataset.d, e: +x.dataset.e };
  };

  function updateDay(day) {
    if (!day) return;
    const all = $$('.srow', day).length;
    const n = $$('.srow.done', day).length;
    const p = $('.prog', day);
    if (p) {
      p.textContent = n + '/' + all + ' serija';
      p.classList.toggle('full', all > 0 && n === all);
    }
  }

  function setIn(row, f, txt, chg) {
    const inp = $('[data-f=' + f + ']', row);
    if (!inp) return;
    if (inp.value !== txt) inp.value = txt;
    inp.classList.toggle('chg', !!chg);
  }

  // ažurira polja na mjestu (bez zamjene elemenata), pa tipka iza polja ostaje pogođena
  function refreshEx(exEl) {
    const c = ctxOf(exEl);
    const it = C.instance(c.w, c.d, c.e);
    const rows = $$('.srow', exEl);
    it.sets.forEach((s, idx) => {
      const row = rows[idx];
      if (!row) return;
      setIn(row, 'kg', s.kg == null ? '' : fmtKg(s.kg), s.ov.kg);
      setIn(row, 'reps', s.reps == null ? '' : String(s.reps), s.ov.reps);
      setIn(row, 'rpe', s.rpe == null ? '' : fmtKg(s.rpe), s.ov.rpe);
      row.classList.toggle('done', s.done);
      $('.chk', row).setAttribute('aria-pressed', s.done ? 'true' : 'false');
    });
    exEl.classList.toggle('done', it.n > 0 && it.sets.every((s) => s.done));
    const rm = $('[data-act=rmset]', exEl);
    if (rm) rm.hidden = it.n <= 1;
    const rs = $('[data-act=reset]', exEl);
    if (rs) rs.hidden = !it.modified;
    updateDay(exEl.closest('.day'));
  }

  // strukturna promjena (broj serija, reset): zamijeni samo ovu vježbu
  function rerender(c) {
    const t = document.createElement('template');
    t.innerHTML = exHtml(c.w, c.d, c.e).trim();
    const n = t.content.firstElementChild;
    c.el.replaceWith(n);
    updateDay(n.closest('.day'));
    return n;
  }

  /* ---------- događaji ---------- */
  function onField(t) {
    const row = t.closest('.srow');
    const c = ctxOf(t);
    const i = +row.dataset.i;
    const f = t.dataset.f;
    const p = U.parseVal(f, t.value);
    if (!p.ok) {
      U.toast(p.msg);
      refreshEx(c.el); // vraća polje na zadnju ispravnu vrijednost
      return;
    }
    C.setField(c.w, c.d, c.e, i, f, p.v);
    refreshEx(c.el);
  }

  function click(e) {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.go) {
      const NOW = U.nowWeek();
      const cur = PL.route.week;
      PL.nav.go('t', b.dataset.go === 'now' ? NOW : b.dataset.go === 'prev' ? cur - 1 : cur + 1);
      window.scrollTo({ top: 0 });
      return;
    }
    const act = b.dataset.act;
    if (!act || !b.closest('.ex')) return;
    const c = ctxOf(b);
    if (act === 'done') {
      const row = b.closest('.srow');
      C.toggleDone(c.w, c.d, c.e, +row.dataset.i);
      refreshEx(c.el);
    } else if (act === 'addset') {
      C.addSet(c.w, c.d, c.e);
      rerender(c);
    } else if (act === 'rmset') {
      C.rmSet(c.w, c.d, c.e);
      rerender(c);
    } else if (act === 'reset') {
      C.resetEx(c.w, c.d, c.e);
      rerender(c);
      U.toast('Vraćeno na plan');
    } else if (act === 'swap') {
      openSwap(c.w, c.d, c.e);
    }
  }

  function change(e) {
    const t = e.target;
    if (t.matches('.in')) onField(t);
    else if (t.matches('[data-note]')) flushNote(t);
  }
  let noteTimer = null;
  function flushNote(t) {
    clearTimeout(noteTimer);
    const day = t.closest('.day');
    if (day) C.setNote(+day.dataset.w, +day.dataset.d, t.value.trim());
  }
  function input(e) {
    const t = e.target;
    if (t.matches && t.matches('[data-note]')) {
      clearTimeout(noteTimer);
      noteTimer = setTimeout(() => flushNote(t), 500);
    }
  }
  function keydown(e) {
    if (e.key === 'Enter' && e.target.matches && e.target.matches('.in')) {
      e.preventDefault();
      const ins = $$('.in', $('#view'));
      const nxt = ins[ins.indexOf(e.target) + 1];
      if (nxt) nxt.focus();
      else e.target.blur();
    }
  }
  function focusin(e) {
    const t = e.target;
    if (t.matches && t.matches('.in')) setTimeout(() => {
      try {
        t.select();
      } catch (_) {
        /* nije važno */
      }
    }, 0);
  }

  /* ---------- zamjena vježbe ---------- */
  const dlg = () => $('#swapDlg');
  let sw = null;

  function openSwap(w, d, e) {
    const it = C.instance(w, d, e);
    sw = { w, d, e, cat: L.catOf(it.ex.n), q: '' };
    $('#swCur').textContent = 'Plan: ' + split(it.ex.n).t + ' · tjedan ' + w + ', ' + WEEKS[w - 1].days[d].d.toLowerCase();
    $('#swQ').value = '';
    const scope = C.state.ui.swapScope === 'fwd' ? 'fwd' : 'one';
    $$('input[name=swScope]').forEach((r) => (r.checked = r.value === scope));
    renderSwap();
    const dg = dlg();
    if (dg.showModal) dg.showModal();
    else dg.setAttribute('open', '');
  }

  function renderSwap() {
    const it = C.instance(sw.w, sw.d, sw.e);
    const cats = [['sve', 'Sve']].concat(L.CATS);
    $('#swCats').innerHTML = cats.map((c) => '<button type="button" data-cat="' + c[0] + '" aria-pressed="' + (sw.cat === c[0]) + '">' + c[1] + '</button>').join('');
    const q = sw.q.trim().toLowerCase();
    const list = L.all().filter((x) => (sw.cat === 'sve' || x.cat === sw.cat) && (!q || x.name.toLowerCase().includes(q)));
    let h = '';
    if (it.swapped) h += '<li><button type="button" data-name="' + esc(it.ex.n) + '"><span>↩ Vrati originalnu: ' + esc(split(it.ex.n).t) + '</span></button></li>';
    h += list
      .map((x) => '<li><button type="button" data-name="' + esc(x.name) + '" aria-current="' + (x.name === it.name) + '"><span>' + esc(x.name) + '</span><span class="gt">' + esc(L.GROUPS[x.g] || '') + '</span></button></li>')
      .join('');
    if (!list.length) h += '<li><div class="small" style="padding:12px">Nema rezultata. Dodaj vlastitu vježbu ispod.</div></li>';
    $('#swList').innerHTML = h;
  }

  function pick(name) {
    const scope = ($('input[name=swScope]:checked') || {}).value === 'fwd' ? 'fwd' : 'one';
    C.state.ui.swapScope = scope;
    const c = { w: sw.w, d: sw.d, e: sw.e };
    const orig = C.exOf(c.w, c.d, c.e).n;
    C.setSwap(c.w, c.d, c.e, name, scope);
    const dg = dlg();
    if (dg.close) dg.close();
    else dg.removeAttribute('open');
    const y = window.scrollY;
    PL.nav.repaint();
    window.scrollTo(0, y);
    U.toast(name === orig ? 'Vraćena originalna vježba' : 'Zamijenjeno: ' + split(name).t + (scope === 'fwd' ? ' (od tjedna ' + c.w + ')' : ''));
  }

  function initDialog() {
    const dg = dlg();
    if (!dg) return;
    dg.addEventListener('click', (ev) => {
      if (ev.target === dg) return dg.close();
      const b = ev.target.closest('button');
      if (!b) return;
      if (b.id === 'swX') dg.close();
      else if (b.dataset.cat) {
        sw.cat = b.dataset.cat;
        renderSwap();
      } else if (b.dataset.name) pick(b.dataset.name);
      else if (b.id === 'swAdd') {
        const n = $('#swName').value.trim();
        if (!n) return U.toast('Upiši naziv vježbe');
        pick(C.addCustom(n, $('#swG').value));
      }
    });
    $('#swQ').addEventListener('input', (ev) => {
      sw.q = ev.target.value;
      renderSwap();
    });
  }

  PL.views.t = { render, click, change, input, keydown, focusin };
  PL.trainInit = initDialog;
})();
