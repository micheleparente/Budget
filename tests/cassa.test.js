// Test della liquidità (regole di Michele, 29/12/2026). Dati finti.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const leggi = f => fs.readFileSync(path.join(__dirname, '../src', f), 'utf8').split('if(typeof module')[0];
const C = {}; vm.createContext(C);
vm.runInContext(leggi('calc.js') + leggi('cassa.js') + ';Object.assign(this,{isoD,feriale,festivo,addebitoCarta,leggiPiano,scriviPiano,leggiUscite,scriviUscite,flussiCassa,saldoAl,puntoBasso,cartaAl,estrattoDi,estrattoVicini,opzioniAddebito,addebitoLibero,inForse,estrattoForbice,cartaDaConfermare,dividi,fonteDa,contoDi,piuMesi,computeYear})', C);
const imp12 = v => Array(12).fill(v), solo = (m, v) => imp12(null).map((x, i) => i === m - 1 ? v : x);
const oggi = new Date(2027, 0, 5, 10);
const base = (e = {}) => Object.assign({ config: { categorie: [{ id: 'b', nome: 'B', tipo: 'variabile', ordine: 1 }, { id: 'sim', nome: 'Sim', tipo: 'simulazione', ordine: 2 }], riporti: {} }, movimenti: [], previsioni: [], stipendi: [], cassa: [] }, e);
const spesa = (data, importo, extra = {}) => Object.assign({ id: 'm' + data + importo, anno: +data.slice(0, 4), mese: +data.slice(5, 7), data, tipo: 'spesa', categoria: 'b', descrizione: 'x', importo, metodo: 'Fineco Debit' }, extra);
const saldo = (data, importo, esce = 'Fineco') => ({ id: 's' + data + esce, tipo: 'saldo', data, importo, esce });
const piani = l => l.map(o => [o.data, o.importo]);
const eq = (a, b) => assert.deepEqual(JSON.parse(JSON.stringify(a)), b);

test('festivi e giorno lavorativo dopo', () => {
  assert.equal(C.feriale('2027-01-25'), '2027-01-25'); // lunedì
  assert.equal(C.feriale('2027-04-25'), '2027-04-26'); // domenica e festivo
  assert.equal(C.feriale('2026-12-25'), '2026-12-28'); // Natale venerdì, S. Stefano sabato, domenica
  assert.equal(C.feriale('2027-03-29'), '2027-03-30'); // Pasquetta 2027
  assert.equal(C.feriale('2027-06-19'), '2027-06-21'); // AmEx di sabato
});
test('carta: fino al 28 addebito il 10 del mese dopo, dal 29 un mese più in là', () => {
  assert.equal(C.addebitoCarta('2026-11-28'), '2026-12-10');
  assert.equal(C.addebitoCarta('2026-11-29'), '2027-01-10');
  assert.equal(C.addebitoCarta('2026-12-07'), '2027-01-10');
  assert.equal(C.addebitoCarta('2026-12-31'), '2027-02-10');
});
test('spesa ripartita nel budget: una sola uscita intera', () => {
  const D = base({ movimenti: [spesa('2027-01-07', 21.99, { gruppo: 'g', quota: '1/2', totale: 43.98, id: 'a' }), spesa('2027-01-07', 21.99, { mese: 2, gruppo: 'g', quota: '2/2', totale: 43.98, id: 'b' })] });
  eq(piani(C.flussiCassa(D, oggi)), [['2027-01-07', -43.98]]);
});
test('rate vere: escono alle loro date', () => {
  const D = base({ movimenti: [spesa('2026-12-09', 168.99, { esce: 'Fineco Credit', uscita: '2027-01-10=56.33|2027-02-10=56.33|2027-03-10=56.33' })] });
  const F = C.flussiCassa(D, oggi);
  eq(piani(F), [['2027-01-10', -56.33], ['2027-02-10', -56.33], ['2027-03-10', -56.33]]);
  assert.equal(C.cartaAl(F, '2027-01-05'), 168.99);
  assert.equal(C.cartaAl(F, '2027-01-10'), 112.66);
  eq(C.dividi(100, 3), [33.34, 33.33, 33.33]);
});
test('saldi separati, a fine giornata, e riallineamento', () => {
  const D = base({ cassa: [saldo('2026-12-31', 1000), saldo('2027-01-04', 900)], movimenti: [spesa('2026-12-31', 5), spesa('2027-01-02', 80), spesa('2027-01-04', 7), spesa('2027-01-05', 10)] });
  const F = C.flussiCassa(D, oggi);
  assert.equal(C.saldoAl(D, F, 'Fineco', '2026-12-30'), null);
  assert.equal(C.saldoAl(D, F, 'Fineco', '2026-12-31'), 1000);
  assert.equal(C.saldoAl(D, F, 'Fineco', '2027-01-03'), 920);
  assert.equal(C.saldoAl(D, F, 'Fineco', '2027-01-05'), 890);
  assert.equal(C.saldoAl(D, F, 'BBVA', '2027-01-05'), null);
});
test('spostamento con Fineco Credit: Revolut sale subito, Fineco scende il 10 del mese dopo', () => {
  const D = base({ cassa: [saldo('2026-12-31', 1000), saldo('2026-12-31', 0, 'Revolut'), { id: 'p', tipo: 'spostamento', data: '2027-01-03', importo: 50, esce: 'Fineco Credit', verso: 'Revolut' }] });
  const F = C.flussiCassa(D, oggi);
  assert.equal(C.saldoAl(D, F, 'Revolut', '2027-01-03'), 50);
  assert.equal(C.saldoAl(D, F, 'Fineco', '2027-02-09'), 1000);
  assert.equal(C.saldoAl(D, F, 'Fineco', '2027-02-10'), 950);
  assert.equal(C.cartaAl(F, '2027-01-05'), 50);
});
test('AMEX e contanti non toccano i conti; PayPal esce da dove dico io', () => {
  const D = base({ movimenti: [spesa('2027-01-02', 10, { metodo: 'AMEX' }), spesa('2027-01-02', 11, { metodo: 'Contanti' }), spesa('2027-01-02', 12, { metodo: 'PayPal', esce: 'Revolut' })] });
  const F = C.flussiCassa(D, oggi);
  assert.equal(F.length, 1); assert.equal(F[0].conto, 'Revolut');
});
test('simulazioni: contano nel futuro con tutte le rate, mai nel saldo di oggi né nell\'estratto', () => {
  const s = (d, v, e) => spesa(d, v, Object.assign({ categoria: 'sim' }, e)), og = C.isoD(oggi);
  const F = C.flussiCassa(base({ movimenti: [s('2027-01-12', 590, { metodo: 'PayPal', esce: 'Fineco Debit', uscita: '2027-01-12=196.67|2027-02-12=196.67|2027-03-12=196.66' })] }), oggi);
  eq(piani(F), [['2027-01-12', -196.67], ['2027-02-12', -196.67], ['2027-03-12', -196.66]]);
  assert.ok(F.every(o => o.sim && /^simulazione/.test(o.s)));
  assert.equal(C.flussiCassa(base({ movimenti: [s('2026-01-10', 50)] }), oggi).length, 0);
  assert.ok(C.flussiCassa(base({ movimenti: [s(og, 50)] }), oggi)[0].data > og);
  const G = C.flussiCassa(base({ movimenti: [s('2027-06-05', 70, { metodo: 'Fineco Credit' })] }), oggi);
  eq(piani(G), [['2027-07-10', -70]]); assert.equal(C.estrattoDi(G, '2027-07').length, 0);
});
test('previsioni: giorno lavorativo dopo, carta, data corretta per un mese, pagamenti diversi dal budget', () => {
  const p = (id, e) => Object.assign({ id, anno: 2027, categoria: 'b', descrizione: id, tipo: 'certo', giorno: 25, metodo: 'C/C Fineco', importi: solo(4, 300), effettivi: {} }, e);
  const f = e => piani(C.flussiCassa(base({ previsioni: [p('x', e)] }), oggi));
  eq(f({ feriale: true }), [['2027-04-26', -300]]);
  eq(f({ esce: 'Fineco Credit' }), [['2027-05-10', -300]]);
  eq(f({ uscite: '4=2027-04-28' }), [['2027-04-28', -300]]);
  eq(f({ importi: imp12(50), cassa: '2027-06-01=279.50|2027-12-01=279.27' }), [['2027-06-01', -279.5], ['2027-12-01', -279.27]]);
});
test('budget: esce a fine mese solo la parte non spesa', () => {
  const D = base({ previsioni: [{ id: 'bz', anno: 2027, categoria: 'b', descrizione: 'Benzina', tipo: 'budget', importi: solo(1, 100), effettivi: {} }], movimenti: [spesa('2027-01-03', 40)] });
  eq(piani(C.flussiCassa(D, oggi)), [['2027-01-03', -40], ['2027-01-31', -60]]);
});
test('stipendi: data di accredito vera, stima il 9 del mese dopo, mai contati prima della conferma', () => {
  const s = (mese, stato, data) => ({ id: 's' + mese, anno: 2026, mese, netto: 1500, stato, data });
  const F = C.flussiCassa(base({ stipendi: [s(11, 'confermato', '2026-12-09'), s(12, 'simulato', null)] }), oggi).filter(o => o.data < '2027-06-01');
  eq(piani(F), [['2026-12-09', 1500], ['2027-01-11', 1500]]); // il 9/1/2027 è sabato
  const G = C.flussiCassa(base({ stipendi: [s(12, 'simulato', null)] }), new Date(2027, 0, 14)).filter(o => o.data < '2027-06-01');
  eq(piani(G), [['2027-01-15', 1500]]);
});
test('estratto conto: contenuto, spese vicine, conferma con importo della banca', () => {
  const k = { esce: 'Fineco Credit' };
  const D = base({ cassa: [saldo('2026-12-31', 1000)], movimenti: [spesa('2026-11-28', 18, k), spesa('2026-11-29', 16, k), spesa('2026-12-20', 27, k), spesa('2026-12-30', 9, k), { ...spesa('2026-12-21', 7, k), tipo: 'reso' }] });
  let F = C.flussiCassa(D, oggi);
  eq(C.estrattoDi(F, '2027-01').map(o => o.importo), [-16, -27, 7]);
  eq(C.estrattoVicini(F, '2027-01').map(o => o.importo), [-18, -9]);
  assert.equal(C.cartaDaConfermare(D, F, new Date(2027, 0, 9)), null);
  eq(C.cartaDaConfermare(D, F, new Date(2027, 0, 10)), { am: '2027-01', tot: 36 });
  D.cassa.push({ id: 'estratto-2027-01', tipo: 'estratto', data: '2027-01-10', importo: 40 });
  F = C.flussiCassa(D, oggi);
  assert.equal(C.saldoAl(D, F, 'Fineco', '2027-01-10'), 960);
  assert.equal(C.cartaDaConfermare(D, F, new Date(2027, 0, 10)), null);
});
test('testi salvati nel foglio: andata e ritorno', () => {
  assert.equal(C.scriviPiano(C.leggiPiano('2027-01-10=56.33|2027-02-10=56.33')), '2027-01-10=56.33|2027-02-10=56.33');
  assert.equal(C.scriviPiano(C.leggiPiano('2027-01-10=tot')), '2027-01-10=tot');
  assert.equal(C.scriviUscite(C.leggiUscite('6=2027-06-28|1=2027-01-11')), '1=2027-01-11|6=2027-06-28');
});

test('in forse: spese con la carta dal 25 a fine mese, con addebito minimo e massimo', () => {
  const k = { esce: 'Fineco Credit' }, dic = new Date(2026, 11, 29);
  const D = base({ movimenti: [spesa('2026-11-29', 16, k), spesa('2026-12-24', 10, k), spesa('2026-12-27', 28.89, k), spesa('2026-12-30', 5, k)] });
  const f = () => C.flussiCassa(D, oggi), forse = o => f().filter(x => C.inForse(D, x, o)).map(x => x.acq);
  eq(forse(dic), ['2026-12-27', '2026-12-30']); // il 29/11 è già deciso: l'estratto di Novembre è passato
  eq(C.estrattoForbice(D, f(), '2027-01', dic), { min: 26, max: 59.89, n: 2 });
  eq(C.estrattoForbice(D, f(), '2027-02', dic), { min: 0, max: 33.89, n: 2 });
  D.movimenti[2].uscita = '2027-01-10=tot'; // Michele: è contabilizzata, stesso addebito
  eq(forse(dic), ['2026-12-30']);
  eq(C.estrattoForbice(D, f(), '2027-01', dic), { min: 54.89, max: 59.89, n: 1 });
  D.cassa.push({ id: 'estratto-2027-01', tipo: 'estratto', data: '2027-01-10', importo: 54.89 });
  eq(forse(new Date(2027, 0, 10)), []); // confermato l'estratto, niente più dubbi
});

test('carta: si può scegliere solo un addebito possibile, mai prima del 10 del mese dopo', () => {
  const k = { esce: 'Fineco Credit' };
  const D = base({ movimenti: [spesa('2026-12-07', 43.98, k), spesa('2026-11-29', 16, k), spesa('2026-12-09', 90, { ...k, uscita: '2027-01-10=30.00|2027-02-10=30.00|2027-03-10=30.00' })] });
  const op = i => { const F = C.flussiCassa(D, oggi).filter(o => o.id === D.movimenti[i].id); return F.map(o => C.opzioniAddebito(D, o)); };
  eq(op(0), [['2027-01-10', '2027-02-10']]); // mai 10 Dicembre: l'estratto era già chiuso
  eq(op(1), [['2026-12-10', '2027-01-10']]);
  eq(op(2), [['2027-01-10', '2027-02-10'], ['2027-01-10', '2027-02-10', '2027-03-10'], ['2027-02-10', '2027-03-10', '2027-04-10']]);
});
test('spesa registrata dopo la conferma dell\'estratto: va nel prossimo, non sparisce', () => {
  const k = { esce: 'Fineco Credit' };
  const D = base({ cassa: [saldo('2026-12-31', 1000), { id: 'e', tipo: 'estratto', data: '2027-01-10', importo: 50 }],
    movimenti: [spesa('2026-12-15', 50, { ...k, uscita: '2027-01-10=tot' }), spesa('2026-12-20', 27, k)],
    previsioni: [{ id: 'v', anno: 2026, categoria: 'b', descrizione: 'Rete', tipo: 'certo', giorno: 27, esce: 'Fineco Credit', importi: solo(12, 9), effettivi: {} }] });
  const F = C.flussiCassa(D, oggi);
  assert.equal(C.saldoAl(D, F, 'Fineco', '2027-01-10'), 950);
  assert.equal(C.saldoAl(D, F, 'Fineco', '2027-02-10'), 914); // 27 + 9 a Febbraio
});
test('nessun euro si perde o si raddoppia: i flussi sommano sempre alle spese registrate', () => {
  let seme = 7; const caso = n => (seme = (seme * 16807) % 2147483647) % n;
  const giorni = n => { const d = new Date(2026, 9, 1 + n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  for (let giro = 0; giro < 200; giro++) {
    const mov = [], cassa = [], tot = { 'Fineco': 0, 'BBVA': 0, 'Revolut': 0 };
    for (let i = 0; i < 12; i++) {
      const esce = ['C/C Fineco', 'Fineco Debit', 'Fineco Credit', 'Fineco Credit', 'Revolut', 'BBVA', 'AMEX', 'Contanti'][caso(8)], cent = 100 + caso(20000), data = giorni(caso(150)), reso = caso(6) === 0, quote = reso ? 1 : 1 + caso(3), rate = !reso && caso(4) === 0 ? 2 + caso(3) : 1;
      const uscita = rate > 1 ? C.scriviPiano(C.dividi(cent / 100, rate).map((v, j) => ({ data: C.piuMesi(data, j + 1), v }))) : null;
      C.dividi(cent / 100, quote).forEach((v, j) => mov.push(spesa(data, v, { id: giro + '-' + i + '-' + j, tipo: reso ? 'reso' : 'spesa', mese: 1 + (j + caso(12)) % 12, esce, uscita, gruppo: quote > 1 ? 'g' + i : null, totale: quote > 1 ? cent / 100 : null })));
      const c = C.contoDi(esce); if (c) tot[c] += reso ? cent : -cent;
    }
    if (caso(2)) cassa.push({ id: 'e', tipo: 'estratto', data: '2026-12-10', importo: 0 });
    for (let i = 0; i < 3; i++) { const cent = 100 + caso(9000), da = ['Fineco Debit', 'Fineco Credit', 'BBVA'][caso(3)]; cassa.push({ id: 'p' + i, tipo: 'spostamento', data: giorni(caso(150)), importo: cent / 100, esce: da, verso: 'Revolut' }); tot[C.contoDi(da)] -= cent; tot.Revolut += cent; }
    const F = C.flussiCassa(base({ movimenti: mov, cassa }), oggi);
    for (const c of Object.keys(tot)) assert.equal(Math.round(F.filter(o => o.conto === c).reduce((a, o) => a + o.importo, 0) * 100), tot[c], `giro ${giro}, ${c}`);
    F.filter(o => o.acq && !o.rate).forEach(o => assert.ok(o.data > o.acq, 'addebito prima dell\'acquisto'));
  }
});

test('punto più basso del mese: giorno e saldo, il primo se ci sono pari', () => {
  const D = base({ cassa: [saldo('2026-12-31', 500)], movimenti: [spesa('2027-01-03', 200), spesa('2027-01-20', 100), { ...spesa('2027-01-09', 1000), tipo: 'spot' }, spesa('2027-02-01', 1150)] });
  const F = C.flussiCassa(D, oggi);
  eq(C.puntoBasso(D, F, 'Fineco', '2027-01-01', '2027-01-31'), { v: 300, data: '2027-01-03' });
  eq(C.puntoBasso(D, F, 'Fineco', '2027-01-10', '2027-01-31'), { v: 1200, data: '2027-01-20' }); // da oggi in poi
  eq(C.puntoBasso(D, F, 'Fineco', '2027-02-01', '2027-02-28'), { v: 50, data: '2027-02-01' });
  eq(C.puntoBasso(D, F, 'Fineco', '2027-03-01', '2027-03-31'), { v: 50, data: '2027-03-01' });
  assert.equal(C.puntoBasso(D, F, 'Fineco', '2026-11-01', '2026-11-30'), null);
  assert.equal(C.puntoBasso(D, F, 'BBVA', '2027-01-01', '2027-01-31'), null);
});

test('movimento solo sul conto: scala il conto con la sua descrizione, mai il budget', () => {
  const g = (data, importo, e = {}) => Object.assign({ id: 'g' + data + importo, tipo: 'giro', data, importo, esce: 'BBVA', verso: 'uscita', descrizione: 'Soldi a Marco' }, e);
  const D = base({ cassa: [saldo('2026-12-29', 800, 'BBVA'), saldo('2026-12-29', 1000), g('2026-12-28', 5), g('2027-01-02', 30), g('2027-01-04', 10, { verso: 'entrata' }), g('2027-01-20', 40)] });
  const F = C.flussiCassa(D, oggi), s = d => C.saldoAl(D, F, 'BBVA', d);
  eq([s('2026-12-29'), s('2027-01-02'), s('2027-01-05'), s('2027-01-31')], [800, 770, 780, 740]);
  assert.equal(C.saldoAl(D, F, 'Fineco', '2027-01-31'), 1000);
  assert.equal(F.find(o => o.data === '2027-01-02').t, 'Soldi a Marco');
  eq(C.computeYear(D, 2027, oggi).mesi, JSON.parse(JSON.stringify(C.computeYear(base(), 2027, oggi).mesi)));
});
test('movimento solo sul conto nel giorno del saldo: conta solo se "va ancora contato"', () => {
  const f = uscita => { const D = base({ cassa: [saldo('2027-01-02', 793.01, 'BBVA'), { id: 'g', tipo: 'giro', data: '2027-01-02', importo: 30, esce: 'BBVA', verso: 'uscita', uscita }] }); return C.saldoAl(D, C.flussiCassa(D, oggi), 'BBVA', '2027-01-05'); };
  assert.equal(f(null), 793.01); assert.equal(f('dopo'), 763.01);
});
