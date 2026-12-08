/* Pokretanje aplikacije: usmjeravanje (hash), traka tjedana, donja navigacija, ažuriranje. */
(function () {
  'use strict';
  const PL = window.PL;
  const C = PL.core;
  const U = PL.ui;
  const { $, $$, esc } = U;
  const WEEKS = C.WEEKS;

  C.load();
  const NOW = U.nowWeek();
  PL.route = { tab: 't', week: NOW };

  const HASH = { g: 'grafovi', o: 'oporavak', v: 'vise' };
  const TITLE = { t: 'Trening', g: 'Grafovi', o: 'Oporavak', v: 'Više' };

  function readHash() {
    const h = location.hash.replace('#', '');
    if (h === 'grafovi') PL.route.tab = 'g';
    else if (h === 'oporavak') PL.route.tab = 'o';
    else if (h === 'vise' || h === 'natjecanje') PL.route.tab = 'v';
    else if (/^tjedan-\d+$/.test(h)) {
      const n = +h.slice(7);
      if (n >= 1 && n <= WEEKS.length) PL.route.week = n;
      PL.route.tab = 't';
    } else PL.route.tab = 't';
  }
  function writeHash() {
    const r = PL.route;
    const h = r.tab === 't' ? 'tjedan-' + r.week : HASH[r.tab];
    if (location.hash !== '#' + h) {
      try {
        history.replaceState(null, '', '#' + h);
      } catch (e) {
        location.hash = h;
      }
    }
  }

  function renderStrip() {
    const el = $('#strip');
    el.innerHTML = WEEKS.map(
      (w) => '<button type="button" class="chip' + (w.n === NOW ? ' now' : '') + '" data-w="' + w.n + '" style="--c:' + U.phVar(w.phase) + '" aria-label="Tjedan ' + w.n + ', ' + esc(w.phase) + '"' + (w.n === PL.route.week ? ' aria-current="true"' : '') + '><b>' + w.n + '</b><i></i></button>'
    ).join('');
    const c = $('[aria-current="true"]', el);
    if (c) el.scrollLeft = c.offsetLeft - el.clientWidth / 2 + c.offsetWidth / 2;
  }

  function updateTop() {
    $('#cWeek').textContent = NOW + '/' + WEEKS.length;
    const dd = C.dayDiff(C.parse(C.MEET), C.today());
    const b = $('#cDays');
    const l = $('#cDaysL');
    if (dd >= 0) {
      b.textContent = dd;
      l.textContent = 'Dana do meeta';
    } else {
      b.textContent = '✓';
      l.textContent = 'Meet je prošao';
    }
  }

  function paint() {
    const tab = PL.route.tab;
    $$('.bnav button').forEach((b) => b.setAttribute('aria-current', b.dataset.tab === tab ? 'page' : 'false'));
    $('#sticky').hidden = tab !== 't';
    if (tab === 't') renderStrip();
    PL.views[tab].render($('#view'));
    writeHash();
    document.title = 'Plan do Zagreba · ' + TITLE[tab];
  }

  function go(tab, week) {
    PL.route.tab = tab;
    if (week != null) PL.route.week = Math.max(1, Math.min(WEEKS.length, week));
    paint();
  }
  PL.nav = { go, repaint: paint };

  /* ---------- događaji ---------- */
  ['click', 'change', 'input', 'keydown', 'focusin'].forEach((ev) =>
    $('#view').addEventListener(ev, (e) => {
      const v = PL.views[PL.route.tab];
      if (v && v[ev]) v[ev](e);
    })
  );
  $('#strip').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-w]');
    if (!b) return;
    go('t', +b.dataset.w);
    window.scrollTo({ top: 0 });
  });
  $$('.bnav button').forEach((b) =>
    b.addEventListener('click', () => {
      go(b.dataset.tab);
      window.scrollTo({ top: 0 });
    })
  );
  window.addEventListener('hashchange', () => {
    readHash();
    paint();
  });

  /* ---------- ažuriranje i rad bez interneta ---------- */
  function showUpdate() {
    const u = $('#upd');
    if (u) u.hidden = false;
  }
  $('#updBtn').addEventListener('click', () => location.reload());
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker
        .register('sw.js')
        .then((reg) => {
          reg.addEventListener('updatefound', () => {
            const nw = reg.installing;
            if (!nw) return;
            nw.addEventListener('statechange', () => {
              if (nw.state === 'installed' && navigator.serviceWorker.controller) showUpdate();
            });
          });
        })
        .catch(() => {});
    });
  }

  let lastErr = 0;
  window.addEventListener('error', (ev) => {
    if (Date.now() - lastErr < 4000) return;
    lastErr = Date.now();
    U.toast('Greška u aplikaciji: ' + (ev.message || 'nepoznata'));
  });

  /* ---------- pokretanje ---------- */
  PL.trainInit();
  readHash();
  updateTop();
  paint();
  PL.well.autoSync();
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      updateTop();
      PL.well.autoSync();
    }
  });
})();
