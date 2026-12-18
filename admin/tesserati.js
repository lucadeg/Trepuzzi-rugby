'use strict';(()=>{
const el=id=>document.getElementById(id),say=s=>{el('tes-status').textContent=s};let rows=[],busy=false;
const ok=r=>['owner','editor'].includes(document.body.dataset.role);
const EMAIL=/^[^@\s]+@[^@\s]+\.[^@\s]+$/;
function render(){const ul=el('tes-list');ul.replaceChildren();const today=new Date().toISOString().slice(0,10);let act=0;
  for(const r of rows){const live=r.valid_until>=today;if(live)act++;if(ul.children.length>=200)continue;
    const li=document.createElement('li'),p=document.createElement('span'),b=document.createElement('button');
    p.textContent=(live?'ATTIVO':'SCADUTO')+' · '+(TYPES[r.member_type]||'Tesserato')+' · '+r.full_name+' · '+r.email+' · stagione '+r.season+' · fino al '+new Date(r.valid_until+'T00:00:00').toLocaleDateString('it-IT')+(r.note?' · '+r.note:'');
    b.type='button';b.textContent='Rimuovi';b.setAttribute('aria-label','Rimuovi il tesserato '+r.full_name);b.onclick=()=>del(r);
    li.append(p,document.createTextNode(' '),b);ul.append(li)}
  say(act+' tesserati attivi su '+rows.length+(rows.length>200?' (elenco: primi 200)':''))}
async function load(){if(!token||!ok())return;try{rows=await api('/rest/v1/club_members?select=id,email,member_type,full_name,season,valid_until,note&order=full_name.asc&limit=2000');render()}catch{say('Non disponibile: eseguire backend/tesserati.sql su Supabase')}}
const TYPES={tesserato:'Tesserato',dirigente:'Dirigente',collaboratore:'Collaboratore'};
function clean(email,name,season,until,note,type){type=type||'tesserato';if(!TYPES[type])return null;email=String(email||'').trim().toLowerCase();name=String(name||'').trim();
  if(!EMAIL.test(email)||email.length>160||name.length<2||name.length>100||!/^\d{4}-\d{2}$/.test(season)||!/^\d{4}-\d{2}-\d{2}$/.test(until))return null;
  return{email,member_type:type,full_name:name,season,valid_until:until,note:note?String(note).trim().slice(0,300):null}}
async function save(list){if(busy)return;busy=true;try{
  if(!list.length)throw 0;
  await api('/rest/v1/club_members?on_conflict=email',{method:'POST',headers:{Prefer:'resolution=merge-duplicates,return=minimal'},body:JSON.stringify(list)});
  await load()}catch{say('Salvataggio non riuscito: controlla i dati')}finally{busy=false}}
el('tes-form').addEventListener('submit',e=>{e.preventDefault();
  const r=clean(el('tes-email').value,el('tes-name').value,el('tes-season').value,el('tes-until').value,el('tes-note').value,el('tes-type').value);
  if(!r){say('Dati non validi (email, nome, stagione AAAA-AA, data)');return}
  save([r]).then(()=>{el('tes-email').value='';el('tes-name').value='';el('tes-note').value=''})});
el('tes-bulk-go').addEventListener('click',()=>{const season=el('tes-season').value,until=el('tes-until').value,out=[];let bad=0;
  for(const line of el('tes-bulk').value.split(/\r?\n/)){if(!line.trim())continue;const [email,...n]=line.split(/[;,\t]/);const r=clean(email,n.join(' '),season,until,null,el('tes-type').value);r?out.push(r):bad++}
  if(!out.length){say('Nessuna riga valida. Formato: email;Nome Cognome');return}
  if(out.length>500){say('Massimo 500 righe per volta');return}
  save(out).then(()=>{el('tes-bulk').value='';say(out.length+' importati'+(bad?', '+bad+' righe scartate':''))})});
async function del(r){if(busy||!confirm('Rimuovere '+r.full_name+' dall\u2019elenco? Perderà subito l\u2019accesso gratuito.'))return;busy=true;try{
  const o=await api('/rest/v1/club_members?id=eq.'+encodeURIComponent(r.id),{method:'DELETE',headers:{Prefer:'return=representation'}});if(!Array.isArray(o)||o.length!==1)throw 0;rows=rows.filter(x=>x.id!==r.id);render()}catch{say('Rimozione non riuscita')}finally{busy=false}}
new MutationObserver(()=>{const show=!el('panel').hidden&&!!token&&ok();el('tesserati').hidden=!show;if(show)load();else{rows=[];el('tes-list').replaceChildren()}}).observe(el('panel'),{attributes:true,attributeFilter:['hidden']});
})();
