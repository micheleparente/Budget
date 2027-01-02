
// ---------- LIQUIDITÀ (dal v83): saldi veri dei conti, separati dal budget. Calcoli in cassa.js ----------
const LQ=()=>S.liq||(S.liq={conto:'Fineco',iso:isoToday()});
const flussi=()=>flussiCassa(S.D,today());
const dataLunga=iso=>['Domenica','Lunedì','Martedì','Mercoledì','Giovedì','Venerdì','Sabato'][dIso(iso).getDay()]+' '+(+iso.slice(8))+' '+MESI[+iso.slice(5,7)-1]+(+iso.slice(0,4)!==today().getFullYear()?' '+iso.slice(0,4):'');
const giornoMese=iso=>(+iso.slice(8))+' '+MESI[+iso.slice(5,7)-1]+(+iso.slice(0,4)!==today().getFullYear()?' '+iso.slice(0,4):'');
const amNome=am=>MESI[+am.slice(5,7)-1]+' '+am.slice(0,4);
const EYE_=()=>S.priv?'<path d="M3 3l18 18"/><path d="M10.6 5.1A10.7 10.7 0 0 1 12 5c6.4 0 10 7 10 7a17.6 17.6 0 0 1-3.2 4.1M6.6 6.6C3.8 8.4 2 12 2 12s3.6 7 10 7a9.9 9.9 0 0 0 5.4-1.6"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>':'<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>';
function lqHd(titolo,back){return `<div class="hh"><a class="icon-btn" href="#${back}" aria-label="Indietro" style="color:inherit">${ICON.prev}</a><h1 class="lq-h1">${titolo}</h1><button class="icon-btn" data-act="priv" aria-pressed="${S.priv}" aria-label="${S.priv?'Mostra gli importi':'Nascondi gli importi'}"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${EYE_()}</svg></button></div>`}

// Home: riga "Liquidità Fineco" e avviso per l'estratto della carta
// segue il mese scelto in alto: mese in corso = saldo di oggi e fine mese; mesi futuri = fine mese con entrate e uscite
function lqHomeRow(row){const F=flussi(),o=isoToday(),am=S.anno+'-'+pad(S.mese),fine=isoD(dataAddebito(S.anno,S.mese,31)),qui=am===o.slice(0,7),nome=MESI[S.mese-1],vf=saldoAl(S.D,F,'Fineco',fine);
  let v,sub;
  if(!S.D.cassa.some(x=>x.tipo==='saldo'&&x.esce==='Fineco')){v=null;sub='Tocca per inserire i saldi di partenza'}
  else if(qui){v=saldoAl(S.D,F,'Fineco',o);sub=`Oggi · a fine ${nome} ${eur(vf)}`}
  else if(vf==null){v=null;sub=`Fine ${nome} · nessun saldo inserito`}
  else if(fine<o){v=vf;sub=`Fine ${nome}`}
  else{v=vf;const l=F.filter(x=>x.conto==='Fineco'&&x.data.slice(0,7)===am),som=f=>r2(l.filter(f).reduce((a,x)=>a+x.importo,0));sub=`Fine ${nome} · ${sgn(som(x=>x.importo>0))} ${sgn(som(x=>x.importo<0))}`}
  return row('Liquidità Fineco',sub,v==null?'—':eur(v),v!=null&&v<0?'neg':'','#liquidita').replace('href="#liquidita"',`href="#liquidita" data-act="lqapri" data-k="${qui?o:fine}"`)}
function lqAvviso(){const c=cartaDaConfermare(S.D,flussi(),today());return c?`<button class="dc-badge hh-badge" data-act="lqcarta" data-k="${c.am}">Fineco Credit da confermare · ${eur(c.tot)}</button>`:''}

function vLiquidita(){
  const L=LQ(),F=flussi(),ogg=isoToday(),am=L.iso.slice(0,7),y=+am.slice(0,4),m=+am.slice(5),dim=new Date(y,m,0).getDate(),off=(new Date(y,m-1,1).getDay()+6)%7;
  const mie=F.filter(o=>o.conto===L.conto),s=saldoAl(S.D,F,L.conto,L.iso),basi=(S.D.cassa||[]).filter(x=>x.tipo==='saldo'&&x.esce===L.conto),prima=basi.map(x=>x.data).sort()[0]||null;
  const gg=[...Array(dim).keys()].map(i=>{const n=i+1,iso=am+'-'+pad(n),l=mie.filter(o=>o.data===iso),t=r2(l.reduce((a,o)=>a+o.importo,0)),on=iso===L.iso;
    return `<button class="lq-d ${iso===ogg?'oggi':''}" data-act="lqday" data-k="${iso}" aria-pressed="${on}" aria-label="${n} ${MESI[m-1]}${l.length?', movimenti '+sgn(t):''}">${n}<span class="num ${t>0?'pos':t<0?'neg':''}">${l.length?(PRIV()?'•':(t>0?'+':t<0?'−':'')+Math.max(1,Math.round(Math.abs(t))).toLocaleString('it-IT')):'&nbsp;'}</span></button>`}).join('');
  // elenco del giorno: gli acquisti con la carta escono in un addebito unico
  const day=mie.filter(o=>o.data===L.iso),carta=day.filter(o=>o.acq),altri=day.filter(o=>!o.acq);
  const righe=altri.map(o=>`<button class="item ${o.prev?'is-prev':''}" data-act="lqflusso" data-k="${esc(o.k)}"><span class="grow"><span class="t">${esc(o.t)}</span><span class="s">${esc([o.fonte==='C/C Fineco'&&o.importo>0?'':o.fonte,o.s].filter(Boolean).join(' · '))}</span></span><span class="amt num ${o.importo>0?'pos':''}">${sgn(o.importo)}</span></button>`);
  if(carta.length){const c=estrattoConfermato(S.D,am),n=carta.filter(o=>o.tipo!=='adj').length,fb=c?{n:0}:estrattoForbice(S.D,F,am,today());righe.push(`<button class="item ${c?'':'is-prev'}" data-act="lqcarta" data-k="${am}"><span class="grow"><span class="t">Fineco Credit</span><span class="s">${n} ${n===1?'voce':'voci'} · ${c?'confermato':'da confermare'}${fb.n?` · in forse: da ${eur(fb.min)} a ${eur(fb.max)}`:''}</span></span><span class="amt num">${sgn(r2(carta.reduce((a,o)=>a+o.importo,0)))}</span></button>`)}
  const saldi=basi.filter(x=>x.data===L.iso).map(x=>`<div class="item"><span class="grow"><span class="t">Saldo inserito da te</span><span class="s">a fine giornata</span></span><span class="amt num">${eur(+x.importo)}</span></div>`);
  // punto più basso del mese che si sta guardando (nel mese in corso: da oggi in poi, così serve per regolarsi)
  const inizio=am+'-01',fineM=am+'-'+pad(dim),qui=am===ogg.slice(0,7),b=puntoBasso(S.D,F,L.conto,qui?ogg:inizio,fineM);
  const low=b?`<section class="card tight"><div class="list"><button class="item" data-act="lqday" data-k="${b.data}"><span class="grow"><span class="t">Punto più basso di ${MESI[m-1]}</span><span class="s">${b.data===ogg?'Oggi':dataLunga(b.data)}${qui?' · da oggi in poi':''}</span></span><span class="amt num ${b.v<0?'neg':''}">${eur(b.v)}</span></button></div></section>`:'';
  const sotto=s==null?(prima?`Il primo saldo inserito è del ${giornoMese(prima)}`:'Manca il saldo di partenza'):L.conto==='Fineco'?'Tolta la Fineco Credit: '+eur(r2(s-cartaAl(F,L.iso))):'Saldo del conto '+L.conto;
  const av=cartaDaConfermare(S.D,F,today());
  return lqHd('Liquidità','home')+syncBanner()+
   `<div class="seg" role="group" aria-label="Conto">${CONTI.map(c=>`<button data-act="lqconto" data-k="${c}" aria-pressed="${c===L.conto}">${c}</button>`).join('')}</div>`+
   (av?`<button class="banner warn" data-act="lqcarta" data-k="${av.am}"><span><strong>Fineco Credit da confermare</strong> · addebito del ${ADD_CARTA} ${MESI[+av.am.slice(5)-1]}, ${eur(av.tot)}</span>${ICON.chev}</button>`:'')+
   `<div class="lq-top"><span class="lbl">${L.iso===ogg?'Oggi, ':''}${dataLunga(L.iso)}${L.iso>ogg?' · previsione':''}</span><span class="big num ${s!=null&&s<0?'neg':''}">${s==null?'—':eur(s)}</span><span class="lbl num">${sotto}</span>${basi.length?`<button class="pill-btn soft lq-agg" data-act="lqgiro">Aggiungi movimento</button>`:''}</div>`+
   (basi.length?'':`<section class="card"><h2>Da dove partiamo</h2><p class="note">Apri l'app di ${L.conto} e scrivi il saldo che vedi. Da quel giorno in poi l'app calcola tutto da sola.</p><button class="pill-btn" data-act="lqsaldi" style="justify-content:center">Inserisci i saldi</button></section>`)+
   low+
   `<section class="card lq-cal"><div class="row-head"><button class="ghost" data-act="lqmese" data-k="-1" aria-label="Mese precedente">${ICON.prev}</button><h2>${MESI[m-1]} ${y}</h2><button class="ghost" data-act="lqmese" data-k="1" aria-label="Mese successivo">${ICON.next}</button></div><div class="lq-g lq-w" aria-hidden="true">${['Lu','Ma','Me','Gi','Ve','Sa','Do'].map(x=>`<span>${x}</span>`).join('')}</div><div class="lq-g">${'<span></span>'.repeat(off)}${gg}</div>${L.iso!==ogg?'<button class="link lq-oggi" data-act="lqoggi">Torna a oggi</button>':''}</section>`+
   `<section class="card tight"><div class="list">${saldi.join('')+righe.join('')||'<p class="empty" style="padding:18px 8px">Nessun movimento in questo giorno</p>'}</div></section>`+
   `<div class="lq-act"><button class="pill-btn soft" data-act="lqspost">Spostamento</button><button class="pill-btn soft" data-act="lqcarta">Estratto conto</button><button class="pill-btn soft" data-act="lqsaldi">Saldi</button></div>`;
}

// ---------- estratto conto Fineco Credit ----------
function estAm(){const o=isoToday(),am=o.slice(0,7);if(+o.slice(8)<=ADD_CARTA||cartaDaConfermare(S.D,flussi(),today()))return am;return piuMesi(am+'-10',1).slice(0,7)}
function apriEstratto(am){S.est={am:am||estAm(),b:''};if(S.view==='estratto')render();else location.hash='#estratto'}
// dentro = spese di questo addebito; dubbie = in un altro addebito ma potrebbero essere finite in questo
function estCalc(){const E=S.est||(S.est={am:estAm(),b:''}),F=flussi(),add=E.am+'-'+pad(ADD_CARTA),c=estrattoConfermato(S.D,E.am),dentro=estrattoDi(F,E.am);
  const dubbie=c?[]:estrattoVicini(F,E.am).filter(o=>!o.rate&&opzioniAddebito(S.D,o).includes(add)&&(inForse(S.D,o,today())||(add<=isoToday()&&o.data>add)));
  return {E,F,c,add,dentro,dubbie,tot:r2(-dentro.reduce((a,o)=>a+o.importo,0))}}
function estMsg(){const {E,tot}=estCalc(),b=num(E.b);if(!E.b.trim()||isNaN(b))return '<span class="muted">Scrivi l\'importo della banca per controllare</span>';const d=r2(b-tot);return Math.abs(d)<0.005?'<span class="pos">Coincide con la banca</span>':`<span class="neg">${d>0?'Mancano '+eur(d)+': c\'è una spesa in più nell\'estratto':'Ci sono '+eur(-d)+' di troppo: una spesa è finita nell\'altro estratto'}</span>`}
function vEstratto(){
  const {E,F,c,add,dentro,dubbie,tot}=estCalc(),fut=add>isoToday(),forb=c?{n:0}:estrattoForbice(S.D,F,E.am,today());
  const riga=(o,on)=>{const mob=o.tipo!=='bud'&&o.tipo!=='pia'&&!c,fo=!c&&inForse(S.D,o,today());return `<button class="item lq-ck ${on?'':'off'}" ${mob?`data-act="estsel" data-k="${esc(o.k)}"`:'disabled'}><span class="ck" aria-hidden="true">${on?'<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>':''}</span><span class="grow"><span class="t">${esc(o.t)}</span><span class="s">${giornoMese(o.acq)}${o.s?' · '+esc(o.s):''}${on?'':' · ora addebito '+giornoMese(o.data)}${fo?' <span class="chip warn">IN FORSE</span>':''}</span></span><span class="amt num ${o.importo>0?'pos':''}">${o.importo>0?'+':''}${eur(Math.abs(o.importo))}</span></button>`};
  return lqHd('Fineco Credit','liquidita')+
   `<section class="card lq-cal"><div class="row-head"><button class="ghost" data-act="estmese" data-k="-1" aria-label="Addebito precedente">${ICON.prev}</button><h2>Addebito del ${ADD_CARTA} ${amNome(E.am)}</h2><button class="ghost" data-act="estmese" data-k="1" aria-label="Addebito successivo">${ICON.next}</button></div><div class="lq-top"><span class="big num">${eur(c&&c.importo>0?+c.importo:tot)}</span><span class="chip ${c?'ok':'warn'}">${c?'CONFERMATO':'DA CONFERMARE'}</span>${forb.n?`<span class="lbl num" style="margin-top:6px">In forse: da ${eur(forb.min)} a ${eur(forb.max)}</span>`:''}</div>${c&&c.importo>0&&Math.abs(c.importo-tot)>0.004?`<p class="note" style="text-align:center">Le spese segnate fanno ${eur(tot)}: dal conto esce l'importo della banca.</p>`:''}</section>`+
   (c||fut?'':`<div class="field"><label for="est-b">Importo addebitato dalla banca (€)</label><input id="est-b" class="num" inputmode="decimal" placeholder="Es. ${NF.format(tot)}" data-input="estb" value="${esc(E.b)}"></div><p class="note" id="est-msg" style="font-weight:700">${estMsg()}</p>`)+
   `<section class="card tight"><div class="list">${dentro.map(o=>riga(o,true)).join('')||'<p class="empty">Nessun acquisto in questo addebito</p>'}</div></section>`+
   (dubbie.length?`<p class="sec-title">Potrebbero essere in questo addebito</p><section class="card tight"><div class="list">${dubbie.map(o=>riga(o,false)).join('')}</div></section>`:'')+
   (c?'<p class="note">Addebito confermato: per correggere qualcosa tocca "Riapri".</p>':`<p class="note">Tocca una spesa per scegliere in quale addebito esce. Il budget resta com'è.${forb.n?' Quelle in forse sono state fatte dal '+FORSE_DA+' in poi: la banca le conta nell\'estratto del giorno in cui le registra.':''}</p>`)+
   (c?'<div class="actions"><button class="pill-btn soft" data-act="estannulla">Riapri</button></div>':fut?`<p class="note">Potrai confermarlo dal ${giornoMese(add)}.</p>`:'<div class="actions"><button class="pill-btn" data-act="estok">Conferma l\'addebito</button></div>');
}
// sposta l'uscita di un flusso in un'altra data (solo cassa)
async function spostaUscita(o,data){
  if(o.tipo==='ist'){const p=S.D.previsioni.find(x=>x.id===o.id);if(!p)return;const u=leggiUscite(p.uscite);if(data)u[o.m]=data;else delete u[o.m];const nd=clean(p);nd.uscite=scriviUscite(u);await put('previsioni/'+p.id,nd);return}
  if(o.tipo==='pia'){const p=S.D.previsioni.find(x=>x.id===o.id);if(!p||!data)return;const l=leggiPiano(p.cassa);l[o.idx].data=data;const nd=clean(p);nd.cassa=scriviPiano(l);await put('previsioni/'+p.id,nd);return}
  const lista=o.tipo==='spo'?S.D.cassa.filter(x=>x.id===o.id):o.gruppo?S.D.movimenti.filter(x=>x.gruppo===o.gruppo):S.D.movimenti.filter(x=>x.id===o.id);if(!lista.length)return;
  const l=leggiPiano(lista[0].uscita);let nuovo;
  if(l.length>1){if(!data)return;l[o.idx].data=data;nuovo=scriviPiano(l)}else nuovo=data?data+'=tot':null;
  for(const x of lista){const nd=clean(x);nd.uscita=nuovo;await put('movimenti/'+x.id,nd)}
}
// in quale addebito esce una spesa con la carta: lo sceglie sempre Michele, solo tra quelli possibili
function sheetAddebito(k){const o=flussi().find(x=>x.k===k);if(!o||!o.acq)return;const fo=inForse(S.D,o,today()),op=opzioniAddebito(S.D,o),ora=o.data.slice(0,8)+pad(ADD_CARTA),ogg=isoToday();
  openSheet(o.t,`<p style="margin:0">${giornoMese(o.acq)}${o.s?' · '+esc(o.s):''} · <strong class="num">${eur(Math.abs(o.importo))}</strong>${fo?' <span class="chip warn">IN FORSE</span>':''}</p><p class="note">In quale addebito esce? Nell'app Fineco lo vedi dall'estratto conto che contiene il movimento.</p><div class="choice">${op.map(d=>`<button class="pill-btn ${d===ora?'':'soft'}" data-r="${d}">${giornoMese(d)}${d===ora?(fo?' · previsto':' · ora è qui'):''}${d<ogg?' · già passato':''}</button>`).join('')}${fo?'<button class="link" data-r="0" style="align-self:center">Non ancora contabilizzata</button>':''}</div><p class="note">Resta nel Registro e nel budget: cambia solo il giorno in cui esce dal conto.</p>`,(el,close)=>{
  el.querySelectorAll('[data-r]').forEach(b=>b.onclick=async()=>{const d=b.dataset.r;close();if(d==='0'||(d===ora&&!fo))return;await batch(()=>spostaUscita(o,d));toast(`${o.t}: esce il ${giornoMese(d)}`)})},{compact:true})}
async function estSalva(){const {E,add,dentro,tot}=estCalc(),b=num(E.b),ha=!!E.b.trim()&&!isNaN(b)&&b>0;if(add>isoToday())return;
  if(ha&&Math.abs(b-tot)>0.004&&!await confirmBox('Gli importi non coincidono',`Le spese segnate fanno ${eur(tot)}, la banca dice ${eur(b)}. Se confermi, dal conto esce l'importo della banca, ma prima conviene cercare la spesa che manca o che è di troppo. Confermo lo stesso?`,'Conferma'))return;
  // le spese di questo addebito vengono fissate: quelle registrate più tardi andranno nel prossimo, senza sparire
  await batch(async()=>{for(const o of dentro)if(!o.fissa&&['mov','ist','spo'].includes(o.tipo==='spesa'||o.tipo==='reso'?'mov':o.tipo))await spostaUscita(o,add);
    await put('movimenti/estratto-'+E.am,{anno:+E.am.slice(0,4),mese:+E.am.slice(5),data:add,tipo:'estratto',categoria:null,descrizione:'Estratto Fineco Credit',importo:r2(ha?b:tot),metodo:null,esce:CARTA})});
  S.est={am:E.am,b:''};render();toast(`Addebito di ${amNome(E.am)} confermato: ${eur(ha?b:tot)}`);
}

// ---------- fogli ----------
function sheetFlusso(k){const o=flussi().find(x=>x.k===k);if(!o)return;
  if(o.tipo==='stip'){S.anno=o.anno;render();sheetStip(o.m);return}
  if(o.tipo==='bud'){sheetPrev(o.id);return}
  if(o.tipo==='spo'){sheetSposta(o.id);return}
  if(o.tipo==='giro'){sheetGiro(o.id);return}
  const ist=o.tipo==='ist',p=ist||o.tipo==='pia'?S.D.previsioni.find(x=>x.id===o.id):null;
  openSheet(o.t,`<form id="f-fl" novalidate style="display:flex;flex-direction:column;gap:14px"><p class="note">${o.importo<0?'Esce da':'Entra su'} ${esc(o.fonte)} · <strong class="num">${eur(Math.abs(o.importo))}</strong>${o.s?' · '+esc(o.s):''}</p>
   ${ist?`<div class="seg" role="group" aria-label="Cosa correggere"><button type="button" data-q="una">Solo questa volta</button><button type="button" data-q="sempre">Ogni mese</button></div>`:''}
   <div class="field k-una"><label for="fl-d">${o.importo<0?'Esce il':'Entra il'}</label><input id="fl-d" type="date" value="${o.data}"></div>
   ${ist?`<div class="k-sempre" style="display:flex;flex-direction:column;gap:14px"><div class="field"><label for="fl-g">Giorno di addebito</label><input id="fl-g" inputmode="numeric" value="${p.giorno||''}" placeholder="es. 25"></div>${ferSwitch('fl-f',p.feriale)}</div>`:''}
   <p class="note">Cambia la liquidità, non il mese in cui la spesa conta nel budget.</p>
   <div class="actions"><button class="pill-btn soft" type="button" id="fl-apri">${p?'Apri la previsione':'Apri il movimento'}</button><button class="pill-btn" type="submit">Salva</button></div></form>`,(el,close)=>{
    const $=q=>el.querySelector(q);let q='una';const sy=()=>{el.querySelectorAll('[data-q]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.q===q));$('.k-una').hidden=q!=='una';if(ist)$('.k-sempre').hidden=q!=='sempre'};sy();
    el.querySelectorAll('[data-q]').forEach(b=>b.onclick=()=>{q=b.dataset.q;sy()});if(ist)swClick($('#fl-f'));
    $('#fl-apri').onclick=()=>{close();if(p)sheetPrev(p.id);else sheetMov(o.id)};
    $('#f-fl').onsubmit=async e=>{e.preventDefault();
      if(q==='sempre'){const g=parseInt($('#fl-g').value,10);if(!(g>=1&&g<=31)){toast('Scrivi un giorno da 1 a 31');return}const fer=swOn($('#fl-f'));
        await batch(async()=>{for(const x of serieRighe(p).filter(x=>x.anno>=p.anno)){const nd=clean(x);nd.giorno=g;nd.feriale=fer;if(x.id===p.id){const u=leggiUscite(x.uscite);delete u[o.m];nd.uscite=scriviUscite(u)}await put('previsioni/'+x.id,nd)}});close();toast(`${o.t}: ogni mese il ${g}${fer?', o il primo giorno lavorativo dopo':''}`);return}
      const d=$('#fl-d').value;if(!okIso(d)){toast('Scegli una data');return}await spostaUscita(o,d);close();toast(`${o.t}: ${o.importo<0?'esce':'entra'} il ${giornoMese(d)}`)};
  },{compact:true});
}
const ferSwitch=(id,on)=>`<div class="field"><button type="button" class="switch" id="${id}" role="switch" aria-checked="${on?'true':'false'}"><span class="sw-t"><strong>Weekend e festivi: giorno lavorativo dopo</strong><span class="small muted">Se il giorno di addebito cade di sabato, domenica o in un festivo, esce il primo giorno lavorativo successivo.</span></span><span class="sw-k" aria-hidden="true"></span></button></div>`;
const swOn=b=>b.getAttribute('aria-checked')==='true',swClick=b=>b.onclick=()=>b.setAttribute('aria-checked',!swOn(b));

function sheetSposta(id){const s=id?S.D.cassa.find(x=>x.id===id):null;let da=s?fonteDa(s.esce):'Fineco Debit',a=s?s.verso:'Revolut';
  const DA=['Fineco Debit',CARTA,'Revolut','BBVA'],A=['Fineco','Revolut','BBVA','Contanti'];const cb=(cats().find(c=>c.id==='banca')||cats().find(c=>/banca/i.test(c.nome))||{}).id;
  openSheet(s?'Modifica spostamento':'Spostamento',`<form id="f-sp" novalidate style="display:flex;flex-direction:column;gap:14px">
   <div class="field"><label for="sp-i">Importo (€)</label><input id="sp-i" class="big num" inputmode="decimal" autocomplete="off" placeholder="0,00" value="${s?inp(s.importo):''}" ${s?'':'data-autofocus'}></div>
   <div class="field"><label>Da</label><div class="catpick" role="group" aria-label="Da">${DA.map(x=>`<button type="button" data-da="${x}">${x}</button>`).join('')}</div></div>
   <div class="field"><label>A</label><div class="catpick" role="group" aria-label="A">${A.map(x=>`<button type="button" data-a="${x}">${x}</button>`).join('')}</div></div>
   <div class="two"><div class="field"><label for="sp-d">Data</label><input id="sp-d" type="date" value="${s?s.data:isoToday()}"></div>${s?'':`<div class="field"><label for="sp-c">Commissione (€)</label><input id="sp-c" class="num" inputmode="decimal" placeholder="0,00"></div>`}</div>
   <p class="note" id="sp-n"></p>
   <div class="actions">${s?'<button class="pill-btn danger" type="button" id="sp-del">Elimina</button>':''}<button class="pill-btn" type="submit">Salva</button></div></form>`,(el,close)=>{
    const $=q=>el.querySelector(q);const sy=()=>{el.querySelectorAll('[data-da]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.da===da));el.querySelectorAll('[data-a]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.a===a));
      const d=$('#sp-d').value;$('#sp-n').textContent=!okIso(d)?'Scegli una data.':contoDi(da)===a&&da!==CARTA?'Scegli due conti diversi.':`${contoDi(da)} scende il ${giornoMese(da===CARTA?addebitoLibero(S.D,d):d)}${a==='Contanti'?'. I contanti non sono un conto: spariscono dai saldi.':`, ${a} sale il ${giornoMese(d)}.`} Il budget non cambia.`};sy();
    el.querySelectorAll('[data-da]').forEach(b=>b.onclick=()=>{da=b.dataset.da;sy()});el.querySelectorAll('[data-a]').forEach(b=>b.onclick=()=>{a=b.dataset.a;sy()});$('#sp-d').onchange=sy;
    $('#f-sp').onsubmit=async e=>{e.preventDefault();const v=num($('#sp-i').value),d=$('#sp-d').value,c=$('#sp-c')?num($('#sp-c').value):NaN;
      if(!(v>0)){toast('Scrivi un importo maggiore di zero');return}if(!okIso(d)){toast('Scegli una data');return}if(contoDi(da)===a&&da!==CARTA){toast('Scegli due conti diversi');return}
      if(c>0&&!cb){toast('Crea prima la categoria Banca per la commissione');return}
      await batch(async()=>{await salvaSposta(id,{importo:v,da,a,data:d,uscita:s&&s.data===d&&fonteDa(s.esce)===da?s.uscita:null});
        if(c>0)await put('movimenti/'+newId(),{anno:+d.slice(0,4),mese:+d.slice(5,7),data:d,tipo:'spesa',categoria:cb,descrizione:'Commissione ricarica '+a,importo:r2(c),metodo:da,esce:da})});
      close();toast(`Spostati ${eur(v)} da ${contoDi(da)} a ${a}`)};
    if(s)$('#sp-del').onclick=async()=>{close();if(await confirmBox('Elimina spostamento',`Eliminare lo spostamento da ${eur(+s.importo)}?`,'Elimina',true)){await del('movimenti/'+s.id);toast('Spostamento eliminato')}};
  });
}
async function salvaSposta(id,{importo,da,a,data,uscita}){await put('movimenti/'+(id||newId()),{anno:+data.slice(0,4),mese:+data.slice(5,7),data,tipo:'spostamento',categoria:null,descrizione:'',importo:r2(importo),metodo:null,esce:da,verso:a,uscita:uscita||null})}

// salva i saldi veri: solo righe "saldo", mai una spesa (il budget non cambia)
// un saldo riscritto comprende tutto ciò che è già registrato quel giorno
async function salvaSaldi(d,L){await batch(async()=>{for(const [c,v] of L){for(const x of S.D.cassa.filter(x=>x.tipo==='giro'&&x.esce===c&&x.data===d&&x.uscita==='dopo')){const nd=clean(x);nd.uscita=null;await put('movimenti/'+x.id,nd)}
  await put('movimenti/saldo-'+c.toLowerCase()+'-'+d,{anno:+d.slice(0,4),mese:+d.slice(5,7),data:d,tipo:'saldo',categoria:null,descrizione:'Saldo '+c,importo:r2(v),metodo:null,esce:c})}})}
// movimento solo sul conto (v95, richiesta di Michele del 2/1/2027): importo e descrizione, scala il conto e non entra mai in Registro e budget.
// riga del foglio: tipo "giro", esce = conto, verso = uscita|entrata, uscita = "dopo" se va contato anche se quel giorno c'è già un saldo inserito
function sheetGiro(id){const g=id?S.D.cassa.find(x=>x.id===id):null,L=LQ();let verso=g?g.verso:'uscita',conto=g?g.esce:L.conto,dopo=g?g.uscita==='dopo':true;
  const resto=S.D.cassa.filter(x=>x.id!==id),base=d=>resto.find(x=>x.tipo==='saldo'&&x.esce===conto&&x.data===d);
  openSheet(g?'Modifica movimento sul conto':'Movimento sul conto',`<form id="f-gi" novalidate style="display:flex;flex-direction:column;gap:14px">
   <div class="seg" role="group" aria-label="Tipo"><button type="button" data-gv="uscita">Uscita</button><button type="button" data-gv="entrata">Entrata</button></div>
   <div class="field"><label for="gi-i">Importo (€)</label><input id="gi-i" class="big num" inputmode="decimal" autocomplete="off" placeholder="0,00" value="${g?inp(g.importo):''}" ${g?'':'data-autofocus'}></div>
   <div class="field"><label for="gi-t">Descrizione</label><input id="gi-t" autocomplete="off" placeholder="Es. Soldi a Marco" value="${g?esc(g.descrizione):''}"></div>
   <div class="field"><label>Conto</label><div class="seg" role="group" aria-label="Conto">${CONTI.map(c=>`<button type="button" data-gc="${c}">${c}</button>`).join('')}</div></div>
   <div class="field"><label for="gi-d">Data</label><input id="gi-d" type="date" value="${g?g.data:L.iso}"></div>
   <div class="field" id="gi-b"><label id="gi-bl"></label><div class="seg" role="group" aria-labelledby="gi-bl"><button type="button" data-gb="si">Va ancora contato</button><button type="button" data-gb="no">È già compreso</button></div></div>
   <p class="note" id="gi-m" style="font-weight:700" aria-live="polite"></p>
   <p class="note">Cambia solo il conto: non compare nel Registro e non tocca il budget.</p>
   <div class="actions">${g?'<button class="pill-btn danger" type="button" id="gi-del">Elimina</button>':''}<button class="pill-btn" type="submit">Salva</button></div></form>`,(el,close)=>{
    const $=q=>el.querySelector(q);
    const riga=()=>{const d=$('#gi-d').value;return {id:id||'nuovo',anno:+d.slice(0,4),mese:+d.slice(5,7),data:d,tipo:'giro',categoria:null,descrizione:$('#gi-t').value.trim(),importo:r2(num($('#gi-i').value)),metodo:null,esce:conto,verso,uscita:dopo&&base(d)?'dopo':null}};
    const sy=()=>{[['gv',verso],['gc',conto],['gb',dopo?'si':'no']].forEach(([k,v])=>el.querySelectorAll(`[data-${k}]`).forEach(b=>b.setAttribute('aria-pressed',b.dataset[k]===v)));
      const d=$('#gi-d').value,ok=okIso(d),b=ok&&base(d),r=riga(),m=$('#gi-m');$('#gi-b').hidden=!b;if(b)$('#gi-bl').textContent=`Il ${giornoMese(d)} hai già inserito il saldo (${eur(+b.importo)}). Questo movimento:`;
      if(!ok){m.textContent='Scegli una data.';return}
      const sal=l=>{const D=Object.assign({},S.D,{cassa:l});return saldoAl(D,flussiCassa(D,today()),conto,d)},p=sal(resto);
      const poi=resto.filter(x=>x.tipo==='saldo'&&x.esce===conto&&x.data>d).map(x=>x.data).sort().pop();
      m.textContent=(p==null?`Nessun saldo ${conto} prima di questa data.`:!(r.importo>0)?`Saldo ${conto}: ${eur(p)}`:`Saldo ${conto}: da ${eur(p)} a ${eur(sal(resto.concat(r)))}`)+(poi?` · Il saldo inserito il ${giornoMese(poi)} lo comprende già: da quel giorno non cambia.`:'')};sy();
    el.querySelectorAll('[data-gv]').forEach(b=>b.onclick=()=>{verso=b.dataset.gv;sy()});el.querySelectorAll('[data-gc]').forEach(b=>b.onclick=()=>{conto=b.dataset.gc;sy()});el.querySelectorAll('[data-gb]').forEach(b=>b.onclick=()=>{dopo=b.dataset.gb==='si';sy()});
    $('#gi-i').oninput=sy;$('#gi-d').onchange=sy;
    $('#f-gi').onsubmit=async e=>{e.preventDefault();const r=riga();if(!(r.importo>0)){toast('Scrivi un importo maggiore di zero');return}if(!r.descrizione){toast('Scrivi una descrizione');$('#gi-t').focus();return}if(!okIso(r.data)){toast('Scegli una data');return}
      delete r.id;close();L.iso=r.data;L.conto=conto;await put('movimenti/'+(id||newId()),r);render();toast(`${verso==='uscita'?'Uscita':'Entrata'} ${conto} salvata`)};
    if(g)$('#gi-del').onclick=async()=>{close();if(await confirmBox('Elimina movimento',`Eliminare "${esc(g.descrizione)}" da ${eur(+g.importo)}?`,'Elimina',true)){await del('movimenti/'+g.id);toast('Movimento eliminato')}};
  });
}
function sheetSaldi(){const old=(S.D.cassa||[]).filter(x=>x.tipo==='saldo').sort((a,b)=>b.data.localeCompare(a.data)).slice(0,6);
  openSheet('Saldi dei conti',`<form id="f-sa" novalidate style="display:flex;flex-direction:column;gap:14px"><p class="note">Apri le app delle banche e scrivi i saldi che vedi. Valgono a fine giornata: le spese di quel giorno si considerano già comprese. Compila solo i conti che vuoi aggiornare.</p>
   <div class="field"><label for="sa-d">Saldi del</label><input id="sa-d" type="date" value="${isoToday()}" max="${isoToday()}"></div>
   ${CONTI.map(c=>`<div class="field"><label for="sa-${c}">${c} (€)</label><input id="sa-${c}" class="num" inputmode="decimal" autocomplete="off" placeholder="Saldo in banca"><p class="note" data-m="${c}"></p></div>`).join('')}
   <div class="actions"><button class="pill-btn" type="submit">Salva i saldi</button></div>
   ${old.length?`<p class="sec-title" style="margin-top:4px">Saldi inseriti</p><section class="card tight"><div class="list">${old.map(x=>`<button type="button" class="item" data-del="${esc(x.id)}"><span class="grow"><span class="t">${esc(x.esce)}</span><span class="s">${giornoMese(x.data)} · tocca per eliminare</span></span><span class="amt num">${eur(+x.importo)}</span></button>`).join('')}</div></section>`:''}</form>`,(el,close)=>{
    const $=q=>el.querySelector(q),F=flussi();
    const sy=()=>{const d=$('#sa-d').value;CONTI.forEach(c=>{const m=el.querySelector(`[data-m="${c}"]`),v=num($('#sa-'+c).value),s=okIso(d)?saldoAl(S.D,F,c,d):null;
      m.innerHTML=s==null?'Primo saldo: è la partenza.':isNaN(v)?`Nell'app risulta ${eur(s)}`:Math.abs(r2(v-s))<0.005?'<span class="pos">Coincide</span>':`<span class="neg">Differenza ${sgn(r2(v-s))}</span> · nell'app ${eur(s)}. Se salvi vale il saldo che hai scritto: budget e spese non cambiano.`})};sy();
    CONTI.forEach(c=>$('#sa-'+c).oninput=sy);$('#sa-d').onchange=sy;
    el.querySelectorAll('[data-del]').forEach(b=>b.onclick=async()=>{const x=S.D.cassa.find(y=>y.id===b.dataset.del);close();if(x&&await confirmBox('Elimina saldo',`Eliminare il saldo ${esc(x.esce)} del ${giornoMese(x.data)} (${eur(+x.importo)})?`,'Elimina',true)){await del('movimenti/'+x.id);toast('Saldo eliminato')}});
    $('#f-sa').onsubmit=async e=>{e.preventDefault();const d=$('#sa-d').value;if(!okIso(d)||d>isoToday()){toast('Scegli una data fino a oggi');return}const L=CONTI.map(c=>[c,num($('#sa-'+c).value)]).filter(([,v])=>!isNaN(v));if(!L.length){toast('Scrivi almeno un saldo');return}
      await salvaSaldi(d,L);
      close();toast('Saldi salvati: '+L.map(([c])=>c).join(', '))};
  });
}

// ---------- "Esce da" nei moduli ----------
function memEsce(){try{return JSON.parse(localStorage.getItem('budget-esce')||'{}')}catch(e){return {}}}
const metDiretto=m=>/fineco|revolut|bbva|contant|amex|debit|credit/i.test(m||'');
// ricorda il conto solo per i metodi che non lo dicono da soli (es. PayPal)
function ricordaEsce(met,f){if(metDiretto(met))return;try{const m=memEsce();m[met||'']=f;localStorage.setItem('budget-esce',JSON.stringify(m))}catch(e){}}
// righe data + importo (rate vere, pagamenti veri)
function pianoRighe(box,l,cb){box.innerHTML=l.map((r,i)=>`<div class="lq-pr"><input type="date" data-i="${i}" class="pr-d" aria-label="Data del pagamento ${i+1}" value="${r.data||''}"><input data-i="${i}" class="pr-v num" inputmode="decimal" placeholder="0,00" aria-label="Importo del pagamento ${i+1}" value="${r.v==null?'':typeof r.v==='string'?esc(r.v):inp(r.v)}"><button type="button" class="ghost pr-x" data-i="${i}" aria-label="Togli il pagamento ${i+1}">${ICON.close}</button></div>`).join('');
  box.querySelectorAll('.pr-d').forEach(x=>x.onchange=()=>{l[+x.dataset.i].data=x.value;cb()});box.querySelectorAll('.pr-v').forEach(x=>x.oninput=()=>{l[+x.dataset.i].v=x.value;cb()});box.querySelectorAll('.pr-x').forEach(x=>x.onclick=()=>{l.splice(+x.dataset.i,1);pianoRighe(box,l,cb);cb()})}
const pianoNum=l=>l.map(r=>({data:r.data,v:typeof r.v==='string'?num(r.v):r.v}));
// intestazione dei due riquadri dei moduli: Budget e Cassa sono indipendenti, nessuno dei due cambia l'altro
const mcTesta=(n,t,d)=>`<div class="mc-h"><span class="mc-n" aria-hidden="true">${n}</span><span><strong>${t}</strong><small>${d}</small></span></div>`;
// riquadro CASSA. o: {tipo():'spesa'|'reso'|'spot'|'prevista', data(), tot(), init:{metodo,esce,uscita,feriale}, nuovo}
// il metodo di pagamento si ricava da qui: "Pagato tramite" (es. PayPal) se scelto, altrimenti il conto
function cassaBox(box,o){
  const I=o.init||{},lm=lastMet()||metodi()[0],mt=o.nuovo?lm:I.metodo;
  let tram=mt&&!metDiretto(mt)?mt:null,fonte=o.nuovo?(tram&&FONTI.includes(memEsce()[tram])?memEsce()[tram]:fonteDa(null,mt)):I.esce||fonteDa(null,I.metodo),tocco=!!o.nuovo,ric='No';
  const l0=leggiPiano(I.uscita);let righe=l0.length>1?l0.map(x=>({data:x.data,v:x.v})):null,man=l0.length===1?l0[0].data:null;const man0=man,fer=!!I.feriale;
  const vie=[...new Set(metodi().filter(m=>!metDiretto(m)).concat(tram||[]))];
  const metodo=()=>!tocco?I.metodo||null:tram||metodi().find(m=>metDiretto(m)&&fonteDa(null,m)===fonte)||fonte;
  const sp=()=>o.tipo()==='spesa',prv=()=>o.tipo()==='prevista';
  const base=()=>{const d=okIso(o.data())?o.data():isoToday();return fonte===CARTA&&o.tipo()!=='spot'?addebitoLibero(S.D,d):d};
  box.innerHTML=`<section class="mc" aria-label="Cassa">${mcTesta(2,'Cassa','')}
   <div class="field"><label class="c-cl"></label><div class="catpick" role="group" aria-label="Conto">${FONTI.map(x=>`<button type="button" data-esce="${x}">${x}</button>`).join('')}</div></div>
   <div class="field c-via" ${vie.length?'':'hidden'}><label>Pagato tramite</label><div class="catpick" role="group" aria-label="Pagato tramite"><button type="button" data-via="">Nessuno</button>${vie.map(m=>`<button type="button" data-via="${esc(m)}">${esc(m)}</button>`).join('')}</div></div>
   <div class="field c-ric"><label>Ricaricato apposta da</label><div class="seg" role="group" aria-label="Ricaricato apposta da"><button type="button" data-ric="No">No</button><button type="button" data-ric="Fineco Debit">Debit</button><button type="button" data-ric="Fineco Credit">Credit</button></div></div>
   <div class="seg c-come" role="group" aria-label="Come esce dal conto"><button type="button" data-come="uno">Tutto insieme</button><button type="button" data-come="rate">A rate</button></div>
   <div class="field c-data"><label for="c-d" class="c-dl"></label><input id="c-d" type="date"></div>
   <div class="field c-rate"><label for="c-n">Numero di rate</label><select id="c-n">${Array.from({length:23},(_,i)=>`<option value="${i+2}">${i+2} rate</option>`).join('')}</select></div>
   <div class="c-righe"></div>${ferSwitch('c-fer',fer)}<p class="note c-err"></p></section>`;
  const $=q=>box.querySelector(q);swClick($('#c-fer'));
  const calc=()=>{const noc=!contoDi(fonte),m=metodo();if(prv())return {ok:true,metodo:m,esce:fonte,feriale:swOn($('#c-fer')),uscita:null,ric:null};
    if(noc)return {ok:true,metodo:m,esce:fonte,uscita:null,ric:null};
    if(righe&&sp()){const l=pianoNum(righe),t=o.tot()||0;if(l.some(r=>!okIso(r.data)||!(r.v>0)))return {ok:false,err:'Cassa: scegli data e importo di ogni rata'};const d=r2(t-l.reduce((a,r)=>a+r.v,0));if(Math.abs(d)>0.004)return {ok:false,err:d>0?`Cassa: mancano ${eur(d)} nelle rate`:`Cassa: ${eur(-d)} in più nelle rate`};l.sort((a,b)=>a.data.localeCompare(b.data));return {ok:true,metodo:m,esce:fonte,uscita:scriviPiano(l),ric:null}}
    return {ok:true,metodo:m,esce:fonte,uscita:man&&(man!==base()||man===man0)?man+'=tot':null,ric:o.nuovo&&sp()&&['Revolut','BBVA'].includes(fonte)&&ric!=='No'?ric:null}};
  const draw=(tutto)=>{const conto=contoDi(fonte),en=!['spesa','prevista'].includes(o.tipo()),R=calc(),rt=!!righe&&sp()&&!!conto;
    box.querySelectorAll('[data-esce]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.esce===fonte));box.querySelectorAll('[data-ric]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.ric===ric));
    box.querySelectorAll('[data-via]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.via===(tram||'')));box.querySelectorAll('[data-come]').forEach(b=>b.setAttribute('aria-pressed',(b.dataset.come==='rate')===!!righe));
    $('.mc-h small').textContent=en?'Quando i soldi entrano sul conto':'Quando i soldi escono dal conto';$('.c-cl').textContent=en?'Entra su':'Esce da';
    $('.c-ric').hidden=!(o.nuovo&&sp()&&['Revolut','BBVA'].includes(fonte)&&!righe);$('.c-come').hidden=!sp()||!conto;$('.c-rate').hidden=!rt;$('.c-data').hidden=prv()||!conto||rt;$('.c-dl').textContent=en?'Entra il':fonte===CARTA?'Addebito della carta il':'Esce il';$('#c-fer').parentElement.hidden=!prv()||!conto;
    if(righe)$('#c-n').value=String(Math.min(24,Math.max(2,righe.length)));$('#c-d').value=man||base();
    if(tutto!==false){$('.c-righe').innerHTML='';if(rt)pianoRighe($('.c-righe'),righe,()=>draw(false))}
    const nota=!R.ok?R.err:!conto?(fonte==='AMEX'?'Si paga con la rata AmEx: qui non esce nulla.':'Non tocca i conti.'):prv()?(fonte===CARTA?`Addebito il ${ADD_CARTA} del mese dopo.`:'Esce nel giorno di addebito.'):'';
    $('.c-err').textContent=nota;$('.c-err').hidden=!nota};
  const rate=n=>{const q=dividi(o.tot()||0,n);righe=q.map((v,i)=>({data:piuMesi(base(),i),v:v||null}))};
  box.querySelectorAll('[data-esce]').forEach(b=>b.onclick=()=>{fonte=b.dataset.esce;tocco=true;man=null;if(righe)rate(righe.length);draw()});
  box.querySelectorAll('[data-via]').forEach(b=>b.onclick=()=>{tram=b.dataset.via||null;tocco=true;draw()});
  box.querySelectorAll('[data-ric]').forEach(b=>b.onclick=()=>{ric=b.dataset.ric;draw()});
  box.querySelectorAll('[data-come]').forEach(b=>b.onclick=()=>{if(b.dataset.come==='uno')righe=null;else if(!righe)rate(3);man=null;draw()});
  $('#c-n').onchange=e=>{rate(+e.target.value);draw()};
  $('#c-d').onchange=e=>{man=e.target.value||null;draw()};
  draw();
  return {get:calc,refresh:()=>draw(),data:()=>{man=null;if(righe&&o.nuovo)rate(righe.length);draw()},apri:()=>box.scrollIntoView({block:'center'}),importo:()=>{if(righe&&o.nuovo)rate(righe.length);draw()}};
}
