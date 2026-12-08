/* Kartica "Više": maksimumi i pokušaji, natjecanje, faze, sigurnosna kopija. */
(function () {
  'use strict';
  const PL = window.PL;
  const C = PL.core;
  const U = PL.ui;
  const { esc, $, fmtKg } = U;
  const WEEKS = C.WEEKS;

  const ATT = [['Otvarač', 0.91], ['Drugi', 0.965], ['Treći', 1.01]];
  const rnd = (x) => Math.round(x / 2.5) * 2.5;

  function attemptsBody() {
    const M = C.state.maxes;
    const rows = ['S', 'B', 'D'].map((b) => '<tr><td><b>' + U.LIFT[b] + '</b></td>' + ATT.map((a) => '<td class="n big">' + fmtKg(rnd(M[b] * a[1])) + '</td>').join('') + '</tr>').join('');
    const tot = ATT.map((a) => fmtKg(['S', 'B', 'D'].reduce((s, b) => s + rnd(M[b] * a[1]), 0)));
    return rows + '<tr><td><b>Total</b></td>' + tot.map((t) => '<td class="n big">' + t + '</td>').join('') + '</tr>';
  }

  function phaseTable() {
    const groups = [];
    WEEKS.forEach((w) => {
      const g = groups[groups.length - 1];
      if (g && g.phase === w.phase) g.to = w;
      else groups.push({ phase: w.phase, from: w, to: w });
    });
    return groups
      .map(
        (g) =>
          '<tr><td><span class="ph-dot" style="--c:' + U.phVar(g.phase) + '"></span><button type="button" class="link" data-wk="' + g.from.n + '">' + esc(g.phase) + '</button></td>' +
          '<td class="n">' + (g.from.n === g.to.n ? g.from.n : g.from.n + '–' + g.to.n) + '</td>' +
          '<td>' + C.fmtD(g.from.days[0].date) + ' – ' + C.fmtD(g.to.days[g.to.days.length - 1].date) + '</td></tr>'
      )
      .join('');
  }

  function render(view) {
    const M = C.state.maxes;
    view.innerHTML =
      '<div class="sec grid2">' +
      '<div class="panel"><h2 style="font-size:24px">Pokušaji</h2>' +
      '<div class="tw"><table><thead><tr><th>Disciplina</th>' + ATT.map((a) => '<th class="n">' + a[0] + ' (' + Math.round(a[1] * 1000) / 10 + '%)</th>').join('') + '</tr></thead><tbody id="attBody">' + attemptsBody() + '</tbody></table></div>' +
      '<div class="maxes">' +
      '<label>Čučanj max<input id="mS" type="text" inputmode="decimal" autocomplete="off" value="' + fmtKg(M.S) + '"></label>' +
      '<label>Bench max<input id="mB" type="text" inputmode="decimal" autocomplete="off" value="' + fmtKg(M.B) + '"></label>' +
      '<label>Mrtvo max<input id="mD" type="text" inputmode="decimal" autocomplete="off" value="' + fmtKg(M.D) + '"></label>' +
      '</div>' +
      '<p class="small">Promjena maksimuma preračuna kilaže serija koje još nisu odrađene. Odrađene serije zadržavaju kilažu s kojom su označene. Postotci u grafovima računaju se prema trenutnim maksimumima.</p></div>' +
      '<div class="panel"><h2 style="font-size:24px">Natjecanje</h2>' +
      '<p style="margin:0 0 6px"><b>Subota 12.6.2027., Zagreb</b> (pretpostavka)</p>' +
      '<p class="small" style="margin:0 0 12px">Vikend je 12.–13.6. Ako nastupaš u nedjelju, pomakni meet week za jedan dan. Tjedan 25 je simulacija meeta.</p>' +
      '<ul class="plain small">' +
      '<li>Rezanje u kategoriju 83 kg: oko 0,3 kg tjedno, oko 84–85 kg do tjedna 22–24. U Vrhuncu ne produbljuj deficit.</li>' +
      '<li>Ako oporavak zaostaje, prvo smanji serije dodatnih vježbi.</li>' +
      '<li>Čučanj zapinje oko 5 cm iznad dna: paused squat i SSB. Bench zapinje u lockoutu: Larsen, dips s utegom i triceps.</li></ul></div></div>' +
      '<div class="sec"><h2>Faze</h2><div class="panel"><div class="tw"><table><thead><tr><th>Faza</th><th class="n">Tjedni</th><th>Datumi</th></tr></thead><tbody>' + phaseTable() + '</tbody></table></div></div></div>' +
      '<div class="sec grid2">' +
      '<div class="panel"><h2 style="font-size:24px">Podaci</h2>' +
      '<p class="small" style="margin:0 0 8px">Sve je spremljeno samo na ovom mobitelu. Izvezi sigurnosnu kopiju prije brisanja podataka preglednika ili promjene mobitela.</p>' +
      '<div class="row" style="margin-top:0"><button type="button" class="btn primary" data-act="export">Izvezi podatke</button>' +
      '<button type="button" class="btn" data-act="import">Uvezi podatke</button>' +
      '<button type="button" class="btn danger" data-act="resetall">Obriši sve</button></div>' +
      '<input type="file" id="impFile" accept="application/json,.json" hidden>' +
      '<p class="msg" id="dataMsg" role="status"></p>' +
      (C.storageOk ? '' : '<p class="msg err">Pohrana u pregledniku nije dostupna.</p>') + '</div>' +
      '<div class="panel"><h2 style="font-size:24px">O aplikaciji</h2>' +
      '<p class="small" style="margin:0 0 6px">Verzija ' + U.version + '. Program je tvoj: sve kilaže, ponavljanja, RPE i vježbe možeš mijenjati. Aplikacija radi i bez interneta.</p>' +
      '<div class="row" style="margin-top:8px"><button type="button" class="btn" data-act="update">Provjeri ažuriranje</button></div>' +
      '<p class="msg" id="updMsg" role="status"></p></div></div>';
  }

  function dataMsg(t, cls) {
    const m = $('#dataMsg');
    if (!m) return;
    m.textContent = t;
    m.className = 'msg ' + (cls || '');
  }

  function download(name, text) {
    const blob = new Blob([text], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  function click(e) {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.wk) {
      PL.nav.go('t', +b.dataset.wk);
      window.scrollTo({ top: 0 });
      return;
    }
    const act = b.dataset.act;
    if (act === 'export') {
      try {
        download('plan-zagreb-' + C.isoOf(C.today()) + '.json', C.exportJson());
        dataMsg('Datoteka je spremljena u preuzimanja. Garmin ključ nije uključen.', 'ok');
      } catch (err) {
        dataMsg('Izvoz nije uspio: ' + err.message, 'err');
      }
    } else if (act === 'import') {
      $('#impFile').click();
    } else if (act === 'resetall') {
      if (!window.confirm('Obrisati sve upisane podatke (serije, zamjene, bilješke, oporavak)? Ovo se ne može poništiti.')) return;
      C.resetAll();
      PL.nav.repaint();
      U.toast('Podaci su obrisani');
    } else if (act === 'update') {
      checkUpdate();
    }
  }

  function checkUpdate() {
    const m = $('#updMsg');
    const say = (t, c) => {
      if (m) {
        m.textContent = t;
        m.className = 'msg ' + (c || '');
      }
    };
    if (!('serviceWorker' in navigator)) return say('Preglednik ne podržava ažuriranje u pozadini. Zatvori i ponovno otvori aplikaciju.', 'err');
    say('Provjeravam…');
    navigator.serviceWorker
      .getRegistration()
      .then((r) => (r ? r.update().then(() => r) : null))
      .then((r) => {
        if (!r) return say('Aplikacija još nije registrirana za rad bez interneta. Otvori je jednom online.', 'err');
        if (r.installing || r.waiting) say('Pronađena je nova verzija. Pojavit će se traka za osvježavanje.', 'ok');
        else say('Imaš najnoviju verziju.', 'ok');
      })
      .catch(() => say('Provjera nije uspjela (nema interneta?).', 'err'));
  }

  function change(e) {
    const t = e.target;
    if (/^m[SBD]$/.test(t.id || '')) {
      const p = U.parseVal('kg', t.value);
      const L = t.id[1];
      if (!p.ok || p.v == null || p.v < 40 || p.v > 600) {
        U.toast('Maksimum mora biti između 40 i 600 kg');
        t.value = fmtKg(C.state.maxes[L]);
        return;
      }
      C.setMax(L, p.v);
      t.value = fmtKg(p.v);
      $('#attBody').innerHTML = attemptsBody();
    } else if (t.id === 'impFile') {
      const f = t.files && t.files[0];
      if (!f) return;
      const rd = new FileReader();
      rd.onload = () => {
        try {
          if (!window.confirm('Uvoz zamjenjuje sve podatke u aplikaciji podacima iz datoteke. Nastaviti?')) return;
          C.importJson(String(rd.result));
          PL.nav.repaint();
          U.toast('Podaci su uvezeni');
        } catch (err) {
          dataMsg('Uvoz nije uspio: ' + err.message, 'err');
        }
      };
      rd.onerror = () => dataMsg('Datoteku nije moguće pročitati.', 'err');
      rd.readAsText(f);
      t.value = '';
    }
  }

  PL.views.v = { render, click, change };
})();
