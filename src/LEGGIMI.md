# Sorgenti dell'app Budget

`index.html` nella cartella principale è generato da questi file:

    cd src && mkdir -p site && python3 build.py && cp site/index.html ../index.html && cp sw.js ../sw.js

Modifica sempre i sorgenti qui, poi ricompila. Cambia VERSIONE in sw.js a ogni rilascio.

## Controlli automatici (dal v81)
Prima di ogni push esegui dalla radice: `npm install` (una volta) e `npm test`.
Controlla: build allineata ai file pubblicati, sintassi, regole di calcolo (tests/calc.test.js)
e una prova completa in un iPhone simulato con dati finti (tests/smoke.mjs: tutte le pagine,
tutti i mesi, tema chiaro/scuro, cambio d'anno, offline, inserimento di un'uscita).
GitHub ripete gli stessi controlli a ogni push (.github/workflows/controlli.yml) e pubblica il sito
solo se passano. Con `DATI=/percorso/dati.json node tests/smoke.mjs` si prova anche su una copia
dei dati veri: quel file non va MAI messo nel repository (è pubblico).
Se aggiungi una pagina o una regola, aggiungi il test corrispondente.

- `cassa.js` = calcoli della liquidità (dal v83), separati dal budget; `liquidita.js` = pagine e fogli della liquidità, "Esce da" nei moduli. Test in `tests/cassa.test.js`.
