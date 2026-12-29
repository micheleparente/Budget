// Controlla che i file pubblicati siano quelli generati dai sorgenti (nessuno ha dimenticato di copiarli)
// e che il codice non abbia errori di sintassi.
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const R = path.resolve(__dirname, '..');
const err = [];
for (const f of ['app.js', 'liquidita.js', 'cassa.js', 'calc.js', 'export.js', 'sync.js', 'sw.js']) {
  try { execFileSync(process.execPath, ['--check', path.join(R, 'src', f)], { stdio: 'pipe' }); }
  catch (e) { err.push(`src/${f}: errore di sintassi\n${e.stderr}`); }
}
const same = (a, b) => fs.existsSync(path.join(R, a)) && fs.readFileSync(path.join(R, a), 'utf8') === fs.readFileSync(path.join(R, b), 'utf8');
if (!same('index.html', 'src/site/index.html')) err.push('index.html nella radice non corrisponde ai sorgenti: ricompila (cd src && python3 build.py) e copia site/index.html nella radice');
for (const f of ['sw.js', 'manifest.webmanifest', 'manifest-scura.webmanifest'])
  if (!same(f, 'src/' + f)) err.push(`${f} nella radice è diverso da src/${f}: copialo`);
const html = fs.readFileSync(path.join(R, 'index.html'), 'utf8');
for (const m of html.matchAll(/href="([^"#:]+\.(?:png|webmanifest))"/g)) if (!fs.existsSync(path.join(R, m[1]))) err.push('file mancante: ' + m[1]);
const sw = fs.readFileSync(path.join(R, 'sw.js'), 'utf8');
for (const m of sw.matchAll(/'\.\/([^']+)'/g)) if (!fs.existsSync(path.join(R, m[1]))) err.push('sw.js elenca un file che non esiste: ' + m[1]);
if (err.length) { console.error(err.join('\n')); process.exit(1); }
console.log('Build e file pubblicati: ok');
