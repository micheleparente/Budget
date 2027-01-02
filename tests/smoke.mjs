// Prova completa dell'app in un iPhone simulato (Chrome headless + Playwright), con dati finti.
// Apre ogni pagina, ogni mese e anno, nei due temi e in date diverse (anche il cambio d'anno),
// e controlla che non ci siano errori, schermate vuote o importi "NaN"/"undefined".
// Prova anche l'inserimento di un'uscita e l'invio al finto Google Sheet.
// Uso: node tests/smoke.mjs   (prima: cd src && python3 build.py)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const { makeFixture } = require('./fixture.js');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE = path.join(ROOT, 'src', 'site');
const VIEWS = ['home', 'dashboard', 'dettaglio', 'registro', 'analisi', 'entrate', 'altro', 'anno', 'prospetto', 'previsioni', 'categorie', 'simula', 'stipmedio', 'dati', 'liquidita', 'estratto'];
const MENSILI = ['home', 'dashboard', 'dettaglio', 'registro'];
const BAD = /\bNaN\b|undefined|Infinity|\[object /;

// server statico: pagina generata + icone e manifest dalla radice
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p === '/') p = '/index.html';
  const f = p === '/index.html' ? path.join(SITE, 'index.html') : path.join(ROOT, path.basename(p));
  if (!fs.existsSync(f)) { res.writeHead(404); res.end(); return; }
  const type = f.endsWith('.html') ? 'text/html' : f.endsWith('.png') ? 'image/png' : f.endsWith('.js') ? 'text/javascript' : 'application/json';
  res.writeHead(200, { 'Content-Type': type }); res.end(fs.readFileSync(f));
});
await new Promise(r => server.listen(0, r));
const BASE = `http://127.0.0.1:${server.address().port}/`;

const failures = [];
const fail = (sc, msg) => { failures.push(`[${sc}] ${msg}`); console.log(`  ✗ ${msg}`); };

function applyOps(data, ops) {
  for (const o of ops) {
    data[o.col] = data[o.col] || [];
    if (o.op === 'replace') { data[o.col] = o.rows.slice(); continue; }
    const i = data[o.col].findIndex(r => String(r.id) === String(o.id));
    if (o.op === 'delete') { if (i >= 0) data[o.col].splice(i, 1); continue; }
    const row = Object.assign({}, o.data, { id: o.id });
    if (i >= 0) data[o.col][i] = row; else data[o.col].push(row);
  }
}

async function scenario(browser, sc) {
  console.log(`• ${sc.name}`);
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('errore JS: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) errors.push('console: ' + m.text()); });
  await page.clock.setFixedTime(new Date(sc.now));
  const data = sc.data;
  const posts = [];
  await page.route(/fonts\.(googleapis|gstatic)\.com|cdn\.jsdelivr|cdnjs/, r => r.abort());
  await page.route(/script\.google\.com/, async r => {
    if (sc.offline) return r.abort('internetdisconnected');
    const hdr = { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' };
    if (r.request().method() === 'POST') {
      const body = JSON.parse(r.request().postData());
      if (body.key !== 'test') return r.fulfill({ status: 200, headers: hdr, body: JSON.stringify({ ok: false, error: 'chiave errata' }) });
      posts.push(body.ops); applyOps(data, body.ops);
    }
    await r.fulfill({ status: 200, headers: hdr, body: JSON.stringify({ ok: true, data }) });
  });
  await page.addInitScript(([mode, cache, chask]) => {
    localStorage.setItem('budget-api', JSON.stringify({ url: 'https://script.google.com/macros/s/TEST/exec', key: 'test' }));
    localStorage.setItem('budget-mode', mode);
    if (cache) localStorage.setItem('budget-cache', JSON.stringify(cache));
    if (chask) sessionStorage.setItem('budget-chask', '1');
  }, [sc.mode || 'light', sc.cache || null, sc.chask !== false]);

  await page.goto(BASE + '#home');
  try { await page.waitForSelector('#splash', { state: 'detached', timeout: 20000 }); }
  catch { fail(sc.name, 'la schermata di avvio non si chiude'); }

  // eventuale foglio aperto all'avvio (es. "Chiusura di …"): deve esserci e poi lo chiudo
  if (sc.expectSheet) {
    const t = await page.locator('.sheet').count();
    if (!t) fail(sc.name, 'atteso un foglio all\'avvio (' + sc.expectSheet + ') ma non è comparso');
  }
  await page.evaluate(() => { if (typeof sheetClose === 'function' && sheetClose) sheetClose(); });

  const check = async (label) => {
    const r = await page.evaluate(() => { const v = document.getElementById('view'); return { len: v.innerText.trim().length, txt: v.innerText }; });
    if (r.len < 20) fail(sc.name, `${label}: pagina vuota`);
    const m = r.txt.match(BAD);
    if (m) { const i = r.txt.indexOf(m[0]); fail(sc.name, `${label}: compare "${m[0]}" → …${r.txt.slice(Math.max(0, i - 60), i + 20).replace(/\s+/g, ' ')}…`); }
  };

  const Y = new Date(sc.now).getFullYear();
  for (const anno of sc.anni || [Y]) {
    for (const v of VIEWS) {
      await page.evaluate(([v, anno]) => { S.anno = anno; S.detCat = 'spesa'; location.hash = '#' + v; }, [v, anno]);
      await page.waitForTimeout(60);
      await page.evaluate(() => { if (typeof sheetClose === 'function' && sheetClose) sheetClose(); render(); });
      if (MENSILI.includes(v)) {
        for (let m = 1; m <= 12; m++) { await page.evaluate(m => { S.mese = m; render(); }, m); await check(`${v} ${m}/${anno}`); }
      } else await check(`${v} ${anno}`);
    }
  }

  if (sc.interact) {
    // frecce e swipe passano da Dicembre a Gennaio dell'anno dopo (e ritorno) in tutte le pagine mensili
    const dove = () => page.evaluate(() => S.anno + '-' + S.mese);
    const swipe = async dir => {
      await page.evaluate(dir => { const v = document.getElementById('view'), x0 = dir > 0 ? 330 : 60, el = v.firstElementChild;
        const ev = (n, x) => { const o = new Touch({ identifier: 1, target: el, clientX: x, clientY: 300 }); el.dispatchEvent(new TouchEvent(n, { bubbles: true, cancelable: true, touches: n === 'touchend' ? [] : [o], changedTouches: [o] })); };
        ev('touchstart', x0); ev('touchmove', x0 - dir * 40); ev('touchmove', x0 - dir * 220);
        window.__gh = (document.querySelector('.pg-ghost') || { innerText: '' }).innerText; ev('touchend', x0 - dir * 220); }, dir);
      await page.waitForTimeout(500);
    };
    for (const v of MENSILI) {
      await page.evaluate(([v, a]) => { S.anno = a; S.mese = 12; S.detCat = 'spesa'; location.hash = '#' + v; render(); }, [v, Y]);
      await page.waitForTimeout(100);
      if (v !== 'dettaglio') {
        await page.click('#view [data-act=mnext]'); if (await dove() !== `${Y + 1}-1`) fail(sc.name, `${v}: freccia avanti da Dicembre porta a ${await dove()}`);
        await page.click('#view [data-act=mprev]'); if (await dove() !== `${Y}-12`) fail(sc.name, `${v}: freccia indietro da Gennaio porta a ${await dove()}`);
      }
      await swipe(1); if (await dove() !== `${Y + 1}-1`) fail(sc.name, `${v}: swipe avanti da Dicembre porta a ${await dove()}`);
      if (!(await page.evaluate(() => window.__gh)).includes('Gennaio')) fail(sc.name, `${v}: durante lo swipe non si vede Gennaio`);
      await check(`${v} dopo il cambio d'anno`);
      await swipe(-1); if (await dove() !== `${Y}-12`) fail(sc.name, `${v}: swipe indietro da Gennaio porta a ${await dove()}`);
    }
    // oltre l'ultimo anno disponibile ci si ferma
    await page.evaluate(() => { const l = anni(); S.anno = l[l.length - 1]; S.mese = 12; location.hash = '#home'; render(); });
    await page.waitForTimeout(100);
    const fine = await dove(); await swipe(1);
    if (await dove() !== fine || !(await page.locator('#view [data-act=mnext]').isDisabled())) fail(sc.name, 'oltre l\'ultimo anno la navigazione non si ferma');
    // v89: tocchi rapidi sulla freccia, swipe ripreso a metà movimento, dati che arrivano durante lo swipe
    const pulita = async l => { const r = await page.evaluate(() => ({ gh: document.querySelectorAll('.pg-ghost').length, tr: document.getElementById('view').style.transform, h: document.querySelector('#view .hh-m .ml, #view .monthnav h1').textContent.trim(), m: MESI[S.mese - 1], vero: (() => { const d = document.createElement('div'); d.innerHTML = viewFn()(); return d.innerText === undefined ? '' : d.textContent; })(), ora: document.getElementById('view').textContent }));
      if (r.gh || r.tr) fail(sc.name, `${l}: movimento non concluso`); if (!r.h.startsWith(r.m)) fail(sc.name, `${l}: intestazione ${r.h} invece di ${r.m}`); if (r.vero !== r.ora) fail(sc.name, `${l}: contenuto diverso dal mese aperto`); };
    for (const v of ['home', 'dashboard', 'registro']) {
      await page.evaluate(([v, a]) => { S.anno = a; S.mese = 2; location.hash = '#' + v; render(); }, [v, Y]);
      await page.waitForTimeout(400);
      for (let i = 0; i < 4; i++) { await page.locator('#view [data-act=mnext]').dispatchEvent('click'); await page.waitForTimeout(60); }
      await page.waitForTimeout(600);
      if (await dove() !== `${Y}-6`) fail(sc.name, `${v}: 4 tocchi rapidi portano a ${await dove()}`);
      await pulita(`${v}, tocchi rapidi`);
      const r = await page.evaluate(async () => { const v = document.getElementById('view'), at = ms => new Promise(r => setTimeout(r, ms));
        const ev = (el, n, x) => { const o = new Touch({ identifier: 1, target: el, clientX: x, clientY: 420 }); el.dispatchEvent(new TouchEvent(n, { bubbles: true, cancelable: true, touches: n === 'touchend' ? [] : [o], changedTouches: [o] })); };
        const gesto = async (tieni) => { const el = v.children[2] || v.lastElementChild; ev(el, 'touchstart', 330); ev(el, 'touchmove', 300); await at(20); ev(el, 'touchmove', 200); if (tieni) { schedule(); await at(60); if (!document.querySelector('.pg-ghost')) return 'interrotto'; } await at(20); ev(el, 'touchmove', 100); ev(el, 'touchend', 100); };
        await gesto(false); await at(70); const e = await gesto(true); await at(700); return e || S.mese; });
      if (r !== 8) fail(sc.name, `${v}: due swipe ravvicinati da Giugno portano a ${r}`);
      await pulita(`${v}, swipe ravvicinati`);
    }
    // v89: la pressione si vede (e sparisce) su righe, tasti e barra
    await page.evaluate(() => { location.hash = '#home'; }); await page.waitForTimeout(150);
    for (const q of ['#view .krow', '#view .qa button', '#view [data-act=mnext]', '#view .icon-btn', '.tabs a[data-v=registro]', '#fab']) {
      const b = await page.locator(q).first().boundingBox();
      await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down(); await page.waitForTimeout(90);
      if (!(await page.locator(q).first().evaluate(e => e.classList.contains('prs')))) fail(sc.name, `pressione non visibile su ${q}`);
      await page.mouse.move(b.x + b.width / 2, b.y - 40 > 0 ? b.y - 40 : b.y + 90); await page.waitForTimeout(320); await page.mouse.up();
      if (await page.locator('.prs,.prs-out').count()) fail(sc.name, `la pressione resta accesa su ${q}`);
      await page.evaluate(() => { if (sheetClose) sheetClose(); location.hash = '#home'; }); await page.waitForTimeout(60);
    }
    await page.locator('#view .krow[href="#registro"]').tap(); await page.waitForTimeout(250);
    if (await page.evaluate(() => S.view) !== 'registro') fail(sc.name, 'tocco su Spese del mese: non apre il Registro');
    // il modulo mette il cursore sull'importo dopo 60 ms: aspetto, altrimenti il robot scrive nel campo sbagliato
    const fuoco = q => page.waitForFunction(q => document.activeElement === document.querySelector(q), q);
    await page.evaluate(() => { S.anno = new Date().getFullYear(); S.mese = new Date().getMonth() + 1; location.hash = '#home'; });
    await page.waitForTimeout(100);
    const prima = await page.evaluate(() => computeYear(S.D, S.anno, today()).mesi[S.mese - 1].spese);
    // nuova uscita dal "+"
    await page.click('#fab'); await fuoco('#a-imp');
    await page.waitForSelector('#f-add');
    await page.fill('#a-imp', '45,50');
    await page.selectOption('#a-cat', 'benz');
    await page.fill('#a-desc', 'Prova automatica');
    await page.click('#f-add button[type=submit]');
    await page.waitForTimeout(1500);
    const sent = posts.flat().find(o => o.op === 'set' && o.col === 'movimenti' && o.data.descrizione === 'Prova automatica');
    if (!sent) fail(sc.name, 'l\'uscita inserita non è arrivata al Google Sheet');
    else if (Math.abs(sent.data.importo - 45.5) > 0.001) fail(sc.name, `importo inviato ${sent.data.importo} invece di 45.5`);
    const dopo = await page.evaluate(() => computeYear(S.D, S.anno, today()).mesi[S.mese - 1].spese);
    // la benzina ha un budget di 100: la spesa cresce solo oltre il budget, quindi controllo che non diminuisca
    if (dopo < prima) fail(sc.name, `spese del mese scese da ${prima} a ${dopo} dopo un'uscita`);
    const coda = await page.evaluate(() => SYNC.queue.length);
    if (coda) fail(sc.name, `${coda} modifiche rimaste in coda dopo il salvataggio`);

    // il movimento compare nel Registro e il foglio di modifica si apre
    await page.evaluate(() => { location.hash = '#registro'; });
    await page.waitForTimeout(150);
    if (!(await page.locator('#view', { hasText: 'Prova automatica' }).count())) fail(sc.name, 'il movimento non compare nel Registro');
    const id = sent && sent.id;
    if (id) {
      await page.evaluate(id => sheetMov(id), id);
      await page.waitForTimeout(200);
      if (!(await page.locator('.sheet').count())) fail(sc.name, 'il foglio "Modifica movimento" non si apre');
      await page.evaluate(() => sheetClose && sheetClose());
    }
    // altri fogli di inserimento: entrata e prevista
    for (const k of ['stipendio', 'spot', 'reso', 'prevista']) {
      await page.evaluate(k => { if (sheetClose) sheetClose(); sheetAdd(k); }, k);
      await page.waitForTimeout(100);
      if (!(await page.locator('#f-add').count())) fail(sc.name, `il modulo "${k}" non si apre`);
    }
    await page.evaluate(() => sheetClose && sheetClose());

    // liquidità: saldi di partenza, spesa con carta, rate vere, spostamento, estratto
    const oggiIso = await page.evaluate(() => isoToday());
    await page.evaluate(() => { location.hash = '#liquidita'; });
    await page.waitForTimeout(150);
    await page.click('.lq-act [data-act=lqsaldi]');
    await page.fill('#sa-Fineco', '1.450,00'); await page.fill('#sa-Revolut', '20,00');
    await page.click('#f-sa button[type=submit]');
    await page.waitForTimeout(900);
    const saldo = c => page.evaluate(c => saldoAl(S.D, flussi(), c, piuGiorni(isoToday(), 0)), c);
    if (await saldo('Fineco') !== 1450) fail(sc.name, `saldo Fineco ${await saldo('Fineco')} invece di 1450`);
    if (!(await page.locator('#view', { hasText: 'Punto più basso di' }).count())) fail(sc.name, 'Liquidità: manca il punto più basso del mese');
    // v95: uscita solo sul conto, con descrizione (budget, Registro e altri conti identici)
    const foto = () => page.evaluate(() => JSON.stringify([S.D.movimenti, S.D.previsioni, computeYear(S.D, S.anno, today()).mesi]));
    const fotoPrima = await foto(), scatto = async n => { if (process.env.FOTO) { await page.waitForTimeout(400); await page.screenshot({ path: `${process.env.FOTO}/${n}-${sc.name.replace(/\W+/g, '_')}.png` }); } };
    await page.click('[data-act=lqconto][data-k=Revolut]'); await page.click('[data-act=lqgiro]'); await fuoco('#gi-i');
    await page.fill('#gi-i', '7,50'); await page.click('#f-gi button[type=submit]');
    if (!(await page.locator('#f-gi').count())) fail(sc.name, 'movimento sul conto salvato senza descrizione');
    await page.fill('#gi-t', 'Soldi a Marco');
    if (!/da 20,00 € a 12,50 €/.test(await page.locator('#gi-m').innerText())) fail(sc.name, 'movimento sul conto: ' + await page.locator('#gi-m').innerText());
    await scatto('foglio');
    await page.click('#f-gi button[type=submit]'); await page.waitForTimeout(900);
    const giri = () => data.movimenti.filter(x => x.tipo === 'giro');
    if (giri().length !== 1 || giri()[0].descrizione !== 'Soldi a Marco' || giri()[0].esce !== 'Revolut') fail(sc.name, 'movimento sul conto non salvato: ' + JSON.stringify(giri()));
    if (await saldo('Revolut') !== 12.5 || await saldo('Fineco') !== 1450) fail(sc.name, 'movimento sul conto: Revolut ' + await saldo('Revolut') + ', Fineco ' + await saldo('Fineco'));
    await page.evaluate(() => { LQ().iso = isoToday(); render(); }); await scatto('pagina');
    // lo riapro: "è già compreso" → il saldo torna quello inserito; poi entrata
    const voce = page.locator('[data-act=lqflusso]', { hasText: 'Soldi a Marco' });
    await voce.click(); await page.click('[data-gb=no]'); await page.click('#f-gi button[type=submit]'); await page.waitForTimeout(900);
    if (await saldo('Revolut') !== 20) fail(sc.name, 'movimento già compreso: Revolut ' + await saldo('Revolut'));
    await voce.click(); await page.click('[data-gb=si]'); await page.click('[data-gv=entrata]'); await page.click('#f-gi button[type=submit]'); await page.waitForTimeout(900);
    if (await saldo('Revolut') !== 27.5 || giri().length !== 1) fail(sc.name, 'entrata sul conto: Revolut ' + await saldo('Revolut'));
    // riscrivo il saldo dello stesso giorno: comprende anche il movimento
    await page.click('.lq-act [data-act=lqsaldi]'); await page.fill('#sa-Revolut', '27,50'); await page.click('#f-sa button[type=submit]'); await page.waitForTimeout(900);
    if (await saldo('Revolut') !== 27.5) fail(sc.name, 'saldo riscritto: il movimento è contato due volte, ' + await saldo('Revolut'));
    await voce.click(); await page.click('#gi-del'); await page.click('.sheet [data-r="1"]'); await page.waitForTimeout(900);
    if (giri().length) fail(sc.name, 'movimento sul conto non eliminato');
    if (fotoPrima !== await foto()) fail(sc.name, 'i movimenti sul conto hanno cambiato spese o budget');
    await page.click('[data-act=lqconto][data-k=Fineco]');
    // Home: la riga segue il mese scelto in alto
    await page.evaluate(() => { location.hash = '#home'; }); await page.waitForTimeout(120);
    const riga = () => page.locator('[data-act=lqapri]').innerText();
    if (!/Oggi · a fine/.test(await riga())) fail(sc.name, 'Home, mese in corso: ' + await riga());
    await page.evaluate(() => { S.anno++; S.mese = 2; render(); });
    if (!/Fine Febbraio · /.test(await riga())) fail(sc.name, 'Home, mese futuro: ' + await riga());
    await check('home mese futuro con saldi');
    await page.click('[data-act=lqapri]'); await page.waitForTimeout(150);
    if (!(await page.locator('#view', { hasText: 'Punto più basso di Febbraio' }).count())) fail(sc.name, 'dalla Home non si apre il mese scelto');
    await page.evaluate(() => { S.anno--; S.mese = today().getMonth() + 1; LQ().iso = isoToday(); render(); });
    const primaBud = await page.evaluate(() => JSON.stringify(computeYear(S.D, S.anno, today()).mesi));
    await page.click('.lq-act [data-act=lqspost]'); await fuoco('#sp-i');
    await page.fill('#sp-i', '50'); await page.click('[data-da="Fineco Credit"]'); await page.click('[data-a="Revolut"]');
    await page.click('#f-sp button[type=submit]');
    await page.waitForTimeout(900);
    const carta0 = await page.evaluate(() => cartaAl(flussi(), isoToday()));
    if (!(carta0 >= 50)) fail(sc.name, 'la ricarica con Fineco Credit non risulta da addebitare');
    if (primaBud !== await page.evaluate(() => JSON.stringify(computeYear(S.D, S.anno, today()).mesi))) fail(sc.name, 'saldi e spostamenti hanno cambiato il budget');
    await page.click('#fab'); await fuoco('#a-imp');
    await page.fill('#a-imp', '90'); await page.selectOption('#a-cat', 'svago'); await page.fill('#a-desc', 'Prova rate');
    await page.click('#a-cassa [data-esce="Fineco Credit"]'); await page.click('#a-cassa [data-come=rate]'); await page.selectOption('#c-n', '3');
    if (await page.locator('#a-cassa .pr-d').count() !== 3) fail(sc.name, 'rate vere: non compaiono 3 righe');
    await page.click('#f-add button[type=submit]');
    await page.waitForTimeout(900);
    const rate = posts.flat().find(o => o.col === 'movimenti' && o.data && o.data.descrizione === 'Prova rate');
    if (!rate || rate.data.esce !== 'Fineco Credit' || String(rate.data.uscita).split('|').length !== 3) fail(sc.name, 'rate vere non salvate: ' + JSON.stringify(rate && rate.data));
    // v91: Budget e Cassa separati, ognuno con le sue date
    const trova = d => data.movimenti.filter(x => x.descrizione === d);
    await page.click('#fab'); await fuoco('#a-imp');
    await page.fill('#a-imp', '590'); await page.selectOption('#a-cat', 'svago'); await page.fill('#a-desc', 'Prova separati');
    await page.fill('#a-data', `${Y + 1}-01-12`); await page.dispatchEvent('#a-data', 'change');
    if (await page.inputValue('#b-d') !== `${Y + 1}-01-12`) fail(sc.name, 'la data nel budget non segue la data della spesa');
    await page.fill('#b-d', `${Y + 1}-02-20`); await page.dispatchEvent('#b-d', 'change');
    if (await page.inputValue('#c-d') === `${Y + 1}-02-20`) fail(sc.name, 'la data nel budget ha cambiato la cassa');
    await page.click('#a-cassa [data-esce="Fineco Debit"]'); await page.click('#a-cassa [data-come=rate]');
    if (await page.inputValue('#b-d') !== `${Y + 1}-02-20`) fail(sc.name, 'le rate della cassa hanno cambiato il budget');
    await page.click('#f-add button[type=submit]'); await page.waitForTimeout(900);
    let sp = trova('Prova separati');
    if (sp.length !== 1 || sp[0].addebito !== `${Y + 1}-02-20` || sp[0].mese !== 2 || sp[0].anno !== Y + 1 || sp[0].data !== `${Y + 1}-01-12` || sp[0].uscita !== `${Y + 1}-01-12=196.67|${Y + 1}-02-12=196.67|${Y + 1}-03-12=196.66`) fail(sc.name, 'budget e cassa separati: salvato ' + JSON.stringify(sp));
    // la modifico: ripartita nel budget su 2 date scelte da me, la cassa resta uguale
    await page.evaluate(id => sheetMov(id), sp[0].id); await page.waitForTimeout(300);
    await page.click('#m-bud [data-rip=cu]'); await page.fill('#m-bud .pr-d >> nth=1', `${Y + 1}-05-07`); await page.dispatchEvent('#m-bud .pr-d >> nth=1', 'change');
    await page.click('#f-m button[type=submit]'); await page.waitForTimeout(900);
    sp = trova('Prova separati');
    if (sp.length !== 2 || sp.map(x => x.addebito).sort().join() !== `${Y + 1}-02-20,${Y + 1}-05-07` || sp.some(x => String(x.uscita).split('|').length !== 3) || Math.abs(sp.reduce((a, x) => a + x.importo, 0) - 590) > 0.001) fail(sc.name, 'ripartizione dopo: ' + JSON.stringify(sp));
    const usc = await page.evaluate(() => flussi().filter(o => o.t === 'Prova separati').map(o => o.data + o.importo).join());
    if (usc !== `${Y + 1}-01-12-196.67,${Y + 1}-02-12-196.67,${Y + 1}-03-12-196.66`) fail(sc.name, 'cassa cambiata dalla ripartizione: ' + usc);
    // foglio delle ripartite: aprirlo e salvarlo senza toccare nulla non cambia i dati
    const primaSp = JSON.stringify(sp);
    await page.evaluate(g => sheetGruppo(g), sp[0].gruppo); await page.waitForTimeout(300);
    await page.click('#f-g button[type=submit]'); await page.waitForTimeout(900);
    if (JSON.stringify(trova('Prova separati').map(x => [x.id, x.addebito, x.importo, x.uscita, x.metodo, x.esce])) !== JSON.stringify(JSON.parse(primaSp).map(x => [x.id, x.addebito, x.importo, x.uscita, x.metodo, x.esce]))) fail(sc.name, 'salvare una ripartita senza modifiche cambia i dati');
    // v92: "Scelgo io" divide da solo il totale; gli importi scritti a mano restano fermi
    await page.click('#fab'); await fuoco('#a-imp'); await page.fill('#a-imp', '100');
    await page.fill('#b-d', `${Y + 1}-01-29`); await page.dispatchEvent('#b-d', 'change'); await page.click('#a-bud [data-rip=cu]');
    const quote = () => page.evaluate(() => [...document.querySelectorAll('#a-bud .pr-v')].map(x => x.value).join(' '));
    const atteso = async (l, v) => { const q = await quote(); if (q !== v) fail(sc.name, `scelgo io, ${l}: ${q} invece di ${v}`); };
    await atteso('2 quote', '50,00 50,00');
    await page.click('#a-bud .b-add'); await atteso('3 quote', '33,33 33,33 33,34');
    if (await page.locator('#a-bud .pr-d').nth(2).inputValue() !== `${Y + 1}-03-29`) fail(sc.name, 'scelgo io: data della terza quota sbagliata');
    await page.fill('#a-imp', '200'); await atteso('totale cambiato', '66,66 66,67 66,67'); await page.fill('#a-imp', '100');
    await page.locator('#a-bud .pr-v').nth(0).fill('50'); await atteso('prima a mano', '50 25,00 25,00');
    await page.click('#a-bud .b-add'); await atteso('4 quote con una a mano', '50 16,66 16,67 16,67');
    await page.locator('#a-bud .pr-x').nth(3).click(); await atteso('tolta la quarta', '50 25,00 25,00');
    await page.locator('#a-bud .pr-v').nth(0).fill(''); await page.locator('#a-bud .pr-v').nth(0).blur(); await atteso('svuotata', '33,33 33,33 33,34');
    for (const [i, v] of ['60', '30', '10'].entries()) await page.locator('#a-bud .pr-v').nth(i).fill(v);
    await page.locator('#a-bud .pr-x').nth(2).click(); await atteso('tutte a mano, tolta una', '60 40,00');
    await page.evaluate(() => sheetClose && sheetClose()); await page.waitForTimeout(400);
    // il + per Revolut "ricaricato apposta": spesa e spostamento insieme
    await page.click('#fab'); await fuoco('#a-imp');
    await page.fill('#a-imp', '40'); await page.selectOption('#a-cat', 'svago'); await page.fill('#a-desc', 'Prova Revolut');
    await page.click('#a-cassa [data-esce="Revolut"]'); await page.click('#a-cassa [data-ric="Fineco Debit"]');
    await page.click('#f-add button[type=submit]');
    await page.waitForTimeout(900);
    if (!data.movimenti.some(x => x.tipo === 'spostamento' && x.importo === 40 && x.verso === 'Revolut')) fail(sc.name, 'ricarica apposta: manca lo spostamento');
    // estratto: tocco una spesa, scelgo l'addebito; il budget non cambia
    const budPrima = await page.evaluate(() => JSON.stringify(computeYear(S.D, S.anno, today()).mesi));
    await page.evaluate(async () => { const d = isoToday().slice(0, 7) + '-07'; await put('movimenti/maglia', { anno: +d.slice(0, 4), mese: +d.slice(5, 7), data: d, tipo: 'spostamento', importo: 12, descrizione: 'Prova addebito', esce: 'Fineco Credit', verso: 'Contanti' }); apriEstratto(addebitoCarta(d).slice(0, 7)); });
    await page.waitForTimeout(700);
    await check('estratto con spese');
    await page.locator('.lq-ck', { hasText: 'Prova addebito' }).first().click();
    if (await page.locator('.sheet [data-r^="20"]').count() !== 2) fail(sc.name, 'scelta dell\'addebito: attese 2 date possibili');
    await page.locator('.sheet [data-r^="20"]').nth(1).click();
    await page.waitForTimeout(700);
    const mg = data.movimenti.find(x => x.id === 'maglia');
    if (mg.uscita !== await page.evaluate(() => piuMesi(S.est.am + '-10', 1) + '=tot')) fail(sc.name, 'scelta dell\'addebito non salvata: ' + mg.uscita);
    if (budPrima !== await page.evaluate(() => JSON.stringify(computeYear(S.D, S.anno, today()).mesi))) fail(sc.name, 'l\'estratto ha cambiato il budget');
    // in forse: spesa del 27 del mese con la carta, la fisso all'addebito dopo
    const am27 = await page.evaluate(async () => { const d = isoToday().slice(0, 7) + '-27'; await put('movimenti/forse1', { anno: +d.slice(0, 4), mese: +d.slice(5, 7), data: d, tipo: 'spesa', categoria: 'svago', descrizione: 'Prova forse', importo: 33, metodo: 'Credit', esce: 'Fineco Credit' }); const am = addebitoCarta(d).slice(0, 7); apriEstratto(am); return am; });
    await page.waitForTimeout(700);
    await check('estratto con spesa in forse');
    if (!(await page.locator('.lq-ck', { hasText: 'IN FORSE' }).count())) fail(sc.name, 'manca l\'etichetta "in forse"');
    await page.locator('.lq-ck', { hasText: 'Prova forse' }).first().click();
    await page.locator('.sheet [data-r^="20"]').nth(1).click();
    await page.waitForTimeout(700);
    const fz = data.movimenti.find(x => x.id === 'forse1');
    if (!fz.uscita || fz.uscita.slice(0, 7) <= am27) fail(sc.name, 'in forse: la scelta non è stata salvata: ' + fz.uscita);
    // conferma dell'addebito il giorno 10: le spese vengono fissate, quella registrata dopo va nel prossimo
    await page.evaluate(async () => { const m = isoToday().slice(0, 7), pr = piuMesi(m + '-10', -1).slice(0, 7); for (const [id, d, v] of [['cf1', pr + '-05', 21], ['cf2', pr + '-06', 22]]) await put('movimenti/' + id, { anno: +d.slice(0, 4), mese: +d.slice(5, 7), data: d, tipo: 'spesa', categoria: 'svago', descrizione: id, importo: v, metodo: 'Credit', esce: 'Fineco Credit' }); apriEstratto(m); });
    await page.waitForTimeout(500);
    await page.click('[data-act=estok]');
    await page.waitForTimeout(700);
    const amC = oggiIso.slice(0, 7), cfm = data.movimenti.find(x => x.id === 'estratto-' + amC);
    if (!cfm || !(cfm.importo > 0)) fail(sc.name, 'conferma dell\'addebito non salvata');
    if ((data.movimenti.find(x => x.id === 'cf1').uscita || '') !== amC + '-10=tot') fail(sc.name, 'conferma: spesa non fissata');
    const tardi = await page.evaluate(async () => { const d = piuMesi(isoToday().slice(0, 7) + '-08', -1); await put('movimenti/tardi', { anno: +d.slice(0, 4), mese: +d.slice(5, 7), data: d, tipo: 'spesa', categoria: 'svago', descrizione: 'tardi', importo: 5, metodo: 'Credit', esce: 'Fineco Credit' }); return [flussi().find(o => o.id === 'tardi').data, piuMesi(isoToday().slice(0, 7) + '-10', 1)]; });
    if (tardi[0] !== tardi[1]) fail(sc.name, 'spesa registrata dopo la conferma: ' + tardi);
    await check('estratto confermato');
    // moduli esistenti con il nuovo riquadro
    for (const f of ["sheetMov(S.D.movimenti.find(x=>x.tipo==='spesa'&&!x.gruppo).id)", "sheetGruppo(S.D.movimenti.find(x=>x.gruppo).gruppo)", "sheetPrev(S.D.previsioni[0].id)", "sheetFlusso(flussi().find(o=>o.tipo==='ist').k)"]) {
      await page.evaluate(f => { if (sheetClose) sheetClose(); (0, eval)(f); }, f);
      await page.waitForTimeout(80);
      if (!(await page.locator('.sheet').count())) fail(sc.name, 'non si apre: ' + f);
    }
    await page.evaluate(() => sheetClose && sheetClose());

    // rete di sicurezza: una pagina in errore non deve bloccare l'app
    await page.evaluate(() => { window.__vs = vStipMedio; vStipMedio = () => { throw new Error('prova'); }; location.hash = '#stipmedio'; });
    await page.waitForTimeout(150);
    if (!(await page.locator('#view', { hasText: 'Questa pagina non si è aperta' }).count())) fail(sc.name, 'pagina in errore: manca il messaggio di sicurezza');
    await page.evaluate(() => { vStipMedio = window.__vs; location.hash = '#registro'; });
    await page.waitForTimeout(150);
    await check('registro dopo una pagina in errore');
    const i = errors.findIndex(e => e.includes('Errore nella pagina stipmedio'));
    if (i >= 0) errors.splice(i, 1);
  }

  if (sc.offline) {
    const shown = await page.evaluate(() => S.D && S.D.movimenti.length);
    if (!shown) fail(sc.name, 'offline: non mostra i dati salvati sul telefono');
  }

  for (const e of errors) fail(sc.name, e);
  await ctx.close();
}

const chromePath = process.env.CHROME_PATH || (fs.existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined);
const browser = await chromium.launch({ executablePath: chromePath, args: ['--no-sandbox'] });
const Y = 2026;
const scenari = [
  { name: `Metà dicembre ${Y}, tema chiaro, tutte le pagine (anni ${Y - 1}–${Y + 1}) + inserimento`, now: `${Y}-12-12T10:00:00`, data: makeFixture(Y), anni: [Y - 1, Y, Y + 1], interact: true },
  { name: `Luglio ${Y}, tema scuro`, now: `${Y}-07-15T10:00:00`, data: makeFixture(Y), mode: 'dark', interact: true },
  { name: `2 gennaio ${Y + 1}: cambio d'anno, riporto automatico, budget da chiudere`, now: `${Y + 1}-01-02T09:00:00`, data: makeFixture(Y, { confermati: 12 }), anni: [Y, Y + 1], chask: false, expectSheet: 'Chiusura di Dicembre' },
  { name: `31 dicembre ${Y} alle 23:59`, now: `${Y}-12-31T23:59:00`, data: makeFixture(Y, { confermati: 12 }) },
  { name: 'Primo avvio: foglio vuoto', now: `${Y}-12-12T10:00:00`, data: { movimenti: [], previsioni: [], stipendi: [], categorie: [], metodi: [], riporti: [] } },
  { name: 'Senza rete: usa la copia sul telefono', now: `${Y}-12-12T10:00:00`, data: {}, cache: makeFixture(Y), offline: true },
];
// facoltativo: prova anche con una copia dei dati veri (file JSON fuori dal repository, mai da committare)
if (process.env.DATI) {
  const vero = () => JSON.parse(fs.readFileSync(process.env.DATI, 'utf8'));
  const oggi = new Date();
  scenari.push({ name: 'Dati veri, oggi', now: oggi.toISOString(), data: vero(), anni: [oggi.getFullYear() - 1, oggi.getFullYear(), oggi.getFullYear() + 1] });
  scenari.push({ name: 'Dati veri, 2 gennaio dell\'anno prossimo', now: `${oggi.getFullYear() + 1}-01-02T09:00:00`, data: vero(), anni: [oggi.getFullYear(), oggi.getFullYear() + 1], chask: false, mode: 'dark' });
}
for (const sc of scenari) await scenario(browser, sc);
await browser.close();
server.close();

if (failures.length) { console.log(`\n${failures.length} problemi trovati.`); process.exit(1); }
console.log('\nTutto a posto: nessun errore.');
