// Liquidità: quando i soldi escono ed entrano davvero dai conti. Separata dal budget: qui non si cambia nessun calcolo di computeYear.
// Date come testo AAAA-MM-GG. Conti: Fineco, BBVA, Revolut (saldi separati, nessun totale).
const CONTI=['Fineco','BBVA','Revolut'];
const FONTI=['C/C Fineco','Fineco Debit','Fineco Credit','Revolut','BBVA','Contanti','AMEX'];
const CARTA='Fineco Credit',ADD_CARTA=10,CHIUSURA=28; // acquisti fino al 28: addebito il 10 del mese dopo; dal 29: un mese più in là
const c2=n=>String(n).padStart(2,'0');
const isoD=d=>d.getFullYear()+'-'+c2(d.getMonth()+1)+'-'+c2(d.getDate());
const dIso=s=>{const [y,m,g]=String(s).slice(0,10).split('-').map(Number);return new Date(y,m-1,g)};
const okIso=s=>/^\d{4}-\d{2}-\d{2}$/.test(s||'');
const piuGiorni=(iso,n)=>{const d=dIso(iso);d.setDate(d.getDate()+n);return isoD(d)};
const piuMesi=(iso,n)=>{const d=dIso(iso);return isoD(dataAddebito(d.getFullYear()+Math.floor((d.getMonth()+n)/12),((d.getMonth()+n)%12+12)%12+1,d.getDate()))};
// festivi nazionali (Pasqua e Pasquetta calcolate; 4 ottobre dal 2026)
function pasqua(y){const a=y%19,b=Math.floor(y/100),c=y%100,d=Math.floor(b/4),e=b%4,f=Math.floor((b+8)/25),g=Math.floor((b-f+1)/3),h=(19*a+b-d-g+15)%30,i=Math.floor(c/4),k=c%4,l=(32+2*e+2*i-h-k)%7,m=Math.floor((a+11*h+22*l)/451),n=h+l-7*m+114;return y+'-'+c2(Math.floor(n/31))+'-'+c2(n%31+1)}
function festivo(iso){const y=+iso.slice(0,4),mg=iso.slice(5);if(['01-01','01-06','04-25','05-01','06-02','08-15','11-01','12-08','12-25','12-26'].includes(mg)||(mg==='10-04'&&y>=2026))return true;const p=pasqua(y);return iso===p||iso===piuGiorni(p,1)}
function feriale(iso){let d=iso;while([0,6].includes(dIso(d).getDay())||festivo(d))d=piuGiorni(d,1);return d}
// da dove esce: scelta esplicita, altrimenti dedotta dal metodo di pagamento
function fonteDa(esce,metodo){if(FONTI.includes(esce))return esce;const t=String(esce||metodo||'').toLowerCase();
  return t.includes('credit')?CARTA:t.includes('debit')?'Fineco Debit':t.includes('amex')||t.includes('american')?'AMEX':t.includes('contant')?'Contanti':t.includes('revolut')?'Revolut':t.includes('bbva')?'BBVA':'C/C Fineco'}
function contoDi(f){return f==='Contanti'||f==='AMEX'?null:f==='Revolut'||f==='BBVA'?f:'Fineco'}
function addebitoCarta(iso){const d=dIso(iso);return isoD(new Date(d.getFullYear(),d.getMonth()+(d.getDate()>CHIUSURA?2:1),ADD_CARTA))}
// se quell'estratto è già stato confermato, una spesa registrata dopo non può più entrarci: va nel primo ancora aperto
function addebitoLibero(D,iso){let d=addebitoCarta(iso);while(estrattoConfermato(D,d.slice(0,7)))d=piuMesi(d,1);return d}
// piano di uscite: "2027-01-10=56.33|2027-02-10=56.33"; "2027-01-10=tot" = tutto in quella data
function leggiPiano(s){return String(s||'').split('|').map(x=>{const [d,v]=x.split('=');return {data:(d||'').trim(),v:v===undefined||v.trim()==='tot'||v.trim()===''?null:+v}}).filter(x=>okIso(x.data)&&(x.v===null||!isNaN(x.v)))}
function scriviPiano(l){return l&&l.length?l.map(x=>x.data+'='+(x.v==null?'tot':r2(x.v).toFixed(2))).join('|'):null}
// date corrette mese per mese di una previsione: "1=2027-01-11|6=2027-06-28"
function leggiUscite(s){const o={};String(s||'').split('|').forEach(x=>{const [m,d]=x.split('=');if(+m>=1&&+m<=12&&okIso((d||'').trim()))o[+m]=d.trim()});return o}
function scriviUscite(o){const k=Object.keys(o||{}).map(Number).sort((a,b)=>a-b);return k.length?k.map(m=>m+'='+o[m]).join('|'):null}
function dividi(t,n){const c=Math.round(t*100),b=Math.floor(c/n);return Array.from({length:n},(_,i)=>(b+(i<c-b*n?1:0))/100)}

function flussiCassa(D,oggi){
  const out=[],ogg=isoD(oggi),cats=(D.config&&D.config.categorie)||[];
  const simul=id=>{const c=cats.find(x=>x.id===id);return !!c&&c.tipo==='simulazione'};
  // simulazioni (come nel budget, contano): solo da domani in poi, mai nel saldo di oggi né nell'estratto da confermare con la banca
  const add=(f,o)=>{const conto=contoDi(f);if(o.sim){if(o.data<ogg)return;o=Object.assign({},o,{data:o.data===ogg?piuGiorni(ogg,1):o.data,acq:null,prev:true,s:['simulazione',o.s].filter(x=>x&&x!=='prevista').join(' · ')})}if(!conto||!okIso(o.data)||!(Math.abs(o.importo)>0.004))return;out.push(Object.assign({conto,fonte:f},o,{importo:r2(o.importo)}))};
  // movimenti: le quote di una spesa ripartita sono UNA sola uscita
  const visti=new Set();
  (D.movimenti||[]).forEach(x=>{
    const sim=simul(x.categoria);let tot=+x.importo,k='mov:'+x.id;
    if(x.gruppo&&x.tipo==='spesa'){if(visti.has(x.gruppo))return;visti.add(x.gruppo);const q=D.movimenti.filter(y=>y.gruppo===x.gruppo);tot=+x.totale||q.reduce((a,y)=>a+(+y.importo),0);k='grp:'+x.gruppo}
    const f=fonteDa(x.esce,x.metodo),seg=x.tipo==='spesa'?-1:1,data=okIso(x.data)?x.data:x.anno+'-'+c2(x.mese)+'-01';
    const carta=f===CARTA&&x.tipo!=='spot';let p=leggiPiano(x.uscita);const fissa=p.length>0;
    if(!p.length)p=[{data:carta?addebitoLibero(D,data):data,v:null}];
    p.forEach((q,i)=>add(f,{data:q.data,importo:seg*(q.v==null?tot:q.v),t:x.descrizione||'',s:p.length>1?`rata ${i+1} di ${p.length}`:'',k:k+':'+i,tipo:x.tipo,id:x.id,gruppo:x.gruppo||null,idx:i,acq:carta?data:null,fissa,rate:p.length>1,sim}));
  });
  // previsioni non a budget
  const pr=D.previsioni||[];
  [...new Set(pr.map(p=>p.anno))].forEach(anno=>istanze({previsioni:pr},anno,oggi).forEach(i=>{
    const p=i.p;if(leggiPiano(p.cassa).length)return;const f=fonteDa(p.esce,p.metodo);
    let g=isoD(dataAddebito(anno,i.m,p.giorno||31));if(p.feriale)g=feriale(g);
    const man=leggiUscite(p.uscite)[i.m],carta=f===CARTA;
    add(f,{data:man||(carta?addebitoLibero(D,g):g),importo:-i.importo,t:p.descrizione,s:i.stato==='effettivo'?'':'prevista',k:'ist:'+p.id+':'+i.m,tipo:'ist',id:p.id,m:i.m,fissa:!!man,acq:carta?g:null,prev:i.stato!=='effettivo',sim:simul(p.categoria)})}));
  // previsioni con uscite reali diverse dal budget (es. assicurazione: 50 al mese nel budget, due pagamenti veri)
  pr.forEach(p=>{const f=fonteDa(p.esce,p.metodo),l=leggiPiano(p.cassa);l.forEach((q,i)=>{const carta=f===CARTA;add(f,{data:carta?addebitoCarta(q.data):q.data,importo:-(q.v||0),t:p.descrizione,s:l.length>1?`pagamento ${i+1} di ${l.length}`:'',k:'pia:'+p.id+':'+i,tipo:'pia',id:p.id,idx:i,acq:carta?q.data:null,prev:q.data>ogg,sim:simul(p.categoria)})})});
  // budget: la parte non ancora spesa esce a fine mese
  const bud={};pr.filter(p=>p.tipo==='budget'&&!leggiPiano(p.cassa).length).forEach(p=>{for(let m=1;m<=12;m++){const v=p.importi&&p.importi[m-1];if(v==null||budgetChiuso(p,m)||monthState(p.anno,m,oggi)==='chiuso')continue;const k=p.anno+'-'+m+'-'+p.categoria;(bud[k]=bud[k]||{p,m,v:0}).v+=+v}});
  Object.values(bud).forEach(({p,m,v})=>{const reale=(D.movimenti||[]).filter(x=>x.anno===p.anno&&x.mese===m&&x.categoria===p.categoria).reduce((a,x)=>a+(x.tipo==='spesa'?+x.importo:x.tipo==='reso'?-x.importo:0),0);
    const f=fonteDa(p.esce,p.metodo),g=isoD(dataAddebito(p.anno,m,31)),carta=f===CARTA;add(f,{data:carta?addebitoCarta(g):g,importo:-Math.max(0,r2(v-reale)),t:p.descrizione,s:'budget non ancora speso',k:'bud:'+p.id+':'+m,tipo:'bud',id:p.id,m,acq:carta?g:null,prev:true,sim:simul(p.categoria)})});
  // stipendi: data di accredito, altrimenti stima (il 9 del mese dopo; 13ª e 14ª il 18)
  const aa=(D.stipendi||[]).map(x=>x.anno);if(aa.length)for(let a=Math.min(...aa);a<=Math.max(...aa)+1;a++)Object.entries(nettiAnno(D,a)).forEach(([mm,n])=>{const m=+mm,conf=n.stato==='confermato';
    let g=conf&&n.doc&&okIso(n.doc.data)?n.doc.data:null;const vera=!!g;if(!g)g=feriale(m<=12?isoD(new Date(a,m,9)):a+(m===13?'-12-18':'-07-18'));
    if(!conf&&g<=ogg&&g>=piuGiorni(ogg,-45))g=piuGiorni(ogg,1); // atteso ma non ancora confermato: non lo conto come arrivato
    add('C/C Fineco',{data:g,importo:n.netto,t:m<=12?'Stipendio '+['Gennaio','Febbraio','Marzo','Aprile','Maggio','Giugno','Luglio','Agosto','Settembre','Ottobre','Novembre','Dicembre'][m-1]:m===13?'13ª':'14ª',s:conf?(vera?'':'data stimata'):'stima',k:'stip:'+a+':'+m,tipo:'stip',anno:a,m,prev:!conf})});
  // spostamenti tra conti: mai nel budget
  (D.cassa||[]).filter(x=>x.tipo==='spostamento'&&okIso(x.data)).forEach(x=>{const f=fonteDa(x.esce),carta=f===CARTA,p=leggiPiano(x.uscita)[0];const nm=y=>y===CARTA?'Fineco Credit':contoDi(y)||y;
    add(f,{data:p?p.data:carta?addebitoLibero(D,x.data):x.data,importo:-x.importo,t:x.descrizione||'Ricarica '+(contoDi(x.verso)||x.verso),s:'spostamento',k:'spo:'+x.id+':0',tipo:'spo',id:x.id,idx:0,fissa:!!p,acq:carta?x.data:null});
    add(x.verso,{data:x.data,importo:+x.importo,t:x.descrizione||'Ricarica da '+nm(f),s:'spostamento',k:'spo:'+x.id+':1',tipo:'spo',id:x.id,idx:1})});
  // movimenti solo sul conto (importo e descrizione): mai nel budget
  (D.cassa||[]).filter(x=>x.tipo==='giro').forEach(x=>add(x.esce,{data:x.data,importo:(x.verso==='entrata'?1:-1)*x.importo,t:x.descrizione||'Movimento',s:'solo sul conto',k:'giro:'+x.id,tipo:'giro',id:x.id,dopo:x.uscita==='dopo'}));
  // estratti confermati con un importo diverso dalla somma delle spese registrate
  (D.cassa||[]).filter(x=>x.tipo==='estratto'&&x.importo>0&&okIso(x.data)).forEach(x=>{const s=-out.filter(o=>o.acq&&o.data.slice(0,7)===x.data.slice(0,7)).reduce((a,o)=>a+o.importo,0);const d=r2(s-x.importo);if(Math.abs(d)>0.004)add(CARTA,{data:x.data,importo:d,t:'Differenza con la banca',s:'estratto confermato',k:'adj:'+x.id+':0',tipo:'adj',id:x.id,acq:x.data})});
  return out.sort((a,b)=>a.data.localeCompare(b.data));
}
// saldo a fine giornata: ultimo saldo inserito + movimenti successivi. null = nessun saldo inserito fino a quel giorno
function saldoBase(D,conto,iso){return (D.cassa||[]).filter(x=>x.tipo==='saldo'&&x.esce===conto&&okIso(x.data)&&x.data<=iso).sort((a,b)=>b.data.localeCompare(a.data))[0]||null}
function saldoAl(D,F,conto,iso){const b=saldoBase(D,conto,iso);return b?r2(F.filter(o=>o.conto===conto&&(o.data>b.data||(o.dopo&&o.data===b.data))&&o.data<=iso).reduce((a,o)=>a+o.importo,+b.importo)):null}
// giorno e saldo più basso tra due date comprese (il primo giorno, se più giorni hanno lo stesso saldo)
function puntoBasso(D,F,conto,da,a){let b=null;const base=(D.cassa||[]).filter(x=>x.tipo==='saldo'&&x.esce===conto).map(x=>x.data);
  [...new Set([da,...base,...F.filter(o=>o.conto===conto).map(o=>o.data)])].filter(d=>d>=da&&d<=a).sort().forEach(d=>{const v=saldoAl(D,F,conto,d);if(v!=null&&(!b||v<b.v-0.004))b={v,data:d}});return b}
// acquisti e ricariche con la carta già fatti ma non ancora addebitati
function cartaAl(F,iso){return r2(-F.filter(o=>o.acq&&o.tipo!=='adj'&&o.acq<=iso&&o.data>iso).reduce((a,o)=>a+o.importo,0))}
function estrattoDi(F,am){return F.filter(o=>o.acq&&o.tipo!=='adj'&&o.data.slice(0,7)===am).sort((a,b)=>a.acq.localeCompare(b.acq))}
function estrattoConfermato(D,am){return (D.cassa||[]).find(x=>x.tipo==='estratto'&&(x.data||'').slice(0,7)===am)||null}
// spese vicine alla chiusura finite nell'estratto prima o dopo: quelle che più facilmente la banca ha contato altrove
function estrattoVicini(F,am){const add=am+'-'+c2(ADD_CARTA),fine=piuMesi(am+'-'+CHIUSURA,-1),ini=piuMesi(am+'-'+CHIUSURA,-2);const pr=piuMesi(add,-1).slice(0,7),su=piuMesi(add,1).slice(0,7);
  return F.filter(o=>o.acq&&!['adj','bud'].includes(o.tipo)&&((o.data.slice(0,7)===pr&&o.acq>=piuGiorni(ini,-7))||(o.data.slice(0,7)===su&&o.acq>=ini&&o.acq<=piuGiorni(fine,7)))).sort((a,b)=>a.acq.localeCompare(b.acq))}
// addebiti possibili per una spesa con la carta: mai prima del 10 del mese dopo l'acquisto. Le rate possono spostarsi di un mese.
function opzioniAddebito(D,o){const uno=piuMesi(o.acq.slice(0,7)+'-'+c2(ADD_CARTA),1),ora=o.data.slice(0,8)+c2(ADD_CARTA);
  const l=o.rate?[piuMesi(ora,-1),ora,piuMesi(ora,1)]:[uno,piuMesi(uno,1),ora];
  return [...new Set(l)].filter(d=>d>=uno&&(d===ora||!estrattoConfermato(D,d.slice(0,7)))).sort()}
// "In forse": alla banca conta la data di registrazione, che arriva qualche giorno dopo l'acquisto. Le spese con la carta dal 25 a fine mese
// possono quindi finire nell'estratto del mese o in quello dopo. Restano in forse finché quell'estratto non è confermato (o passato) o finché non lo dice Michele.
const FORSE_DA=25; // scelto da Michele (29/12/2026): non cambiarlo senza chiederglielo
function inForse(D,o,oggi){if(!o.acq||o.fissa||['adj','bud'].includes(o.tipo)||+o.acq.slice(8)<FORSE_DA)return null;
  const uno=piuMesi(o.acq.slice(0,7)+'-'+c2(ADD_CARTA),1),due=piuMesi(uno,1);const ogg=isoD(oggi);if(estrattoConfermato(D,uno.slice(0,7))||uno.slice(0,7)<ogg.slice(0,7))return null;
  if(uno<=ogg&&!(D.cassa||[]).some(x=>x.tipo==='saldo'&&x.esce==='Fineco'&&x.data<uno))return null; // addebito già passato prima della partenza: non c'è nulla da confermare
  return {uno,due}}
// addebito minimo e massimo di un estratto, tenendo conto delle spese in forse
function estrattoForbice(D,F,am,oggi){let min=0,max=0,n=0;F.forEach(o=>{const f=inForse(D,o,oggi);const dentro=o.acq&&o.tipo!=='adj'&&o.data.slice(0,7)===am;
    if(f&&(dentro||f.uno.slice(0,7)===am||f.due.slice(0,7)===am)){n++;min+=Math.min(0,-o.importo);max+=Math.max(0,-o.importo)}else if(dentro){min-=o.importo;max-=o.importo}});return {min:r2(min),max:r2(max),n}}
function cartaDaConfermare(D,F,oggi){const o=isoD(oggi),am=o.slice(0,7);if(o<am+'-'+c2(ADD_CARTA)||estrattoConfermato(D,am))return null;const b=saldoBase(D,'Fineco',o),prima=(D.cassa||[]).filter(x=>x.tipo==='saldo'&&x.esce==='Fineco').some(x=>x.data<am+'-'+c2(ADD_CARTA));if(!b||!prima)return null;
  const l=estrattoDi(F,am);return l.length?{am,tot:r2(-l.reduce((a,x)=>a+x.importo,0))}:null}
if(typeof module!=='undefined')module.exports={feriale,festivo,addebitoCarta,leggiPiano,scriviPiano,leggiUscite,scriviUscite,flussiCassa,saldoAl,puntoBasso,cartaAl,estrattoDi,estrattoVicini,opzioniAddebito,cartaDaConfermare,dividi,fonteDa,contoDi,piuMesi,piuGiorni};
