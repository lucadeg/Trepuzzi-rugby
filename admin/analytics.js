'use strict';(()=>{
const el=id=>document.getElementById(id);let data=null;
const eur=c=>(Number(c||0)/100).toLocaleString('it-IT',{style:'currency',currency:'EUR'});
const say=s=>{el('an-status').textContent=s};
function tile(label,val){const d=document.createElement('div');d.className='kpi';const b=document.createElement('b');b.textContent=val;const s=document.createElement('span');s.textContent=label;d.append(b,s);return d}
function table(title,cols,rows){const w=document.createElement('div');const h=document.createElement('h3');h.textContent=title;w.append(h);if(!rows.length){const p=document.createElement('p');p.textContent='Nessun dato nel periodo.';w.append(p);return w}const t=document.createElement('table');const th=document.createElement('tr');for(const c of cols){const x=document.createElement('th');x.scope='col';x.textContent=c[0];th.append(x)}t.append(th);for(const r of rows){const tr=document.createElement('tr');for(const c of cols){const td=document.createElement('td');td.textContent=c[1](r);tr.append(td)}t.append(tr)}w.append(t);return w}
function bars(title,rows,key,lab){const w=document.createElement('div');const h=document.createElement('h3');h.textContent=title;w.append(h);if(!rows.length){const p=document.createElement('p');p.textContent='Nessun dato nel periodo.';w.append(p);return w}const max=Math.max(1,...rows.map(r=>Number(r[key])));const ul=document.createElement('ul');ul.className='bars';for(const r of rows){const li=document.createElement('li');const s=document.createElement('span');s.textContent=lab(r);const bar=document.createElement('i');bar.style.width=Math.max(2,Number(r[key])/max*100)+'%';li.append(s,bar);ul.append(li)}w.append(ul);return w}
function render(d){const o=el('an-out');o.replaceChildren();const sum=k=>d.sales_by_kind.reduce((a,r)=>a+Number(r[k]),0);
const k=document.createElement('div');k.className='kpis';
k.append(tile('Visualizzazioni',d.visits_total.views),tile('Visitatori (sessioni)',d.visits_total.visitors),tile('Registrazioni totali',d.signups_total),tile('Nuove registrazioni',d.signups_by_day.reduce((a,r)=>a+Number(r.n),0)),tile('Incasso lordo',eur(sum('gross'))),tile('Imponibile',eur(sum('net'))),tile('IVA',eur(sum('vat'))),tile('Articoli pubblicati',d.articles_total),tile('Abbonamenti in scadenza (30 gg)',d.memberships_expiring_30d),tile('Eventi in programma',d.events_upcoming));o.append(k);
o.append(bars('Visualizzazioni per giorno',d.visits_by_day,'views',r=>r.day+' · '+r.views+' viste, '+r.visitors+' visitatori'),
bars('Incassi per giorno (lordo)',d.sales_by_day,'gross',r=>r.day+' · '+eur(r.gross)),
table('Pagine più viste',[['Pagina',r=>r.path],['Viste',r=>r.views]],d.top_pages),
table('Provenienza',[['Sito',r=>r.host],['Viste',r=>r.views]],d.referrers),
table('Dispositivi',[['Tipo',r=>r.device],['Viste',r=>r.views]],d.devices),
table('Vendite per tipo',[['Tipo',r=>r.kind],['Pezzi',r=>r.n],['Imponibile',r=>eur(r.net)],['IVA',r=>eur(r.vat)],['Lordo',r=>eur(r.gross)]],d.sales_by_kind),
table('IVA per aliquota',[['Aliquota',r=>r.rate+'%'],['Imponibile',r=>eur(r.net)],['IVA',r=>eur(r.vat)]],d.vat_by_rate),
table('Prodotti e servizi più venduti',[['Voce',r=>r.item],['Pezzi',r=>r.n],['Lordo',r=>eur(r.gross)]],d.top_items),
table('Abbonamenti per stato',[['Stato',r=>r.status],['Numero',r=>r.n]],d.memberships_by_status),
table('Nuovi abbonamenti nel periodo',[['Piano',r=>r.plan],['Numero',r=>r.n]],d.memberships_new),
table('Articoli pubblicati per mese',[['Mese',r=>r.month],['Numero',r=>r.n]],d.articles_published))}
function csv(d){const q=v=>'"'+String(v??'').replace(/"/g,'""').replace(/^([=+\-@])/,"'$1")+'"';const L=[['sezione','voce','valore1','valore2','valore3']];for(const r of d.visits_by_day)L.push(['visite',r.day,r.views,r.visitors,'']);for(const r of d.sales_by_kind)L.push(['vendite',r.kind,r.net,r.vat,r.gross]);for(const r of d.vat_by_rate)L.push(['iva',r.rate,r.net,r.vat,'']);for(const r of d.top_items)L.push(['top',r.item,r.n,r.gross,'']);for(const r of d.top_pages)L.push(['pagine',r.path,r.views,'','']);for(const r of d.memberships_by_status)L.push(['abbonamenti',r.status,r.n,'','']);return L.map(r=>r.map(q).join(',')).join('\n')}
async function run(){if(!token)return;const days=Number(el('an-range').value),to=new Date(),from=new Date(Date.now()-(days-1)*864e5),f=d=>d.toISOString().slice(0,10);try{data=await api('/rest/v1/rpc/admin_dashboard',{method:'POST',body:JSON.stringify({p_from:f(from),p_to:f(to)})});render(data);say('Periodo '+f(from)+' – '+f(to))}catch{data=null;el('an-out').replaceChildren();say('Analytics non disponibili: eseguire backend/admin_analytics.sql su Supabase?')}}
el('an-run').onclick=run;el('an-range').onchange=run;
el('an-csv').onclick=()=>{if(!data)return say('Carica prima i dati');const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv(data)],{type:'text/csv'}));a.download='statistiche-trepuzzi.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)};
new MutationObserver(()=>{const show=!el('panel').hidden&&!!token;el('analytics').hidden=!show;if(show)run();else{data=null;el('an-out').replaceChildren()}}).observe(el('panel'),{attributes:true,attributeFilter:['hidden']});
})();
