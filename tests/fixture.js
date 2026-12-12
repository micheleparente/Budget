// Dati finti (non sono i dati veri di Michele) nella stessa forma restituita dall'Apps Script.
// Coprono tutti i casi: spese, resi, entrate spot, spese ripartite, previsioni certo/variabile/budget,
// rate, serie su più anni, stipendi confermati e simulati, 13ª e 14ª, riporto.
const MB = ['Gen','Feb','Mar','Apr','Mag','Giu','Lug','Ago','Set','Ott','Nov','Dic'];

function prev(id, anno, categoria, descrizione, tipo, importi, extra = {}) {
  const r = { id, anno, categoria, descrizione, tipo, giorno: extra.giorno ?? null, metodo: 'Revolut',
    scadenza: !!extra.scadenza, serie: extra.serie ?? null, freq: extra.freq ?? 1, rate: !!extra.rate, origine: null };
  MB.forEach((m, i) => { r[m] = importi[i] ?? null; r['Eff ' + m] = (extra.eff && extra.eff[i] != null) ? extra.eff[i] : null; });
  return r;
}

function makeFixture(Y, opts = {}) {
  const P = Y - 1;
  const categorie = [
    { id: 'casa', nome: 'Affitto e spese', tipo: 'fissa', ordine: 1 },
    { id: 'auto', nome: 'Auto', tipo: 'fissa', ordine: 2 },
    { id: 'benz', nome: 'Benzina', tipo: 'variabile', ordine: 3 },
    { id: 'spesa', nome: 'Spesa', tipo: 'variabile', ordine: 4 },
    { id: 'svago', nome: 'Svago', tipo: 'variabile', ordine: 5 },
    { id: 'inv', nome: 'Investimenti', tipo: 'investimento', ordine: 6 },
    { id: 'vecchia', nome: 'Categoria chiusa', tipo: 'variabile', ordine: 7, al: P },
    { id: 'e-regali', nome: 'Regali', tipo: 'entrata', ordine: 1 },
    { id: 'e-vendite', nome: 'Vendite', tipo: 'entrata', ordine: 2 },
  ];
  const metodi = ['C/C', 'Debit', 'Credit', 'Revolut', 'AMEX'].map(nome => ({ nome }));
  const movimenti = [];
  let n = 0;
  const mov = (anno, mese, giorno, tipo, categoria, descrizione, importo, extra = {}) => movimenti.push(Object.assign({
    id: 'm' + (++n), anno, mese, data: `${anno}-${String(mese).padStart(2, '0')}-${String(giorno).padStart(2, '0')}`,
    tipo, categoria, descrizione, importo, metodo: 'Revolut', gruppo: null, quota: null, totale: null }, extra));
  for (const anno of [P, Y]) {
    for (let m = 1; m <= 12; m++) {
      mov(anno, m, 3, 'spesa', 'spesa', 'Supermercato', 85.4 + m);
      mov(anno, m, 12, 'spesa', 'benz', 'Benzina', m % 3 === 0 ? 120 : 60.5);
      mov(anno, m, 20, 'spesa', 'svago', 'Cena', 42.3);
      if (m % 4 === 0) mov(anno, m, 21, 'reso', 'svago', 'Reso Zalando', 27);
      if (m === 5) mov(anno, m, 8, 'spot', 'e-vendite', 'Vendita bici', 150);
    }
    // spesa ripartita su 3 mesi (gruppo)
    [3, 4, 5].forEach((m, i) => mov(anno, m, 15, 'spesa', 'svago', 'Telefono', 100, { gruppo: 'g' + anno, quota: `${i + 1}/3`, totale: 300 }));
    // addebito nel mese dopo la data (carta di credito)
    mov(anno, 7, 30, 'spesa', 'spesa', 'Spesa con carta', 55, { data: `${anno}-06-30` });
  }
  mov(Y, 12, 1, 'spot', 'e-regali', 'Regalo', 50);
  mov(P, 2, 11, 'spesa', 'vecchia', 'Spesa categoria chiusa', 10);

  const previsioni = [];
  for (const anno of [P, Y]) {
    previsioni.push(prev('affitto-' + anno, anno, 'casa', 'Affitto + spese', 'certo', Array(12).fill(380), { giorno: 5 }));
    previsioni.push(prev('benzb-' + anno, anno, 'benz', 'Budget benzina', 'budget', Array(12).fill(100),
      { eff: anno === P ? Array(12).fill(0) : [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, null, null] }));
    previsioni.push(prev('luce-' + anno, anno, 'casa', 'Luce e gas', 'variabile', [90, null, 85, null, 70, null, 60, null, 75, null, 95, null],
      { giorno: 10, freq: 2, eff: [88, null, 81] }));
    previsioni.push(prev('bollo-' + anno, anno, 'auto', 'Bollo auto', 'certo', [null, null, 210, null, null, null, null, null, null, null, null, null],
      { giorno: 28, freq: 12, scadenza: true }));
  }
  // rata su più anni (serie)
  [P, Y, Y + 1].forEach(a => previsioni.push(prev('rata-' + a, a, 'auto', 'Rata auto', 'certo', Array(12).fill(199), { giorno: 15, serie: 'rata', rate: true, scadenza: true })));
  previsioni.push(prev('pac-' + Y, Y, 'inv', 'PAC', 'certo', Array(12).fill(100), { giorno: 1 }));

  const stipendi = [];
  const pad = m => String(m).padStart(2, '0');
  for (let m = 1; m <= 14; m++) {
    stipendi.push({ id: `${P}-${pad(m)}`, anno: P, mese: m, netto: m > 12 ? 1450 : 1560 + (m % 3) * 10, lordo: m > 12 ? 1900 : 2150, stato: 'confermato', data: null });
  }
  // anno corrente: confermati i primi mesi, alcuni con data di accredito; i restanti sono stimati dall'anno prima
  const conf = opts.confermati ?? 6;
  for (let m = 1; m <= conf; m++) {
    stipendi.push({ id: `${Y}-${pad(m)}`, anno: Y, mese: m, netto: 1600 + m * 3, lordo: 2200, stato: 'confermato', data: m > 3 ? `${Y}-${pad(m)}-27` : null });
  }
  stipendi.push({ id: `${Y}-14`, anno: Y, mese: 14, netto: 1480, lordo: 1950, stato: 'simulato', data: null });

  const riporti = opts.riporti ?? [{ anno: P, importo: 53.49 }];
  return { movimenti, previsioni, stipendi, categorie, metodi, riporti };
}

if (typeof module !== 'undefined') module.exports = { makeFixture };
