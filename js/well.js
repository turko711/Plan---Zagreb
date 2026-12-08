/* Kartica "Oporavak": težina, san, HRV, osjećaj, plus Garmin sinkronizacija. */
(function () {
  'use strict';
  const PL = window.PL;
  const C = PL.core;
  const U = PL.ui;
  const { esc, $, $$, fmtKg } = U;

  let wd = null; // odabrani datum
  let busy = false;

  const FIELDS = {
    w: { label: 'Težina (kg)', im: 'decimal', min: 30, max: 300, dec: 1, ph: 'npr. 90,5' },
    sleepH: { label: 'Spavanje (h)', im: 'decimal', min: 0, max: 24, dec: 2, ph: 'npr. 7,5 ili 7:30' },
    score: { label: 'Ocjena sna (0–100)', im: 'numeric', min: 0, max: 100, dec: 0, ph: 'npr. 82' },
    hrv: { label: 'HRV (ms)', im: 'numeric', min: 5, max: 300, dec: 0, ph: 'npr. 62' },
    rhr: { label: 'Puls u mirovanju (bpm)', im: 'numeric', min: 25, max: 150, dec: 0, ph: 'npr. 54' },
  };

  function parseField(f, text) {
    let t = String(text == null ? '' : text).trim().replace(',', '.');
    if (t === '') return { ok: true, v: null };
    const F = FIELDS[f];
    if (f === 'sleepH' && /^\d{1,2}:\d{2}$/.test(t)) {
      const [h, m] = t.split(':').map(Number);
      if (m > 59) return { ok: false, msg: 'Minute su od 0 do 59' };
      t = String(h + m / 60);
    }
    if (!/^\d+(\.\d+)?$/.test(t)) return { ok: false, msg: 'Upiši broj' };
    let v = parseFloat(t);
    if (v < F.min || v > F.max) return { ok: false, msg: F.label + ': dozvoljeno od ' + F.min + ' do ' + F.max };
    const p = Math.pow(10, F.dec);
    v = Math.round(v * p) / p;
    return { ok: true, v };
  }

  const todayIso = () => C.isoOf(C.today());

  /* ---------- obrazac ---------- */
  function formHtml() {
    const rec = C.getWell(wd) || { src: {} };
    const src = (k) => (rec.src && rec.src[k] === 'g' ? ' <span class="src">Garmin</span>' : '');
    const inp = (k) => {
      const F = FIELDS[k];
      const v = rec[k];
      return '<label class="field"><span>' + esc(F.label) + '<span data-src="' + k + '">' + src(k) + '</span></span><input type="text" inputmode="' + F.im + '" autocomplete="off" data-wf="' + k + '" placeholder="' + esc(F.ph) + '" value="' + esc(v == null ? '' : fmtKg(v)) + '"></label>';
    };
    const t = todayIso();
    return (
      '<h2 style="font-size:24px">Unos za ' + esc(U.fmtLong(wd)) + '</h2>' +
      '<div class="row" style="margin-top:0">' +
      '<button type="button" class="btn" data-act="dprev" aria-label="Prethodni dan">←</button>' +
      '<input type="date" id="wDate" value="' + wd + '" max="' + t + '" aria-label="Datum" style="width:auto;flex:1 1 150px">' +
      '<button type="button" class="btn" data-act="dnext" aria-label="Sljedeći dan"' + (wd >= t ? ' disabled' : '') + '>→</button>' +
      '<button type="button" class="btn" data-act="dtoday"' + (wd === t ? ' hidden' : '') + '>Danas</button>' +
      '</div>' +
      '<div class="fgrid">' + inp('w') + inp('sleepH') + inp('score') + inp('hrv') + inp('rhr') + '</div>' +
      '<div class="feel" role="group" aria-label="Osjećaj dana"><span class="small">Osjećaj</span>' +
      [1, 2, 3, 4, 5].map((n) => '<button type="button" data-feel="' + n + '" aria-pressed="' + (rec.feel === n) + '" aria-label="Osjećaj ' + n + ' od 5">' + n + '</button>').join('') +
      '<span class="small">1 loše · 5 odlično</span></div>' +
      '<label class="field" style="margin-top:12px"><span>Bilješka</span><textarea data-wnote rows="2" placeholder="npr. loše spavao, bol u ramenu, bolestan…" style="width:100%;border:1px solid var(--line);border-radius:10px;background:var(--surface2);padding:9px 10px;font-size:15px;letter-spacing:0;text-transform:none">' + esc(rec.note || '') + '</textarea></label>' +
      '<p class="small" style="margin:10px 0 0">Ručni unos ima prednost: Garmin ga neće prepisati.</p>'
    );
  }

  function listRowHtml(d) {
    const r = C.getWell(d);
    const f = (v) => (v == null ? '–' : fmtKg(v));
    return '<button type="button" data-pick="' + d + '"><span>' + C.fmtD(d) + '</span><span>' + f(r.w) + '</span><span>' + f(r.sleepH) + '</span><span>' + f(r.hrv) + '</span><span>' + (r.feel == null ? '–' : r.feel) + '</span></button>';
  }
  function listHtml() {
    const ds = C.wellDates().slice(-14).reverse();
    if (!ds.length) return '<p class="small" style="margin:0">Još nema unosa.</p>';
    return '<div class="rec-list"><div class="h"><span>Datum</span><span>Težina</span><span>San (h)</span><span>HRV</span><span>Osjećaj</span></div>' + ds.map(listRowHtml).join('') + '</div>';
  }
  // dodaje ili osvježava samo jedan redak, tako da se tipke ne zamjenjuju dok korisnik tapka
  function updateListRow(d) {
    const box = $('#wList');
    if (!box) return;
    const rec = C.getWell(d);
    const old = $('[data-pick="' + d + '"]', box);
    if (!rec) {
      if (old) old.remove();
      return;
    }
    const t = document.createElement('template');
    t.innerHTML = listRowHtml(d);
    const row = t.content.firstElementChild;
    if (old) {
      old.innerHTML = row.innerHTML;
      return;
    }
    let list = $('.rec-list', box);
    if (!list) {
      box.innerHTML = '<div class="rec-list"><div class="h"><span>Datum</span><span>Težina</span><span>San (h)</span><span>HRV</span><span>Osjećaj</span></div></div>';
      list = $('.rec-list', box);
    }
    const rows = $$('[data-pick]', list);
    const before = rows.find((r) => r.dataset.pick < d);
    if (before) list.insertBefore(row, before);
    else list.appendChild(row);
  }

  /* ---------- Garmin ---------- */
  function fmtAt(iso) {
    const t = new Date(iso);
    const hm = String(t.getHours()).padStart(2, '0') + ':' + String(t.getMinutes()).padStart(2, '0');
    const same = C.isoOf(t) === todayIso();
    return same ? 'danas u ' + hm : C.fmtD(C.isoOf(t)) + ' u ' + hm;
  }
  function lastMsg(l) {
    if (!l) return { cls: '', txt: '' };
    if (l.ok) {
      const c = l.counts || {};
      const total = (c.sleep || 0) + (c.hrv || 0) + (c.rhr || 0) + (c.weight || 0);
      let t = 'Zadnja sinkronizacija ' + fmtAt(l.at) + ' (' + l.days + ' d): spavanje ' + (c.sleep || 0) + ', HRV ' + (c.hrv || 0) + ', puls ' + (c.rhr || 0) + ', težina ' + (c.weight || 0) + '.';
      if (!total && !(l.errors && l.errors.length)) t += ' Garmin nije vratio podatke za to razdoblje. Provjeri je li sat sinkroniziran s aplikacijom Garmin Connect.';
      if (l.errors && l.errors.length) t += ' Dio nije uspio: ' + l.errors.join(' · ');
      return { cls: l.errors && l.errors.length ? 'err' : 'ok', txt: t };
    }
    return { cls: 'err', txt: 'Sinkronizacija nije uspjela (' + fmtAt(l.at) + '): ' + (l.err || 'nepoznata greška') };
  }
  function errText(e) {
    if (e && e.kind === 'network') return 'Preglednik nije uspio doći do Garmina. Ako si online, najvjerojatnije Garmin ne dopušta pozive iz web-stranica (CORS) pa automatski uvoz ovdje ne može raditi. Možeš probati posrednika (Ne radi? Posrednik) ili unositi ručno.';
    if (e && e.kind === 'auth') return 'Garmin je odbio ključ. Provjeri je li ispravno zalijepljen i nije li istekao ili obrisan.';
    if (e && e.kind === 'http' && e.status === 404) return 'Garmin je pri dohvatu tokena vratio 404. Usluga možda još nije dostupna za tvoj račun ili regiju.';
    return (e && e.message) || 'nepoznata greška';
  }
  function diagOf(r, e) {
    const o = {};
    if (r) {
      o.raspon = r.start + ' do ' + r.end;
      o.broj = r.counts;
      Object.keys(r.raw || {}).forEach((k) => {
        const v = r.raw[k];
        o['odgovor_' + k] = k === 'daily' ? JSON.stringify(v).slice(0, 120) : k === 'dailyKeys' || k === 'hrvDay' ? v : k === 'dailyTop' ? String(v).slice(0, 700) : JSON.stringify(v).slice(0, 350);
      });
    }
    if (e) {
      o.greska = { vrsta: e.kind, status: e.status, poruka: e.message, tijelo: e.body };
      o.adresa = PL.garmin.base();
    }
    return JSON.stringify(o, null, 1).slice(0, 4000);
  }

  function garminHtml() {
    const g = C.state.garmin;
    const how =
      '<details><summary>Kako dobiti ključ</summary><ol class="steps">' +
      '<li>Otvori <b>connect.garmin.com</b> u pregledniku i prijavi se.</li>' +
      '<li>Postavke (Settings), pri dnu popisa <b>Personal API Key</b>, pa <b>Create Key</b>.</li>' +
      '<li>Prihvati uvjete, odaberi trajanje (od 30 dana do godine) i klikni Create.</li>' +
      '<li>Kopiraj ključ odmah, Garmin ga prikazuje samo jednom, i zalijepi ga ovdje.</li></ol>' +
      '<p class="small">Ključ daje samo čitanje tvojih podataka. Sprema se samo na ovom mobitelu i ne ulazi u izvezenu sigurnosnu kopiju. Kad istekne, napravi novi.</p></details>';
    let h = '<h2 style="font-size:24px">Garmin</h2><p class="small" style="margin:0 0 10px">Spavanje, HRV, puls u mirovanju i težina povlače se iz Garmin Connecta (službeni Personal API, samo čitanje).</p>';
    if (!g.key) {
      h += '<label class="field"><span>API ključ</span><input type="password" id="gKey" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Zalijepi ključ iz Garmin Connecta"></label>' + '<div class="row"><button type="button" class="btn primary" data-act="gsave">Spremi i sinkroniziraj</button></div>';
    } else {
      const dsel = C.state.ui.gdays || 14;
      h +=
        '<p style="margin:0 0 8px"><span class="src">Ključ je spremljen na ovom uređaju</span></p>' +
        '<div class="row" style="margin-top:0"><select id="gDays" aria-label="Razdoblje sinkronizacije" style="width:auto">' +
        [3, 7, 14, 30, 90].map((n) => '<option value="' + n + '"' + (n === dsel ? ' selected' : '') + '>zadnjih ' + n + ' dana</option>').join('') +
        '</select><button type="button" class="btn primary" data-act="gsync"' + (busy ? ' disabled' : '') + '>Sinkroniziraj</button>' +
        '<button type="button" class="btn danger" data-act="gdel">Ukloni ključ</button></div>';
    }
    const cur = PL.garmin.base();
    const custom = cur !== PL.garmin.DEFAULT_BASE ? cur : '';
    h +=
      '<details' + (custom ? ' open' : '') + '><summary>Ne radi? Posrednik (napredno)</summary>' +
      '<p class="small">Ako preglednik blokira Garmin, pozivi mogu ići preko tvog besplatnog Cloudflare Workera. Upute su u datoteci garmin-proxy/README.md u repozitoriju. Ostavi prazno za izravnu vezu.</p>' +
      '<label class="field"><span>Adresa posrednika</span><input type="text" id="gProxy" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="https://moj-garmin.ime.workers.dev" value="' + esc(custom) + '"></label>' +
      '<div class="row"><button type="button" class="btn" data-act="gproxy">Spremi adresu</button></div></details>';
    const m = lastMsg(g.last);
    h += '<p class="msg ' + m.cls + '" id="gMsg" role="status">' + esc(m.txt) + '</p>' + how;
    if (g.last && g.last.diag) h += '<details><summary>Dijagnostika</summary><pre class="diag">' + esc(g.last.diag) + '</pre></details>';
    return h;
  }

  function setMsg(txt, cls) {
    const m = $('#gMsg');
    if (!m) return;
    m.textContent = txt;
    m.className = 'msg ' + (cls || '');
  }

  async function runSync(days, quiet) {
    const g = C.state.garmin;
    if (busy || !g.key) return;
    busy = true;
    const btn = $('[data-act=gsync]');
    if (btn) btn.disabled = true;
    setMsg('Sinkroniziram…');
    try {
      const r = await PL.garmin.sync(g.key, days, (t) => setMsg(t));
      Object.keys(r.entries).forEach((d) => C.setWell(d, r.entries[d], 'g'));
      g.last = { at: new Date().toISOString(), ok: true, days, counts: r.counts, errors: r.errors, diag: diagOf(r) };
      C.save();
      if (!quiet) U.toast('Garmin: podaci su ažurirani');
    } catch (e) {
      g.last = { at: new Date().toISOString(), ok: false, kind: e.kind || 'error', err: errText(e), diag: diagOf(null, e) };
      C.save();
      if (!quiet) U.toast('Garmin sinkronizacija nije uspjela');
    }
    busy = false;
    afterSync();
  }

  function afterSync() {
    const tab = PL.route.tab;
    if (tab === 'g') {
      PL.nav.repaint();
      return;
    }
    if (tab !== 'o') return;
    const card = $('#gCard');
    if (card) card.innerHTML = garminHtml();
    const ae = document.activeElement;
    const typing = ae && ae.matches && ae.matches('input[data-wf], textarea, #wDate');
    if (!typing) {
      const f = $('#wForm');
      if (f) f.innerHTML = formHtml();
    }
    const lst = $('#wList');
    if (lst) lst.innerHTML = listHtml();
  }

  function autoSync() {
    const g = C.state.garmin;
    if (!g.key || busy || !navigator.onLine) return;
    const at = g.last && g.last.at ? Date.parse(g.last.at) : 0;
    const gap = g.last && g.last.ok === false ? 30 * 60e3 : 2 * 3600e3;
    if (Date.now() - at < gap) return;
    runSync(3, true);
  }

  /* ---------- prikaz i događaji ---------- */
  function render(view) {
    if (!wd) wd = todayIso();
    view.innerHTML =
      '<div class="sec"><h2>Oporavak</h2><p class="small" style="margin:0 0 4px;max-width:62ch">Težina, san i osjećaj ulaze u grafove na kartici Grafovi. Vrijednosti s Garmina dolaze same kad je ključ spremljen.</p></div>' +
      '<div class="grid2" style="margin-top:12px"><div class="panel" id="wForm">' + formHtml() + '</div><div class="panel" id="gCard">' + garminHtml() + '</div></div>' +
      '<div class="sec"><h2>Zadnji unosi</h2><div class="panel" id="wList">' + listHtml() + '</div></div>';
  }

  function setDate(d) {
    if (d > todayIso()) d = todayIso();
    wd = d;
    $('#wForm').innerHTML = formHtml();
  }

  function click(e) {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.pick) {
      setDate(b.dataset.pick);
      const f = $('#wForm');
      if (f) f.scrollIntoView({ block: 'start' });
      return;
    }
    if (b.dataset.feel) {
      const n = +b.dataset.feel;
      const rec = C.getWell(wd);
      const on = !(rec && rec.feel === n);
      C.setWell(wd, { feel: on ? n : null }, 'm');
      $$('[data-feel]').forEach((x) => x.setAttribute('aria-pressed', on && +x.dataset.feel === n ? 'true' : 'false'));
      updateListRow(wd);
      return;
    }
    const act = b.dataset.act;
    if (act === 'dprev') setDate(C.addDays(wd, -1));
    else if (act === 'dnext') setDate(C.addDays(wd, 1));
    else if (act === 'dtoday') setDate(todayIso());
    else if (act === 'gsave') {
      const key = ($('#gKey').value || '').replace(/\s+/g, '');
      if (key.length < 16) return U.toast('Ključ izgleda prekratko. Zalijepi cijeli ključ.');
      C.state.garmin.key = key;
      C.state.garmin.last = null;
      C.save();
      $('#gCard').innerHTML = garminHtml();
      runSync(30, false);
    } else if (act === 'gproxy') {
      const v = ($('#gProxy').value || '').trim();
      if (v && !/^https:\/\/[^\s/]+(\/\S*)?$/.test(v)) return U.toast('Adresa mora počinjati s https://');
      PL.garmin.setBase(v);
      $('#gCard').innerHTML = garminHtml();
      U.toast(v ? 'Posrednik spremljen' : 'Izravna veza');
      if (C.state.garmin.key) runSync(C.state.ui.gdays || 14, false);
    } else if (act === 'gsync') {
      const days = +($('#gDays').value || 14);
      C.state.ui.gdays = days;
      C.save();
      runSync(days, false);
    } else if (act === 'gdel') {
      if (!window.confirm('Ukloniti Garmin ključ s ovog uređaja? Već uvezeni podaci ostaju.')) return;
      C.state.garmin.key = '';
      C.state.garmin.last = null;
      C.save();
      $('#gCard').innerHTML = garminHtml();
    }
  }

  function change(e) {
    const t = e.target;
    if (t.id === 'wDate') {
      if (/^\d{4}-\d{2}-\d{2}$/.test(t.value)) setDate(t.value);
      return;
    }
    if (t.id === 'gDays') {
      C.state.ui.gdays = +t.value;
      C.save();
      return;
    }
    if (t.matches('[data-wf]')) {
      const f = t.dataset.wf;
      const p = parseField(f, t.value);
      const rec = C.getWell(wd);
      if (!p.ok) {
        U.toast(p.msg);
        t.value = rec && rec[f] != null ? fmtKg(rec[f]) : '';
        return;
      }
      C.setWell(wd, { [f]: p.v }, 'm');
      const nr = C.getWell(wd);
      t.value = nr && nr[f] != null ? fmtKg(nr[f]) : '';
      const s = $('[data-src="' + f + '"]');
      if (s) s.innerHTML = nr && nr.src && nr.src[f] === 'g' ? ' <span class="src">Garmin</span>' : '';
      updateListRow(wd);
    } else if (t.matches('[data-wnote]')) {
      C.setWell(wd, { note: t.value.trim() }, 'm');
    }
  }

  function keydown(e) {
    if (e.key === 'Enter' && e.target.matches && e.target.matches('input[data-wf]')) {
      e.preventDefault();
      const ins = $$('input[data-wf]');
      const nxt = ins[ins.indexOf(e.target) + 1];
      if (nxt) nxt.focus();
      else e.target.blur();
    }
  }

  PL.views.o = { render, click, change, keydown };
  PL.well = { autoSync };
})();
