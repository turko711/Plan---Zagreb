/* Biblioteka vježbi i pomoćne funkcije za grupe (čučanj / potisak / mrtvo / povlačenje / ostalo). */
(function () {
  'use strict';
  const PL = (window.PL = window.PL || {});

  // g: S = čučanj i noge (prednja loža), D = mrtvo i stražnja loža, B = potisak, P = povlačenje, C = ostalo
  // cat: kartica u izborniku zamjene
  const RAW = [
    // noge
    ['SSB čučanj (safety bar)', 'S', 'noge'],
    ['Hack čučanj', 'S', 'noge'],
    ['Bulgarian split squat (po nozi)', 'S', 'noge'],
    ['Pauzirani čučanj (2s pauza u dnu)', 'S', 'noge'],
    ['Tempo čučanj (3s spuštanje)', 'S', 'noge'],
    ['Čučanj iz pinova (pin squat)', 'S', 'noge'],
    ['Čelni čučanj (front squat)', 'S', 'noge'],
    ['Belt squat', 'S', 'noge'],
    ['Leg press', 'S', 'noge'],
    ['Box čučanj', 'S', 'noge'],
    ['Zercher čučanj', 'S', 'noge'],
    ['Goblet čučanj', 'S', 'noge'],
    ['Iskoraci (lunges)', 'S', 'noge'],
    ['Step-up', 'S', 'noge'],
    ['Leg extension', 'S', 'noge'],
    ['Podizanje na prste (listovi)', 'S', 'noge'],
    ['Rumunjsko mrtvo dizanje (RDL)', 'D', 'noge'],
    ['Trap bar mrtvo dizanje', 'D', 'noge'],
    ['Deficit mrtvo dizanje (2-4 cm)', 'D', 'noge'],
    ['Pauzirano mrtvo dizanje (2s pauza)', 'D', 'noge'],
    ['Rack pull', 'D', 'noge'],
    ['Stiff-leg mrtvo dizanje', 'D', 'noge'],
    ['Good morning', 'D', 'noge'],
    ['Hip thrust', 'D', 'noge'],
    ['Hiperekstenzija (back extension)', 'D', 'noge'],
    ['Leg curl (ležeći)', 'D', 'noge'],
    ['Leg curl (sjedeći)', 'D', 'noge'],
    ['Glute-ham raise', 'D', 'noge'],
    ['Nordic curl', 'D', 'noge'],
    // potisak
    ['Triceps - skull crusher / overhead ekstenzija', 'B', 'potisak'],
    ['Dips s utegom', 'B', 'potisak'],
    ['Larsen bench press (bez nogu na podu)', 'B', 'potisak'],
    ['Pauzirani bench press (2s pauza)', 'B', 'potisak'],
    ['Bench press uski hvat', 'B', 'potisak'],
    ['Kosi bench press', 'B', 'potisak'],
    ['Bench press s bučicama', 'B', 'potisak'],
    ['Chest press (sprava)', 'B', 'potisak'],
    ['Floor press', 'B', 'potisak'],
    ['Spoto press', 'B', 'potisak'],
    ['Pin press (iz pinova)', 'B', 'potisak'],
    ['Overhead press (OHP)', 'B', 'potisak'],
    ['JM press', 'B', 'potisak'],
    ['Skull crusher (EZ šipka)', 'B', 'potisak'],
    ['Triceps pushdown (kabel)', 'B', 'potisak'],
    ['Overhead triceps ekstenzija (kabel)', 'B', 'potisak'],
    ['Bočno podizanje (bučice)', 'B', 'potisak'],
    ['Kabelske lete / pec deck', 'B', 'potisak'],
    // povlačenje
    ['Veslanje (barbell/kabel/DB)', 'P', 'povlacenje'],
    ['Veslanje s prsnim osloncem', 'P', 'povlacenje'],
    ['Pendlay veslanje', 'P', 'povlacenje'],
    ['Veslanje jednom rukom (bučica)', 'P', 'povlacenje'],
    ['Lat pulldown', 'P', 'povlacenje'],
    ['Zgibovi (pull-up)', 'P', 'povlacenje'],
    ['Chin-up', 'P', 'povlacenje'],
    ['Face pull', 'P', 'povlacenje'],
    ['Biceps curl', 'P', 'povlacenje'],
    ['Hammer curl', 'P', 'povlacenje'],
    ['Podlaktice (wrist curl)', 'P', 'povlacenje'],
    // core
    ['Plank', 'C', 'core'],
    ['Ab wheel', 'C', 'core'],
    ['Kabelski trbušnjaci', 'C', 'core'],
    ['Podizanje nogu u visu', 'C', 'core'],
    ["Farmer's walk", 'C', 'core'],
  ];

  const LIB = RAW.map(([name, g, cat]) => ({ name, g, cat }));
  const byName = new Map(LIB.map((x) => [x.name, x]));

  const GROUPS = {
    S: 'Čučanj i noge',
    D: 'Mrtvo i stražnja loža',
    B: 'Potisak',
    P: 'Povlačenje',
    C: 'Ostalo',
  };
  const CATS = [
    ['noge', 'Noge'],
    ['potisak', 'Potisak'],
    ['povlacenje', 'Povlačenje'],
    ['core', 'Core'],
  ];

  function guess(name) {
    const n = name.toLowerCase();
    if (/mrtvo|deadlift|rdl|good ?morning|hip thrust|leg curl|hamstring|glute|nordic|hiperek|back ext|rack pull/.test(n)) return 'D';
    if (/čučanj|cucanj|squat|leg press|iskor|lunge|step|leg ext|listov|prste|hack/.test(n)) return 'S';
    if (/bench|potisak|triceps|dips|press|ohp|sklek|push|raise|lete|fly/.test(n)) return 'B';
    if (/vesla|row|lat |pulldown|zgib|pull|biceps|curl|podlaktic|face/.test(n)) return 'P';
    return 'C';
  }

  const custom = new Map(); // dodaje core.js iz spremljenog stanja

  function find(name) {
    if (byName.has(name)) return byName.get(name);
    if (custom.has(name)) return custom.get(name);
    const base = name.split(' - ')[0];
    if (byName.has(base)) return byName.get(base);
    return null;
  }
  function groupOf(name) {
    const f = find(name);
    return f ? f.g : guess(name);
  }
  function catOf(name) {
    const f = find(name);
    if (f && f.cat) return f.cat;
    const g = groupOf(name);
    return g === 'B' ? 'potisak' : g === 'P' ? 'povlacenje' : g === 'C' ? 'core' : 'noge';
  }
  function setCustom(list) {
    custom.clear();
    (list || []).forEach((c) => custom.set(c.name, { name: c.name, g: c.g, cat: c.g === 'B' ? 'potisak' : c.g === 'P' ? 'povlacenje' : c.g === 'C' ? 'core' : 'noge', custom: true }));
  }
  function all() {
    return LIB.concat([...custom.values()]);
  }

  PL.lib = { LIB, GROUPS, CATS, groupOf, catOf, guess, setCustom, all, find };
})();
