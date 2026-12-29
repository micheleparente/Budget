// Test delle regole di calcolo del progetto (istruzioni di Michele). Uso: node --test tests/
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { computeYear, istanze, nettiAnno, r2 } = require('../src/calc.js');
const { makeFixture } = require('./fixture.js');

// sync.js gira nel browser: lo carico con il minimo indispensabile per usare le sue funzioni pure
function loadSync() {
  const store = {};
  const ctx = { navigator: { onLine: true }, localStorage: { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = v; } },
    document: { addEventListener() {}, getElementById() { return null; } }, window: { addEventListener() {} }, location: { protocol: 'http:' },
    setTimeout, setInterval, clearInterval, console, METODI_DEF: ['A'] };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../src/sync.js'), 'utf8') + ';this.rawToD=rawToD;this.applyLocal=applyLocal;this.prevToRow=prevToRow;this.movToRow=movToRow;this.configOps=configOps;', ctx);
  return ctx;
}
const SY = loadSync();
const D_ = (y, opts) => SY.rawToD(makeFixture(y, opts));
const oggi = new Date(2026, 11, 12, 10); // 12 dicembre 2026
const base = (extra = {}) => Object.assign({
  config: { categorie: [{ id: 'a', nome: 'A', tipo: 'fissa', ordine: 1 }, { id: 'b', nome: 'B', tipo: 'variabile', ordine: 2 }], entrate: [], metodi: [], riporti: {} },
  movimenti: [], previsioni: [], stipendi: [] }, extra);
const stip = (anno, netti) => netti.map((n, i) => ({ id: anno + '-' + (i + 1), anno, mese: i + 1, netto: n, lordo: null, stato: 'confermato' }));
const imp12 = v => Array(12).fill(v);

test('arrotondamento ai centesimi', () => {
  assert.equal(r2(0.1 + 0.2), 0.3);
  assert.equal(r2(1.005), 1.01);
  assert.equal(r2(-2.675), -2.67);
});

test('stipendio standard = (12 netti + 13ª + 14ª) / 12', () => {
  const netti = [...imp12(1500), 1400, 1300]; // 12 mesi + 13ª + 14ª
  const Y = computeYear(base({ stipendi: stip(2026, netti) }), 2026, oggi);
  assert.equal(Y.std, r2((1500 * 12 + 1400 + 1300) / 12));
  assert.equal(Y.mesi[0].disp, Y.std);
});

test('netti mancanti: stima dall\'anno precedente, segnata come simulata', () => {
  const D = base({ stipendi: [...stip(2025, [...imp12(1000), 900, 800]), ...stip(2026, [1100])] });
  const N = nettiAnno(D, 2026);
  assert.equal(N[1].netto, 1100); assert.equal(N[1].stato, 'confermato');
  assert.equal(N[2].netto, 1000); assert.equal(N[2].stato, 'simulato');
  assert.equal(N[13].netto, 900); assert.equal(N[14].netto, 800);
});

test('la spesa conta nel mese di addebito, non nella data', () => {
  const D = base({ stipendi: stip(2026, imp12(1200)), movimenti: [{ id: 'x', anno: 2026, mese: 7, data: '2026-06-30', tipo: 'spesa', categoria: 'b', importo: 55 }] });
  const Y = computeYear(D, 2026, oggi);
  assert.equal(Y.mesi[5].spese, 0);
  assert.equal(Y.mesi[6].spese, 55);
});

test('entrate spot nella disponibilità, resi che riducono la categoria', () => {
  const D = base({ stipendi: stip(2026, imp12(1200)), movimenti: [
    { id: '1', anno: 2026, mese: 3, tipo: 'spesa', categoria: 'b', importo: 30 },
    { id: '2', anno: 2026, mese: 3, tipo: 'reso', categoria: 'b', importo: 27 },
    { id: '3', anno: 2026, mese: 3, tipo: 'spot', categoria: 'e-x', importo: 150 }] });
  const m = computeYear(D, 2026, oggi).mesi[2];
  assert.equal(m.spese, 3);
  assert.equal(m.spot, 150);
  assert.equal(m.disp, r2(1200 + 150));
  assert.equal(m.saldo, r2(1200 + 150 - 3));
});

test('saldo e avanzo cumulato mese per mese', () => {
  const D = base({ stipendi: stip(2026, imp12(1200)), movimenti: [1, 2, 3].map(m => ({ id: 'm' + m, anno: 2026, mese: m, tipo: 'spesa', categoria: 'b', importo: m * 500 })) });
  const M = computeYear(D, 2026, oggi).mesi;
  assert.deepEqual(M.slice(0, 3).map(x => x.saldo), [700, 200, -300]);
  assert.deepEqual(M.slice(0, 3).map(x => x.avanzo), [700, 900, 600]);
  assert.equal(M[11].avanzo, r2(M.reduce((a, x) => a + x.saldo, 0)));
});

test('budget: conta il massimo tra budget e speso finché il mese non è chiuso, poi solo lo speso', () => {
  const p = { id: 'bz', anno: 2026, categoria: 'b', tipo: 'budget', importi: imp12(100), effettivi: { 1: 0 } };
  const D = base({ previsioni: [p], movimenti: [
    { id: '1', anno: 2026, mese: 1, tipo: 'spesa', categoria: 'b', importo: 60 },
    { id: '2', anno: 2026, mese: 2, tipo: 'spesa', categoria: 'b', importo: 60 },
    { id: '3', anno: 2026, mese: 3, tipo: 'spesa', categoria: 'b', importo: 130 }] });
  const M = computeYear(D, 2026, oggi).mesi;
  assert.equal(M[0].spese, 60);   // Gennaio chiuso a consuntivo: solo lo speso
  assert.equal(M[1].spese, 100);  // Febbraio non chiuso: budget 100 > speso 60
  assert.equal(M[2].spese, 130);  // Marzo: speso oltre il budget
  assert.equal(M[3].spese, 100);  // Aprile: niente speso, conta il budget
});

test('previsioni: certo pagata dal giorno di addebito, variabile da confermare, importo vero se inserito', () => {
  const D = base({ previsioni: [
    { id: 'c', anno: 2026, categoria: 'a', tipo: 'certo', giorno: 12, importi: imp12(380), effettivi: {} },
    { id: 'v', anno: 2026, categoria: 'a', tipo: 'variabile', giorno: 10, importi: imp12(90), effettivi: { 11: 81 } }] });
  const I = istanze(D, 2026, oggi);
  const s = (id, m) => I.find(i => i.p.id === id && i.m === m);
  assert.equal(s('c', 12).stato, 'effettivo');  // 12/12, giorno 12 → pagata
  assert.equal(s('v', 12).stato, 'daconfermare');
  assert.equal(s('v', 11).stato, 'effettivo'); assert.equal(s('v', 11).importo, 81);
  const D2 = base({ previsioni: [{ id: 'c', anno: 2026, categoria: 'a', tipo: 'certo', giorno: 13, importi: imp12(380), effettivi: {} }] });
  assert.equal(istanze(D2, 2026, oggi).find(i => i.m === 12).stato, 'previsto'); // giorno 13 non ancora arrivato
  assert.equal(computeYear(D2, 2026, oggi).mesi[11].spese, 380); // ma conta comunque nelle spese del mese
});

test('giorno di addebito oltre la fine del mese (es. 31 a febbraio)', () => {
  const D = base({ previsioni: [{ id: 'c', anno: 2026, categoria: 'a', tipo: 'certo', giorno: 31, importi: imp12(10), effettivi: {} }] });
  const I = istanze(D, 2026, new Date(2026, 1, 28, 12));
  assert.equal(I.find(i => i.m === 2).stato, 'effettivo');
});

test('riporto: manuale per un anno senza spese, automatico dall\'avanzo di Dicembre (solo se positivo)', () => {
  const D = base({ stipendi: [...stip(2025, imp12(1000)), ...stip(2026, imp12(1000))], movimenti: [{ id: 'x', anno: 2025, mese: 1, tipo: 'spesa', categoria: 'b', importo: 100 }] });
  D.config.riporti = { 2025: 53.49 };
  const Y25 = computeYear(D, 2025, oggi);
  assert.equal(Y25.riporto, 53.49);
  assert.equal(Y25.mesi[0].disp, r2(Y25.std + 53.49));
  const Y26 = computeYear(D, 2026, oggi);
  assert.equal(Y26.riportoAuto, true);
  assert.equal(Y26.riporto, Y25.mesi[11].avanzo);
  assert.equal(Y26.mesi[1].disp, Y26.std); // il riporto vale solo a Gennaio
  D.movimenti.push({ id: 'big', anno: 2025, mese: 12, tipo: 'spesa', categoria: 'b', importo: 999999 });
  assert.equal(computeYear(D, 2026, oggi).riporto, 0); // disavanzo: niente riporto
});

test('riporto: entra nei conti dell\'anno nuovo solo dal 1° gennaio (prima è una stima a parte)', () => {
  const D = base({ stipendi: [...stip(2026, imp12(1000))], movimenti: [{ id: 'x', anno: 2026, mese: 1, tipo: 'spesa', categoria: 'b', importo: 100 }] });
  const prima = computeYear(D, 2027, new Date(2026, 11, 20, 10)); // 20 dicembre 2026
  assert.ok(prima.riporto > 0);
  assert.equal(prima.riportoIncl, false);
  assert.equal(prima.mesi[0].disp, prima.std); // Gennaio senza riporto
  const dopo = computeYear(D, 2027, new Date(2027, 0, 1, 0, 1)); // 1° gennaio 2027
  assert.equal(dopo.riportoIncl, true);
  assert.equal(dopo.mesi[0].disp, r2(dopo.std + dopo.riporto));
  assert.equal(dopo.mesi[11].avanzo, r2(prima.mesi[11].avanzo + dopo.riporto)); // fine anno = stesso calcolo + riporto
});

test('con i dati finti completi i totali tornano e non ci sono valori non numerici', () => {
  for (const [y, o] of [[2026, {}], [2025, {}], [2027, {}]]) {
    const Y = computeYear(D_(2026), y, oggi);
    for (const m of Y.mesi) for (const k of ['disp', 'spese', 'fisse', 'variabili', 'saldo', 'avanzo', 'spot']) assert.ok(Number.isFinite(m[k]), `${y} mese ${m.m} ${k}=${m[k]}`);
    for (const m of Y.mesi) assert.equal(r2(m.fisse + m.variabili), m.spese);
    for (let i = 0; i < 12; i++) assert.equal(r2(Y.cat.reduce((a, c) => a + c.mesi[i], 0)), Y.mesi[i].spese);
  }
});

test('lettura del foglio: TRUE/FALSE come testo, colonne Eff, date con ora, righe senza id ignorate', () => {
  const D = SY.rawToD({
    categorie: [{ id: 'a', nome: 'A', tipo: 'fissa', ordine: '2', noprev: 'TRUE' }, { id: 'e-r', nome: 'R', tipo: 'entrata', ordine: 1 }, { nome: 'senza id' }],
    previsioni: [{ id: 'p', anno: '2026', categoria: 'a', tipo: 'budget', Gen: '100', Feb: '', 'Eff Gen': 0, rate: 'TRUE', scadenza: false }],
    stipendi: [{ id: '2026-01', anno: 2026, mese: 1, netto: '1500,5'.replace(',', '.'), data: '2026-01-27T00:00:00.000Z' }],
    movimenti: [{ id: 'm', anno: 2026, mese: 1, tipo: 'spesa', categoria: 'a', importo: '12.3' }, { anno: 2026, importo: 5 }],
  });
  assert.equal(D.config.categorie.length, 1); assert.equal(D.config.categorie[0].noprev, true); assert.equal(D.config.categorie[0].ordine, 2);
  assert.equal(D.config.entrate.length, 1);
  const p = D.previsioni[0];
  assert.equal(p.importi[0], 100); assert.equal(p.importi[1], null); assert.equal(p.effettivi['1'], 0); assert.equal(p.rate, true); assert.equal(p.anno, 2026);
  assert.match(D.stipendi[0].data, /^2026-01-2[67]$/);
  assert.equal(D.movimenti.length, 1); assert.equal(D.movimenti[0].importo, 12.3);
});

test('scrittura e rilettura di una previsione non perdono dati', () => {
  const p = { id: 'p1', anno: 2026, categoria: 'a', descrizione: 'Rata', tipo: 'certo', giorno: 15, metodo: 'AMEX', scadenza: true, serie: 's', freq: 1, rate: true, origine: null, esce: 'Fineco Credit', feriale: true, uscite: '1=2026-01-16', cassa: null,
    importi: [199, 199, null, 199, 199, 199, 199, 199, 199, 199, 199, 199], effettivi: { 2: 0, 5: 210 } };
  const back = SY.rawToD({ previsioni: [Object.assign({ id: 'p1' }, SY.prevToRow(p))] }).previsioni[0];
  assert.deepEqual(JSON.parse(JSON.stringify(back)), JSON.parse(JSON.stringify(p)));
});

test('invii ripetuti (rete che cade) non duplicano né perdono dati', () => {
  const raw = makeFixture(2026);
  const ops = [{ op: 'set', col: 'movimenti', id: 'n1', data: { anno: 2026, mese: 12, tipo: 'spesa', categoria: 'benz', importo: 45 } },
    { op: 'delete', col: 'movimenti', id: 'm1' },
    { op: 'set', col: 'stipendi', id: '2026-07', data: { anno: 2026, mese: 7, netto: 1650, stato: 'confermato' } }];
  const once = SY.applyLocal(raw, ops);
  const twice = SY.applyLocal(once, ops);
  assert.deepEqual(twice, once);
  assert.equal(once.movimenti.length, raw.movimenti.length); // +1 −1
  assert.equal(raw.movimenti.find(x => x.id === 'm1') != null, true, 'i dati originali non vengono toccati');
});
