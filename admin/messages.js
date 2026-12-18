'use strict';(()=>{
const el=id=>document.getElementById(id),say=s=>{el('msg-status').textContent=s};let rows=[],busy=false;
const TOPIC={info:'Informazioni',squadre:'Squadre',shop:'Fan Shop',sponsor:'Sponsor',stampa:'Stampa',altro:'Altro'};
function render(){const ul=el('msg-list');ul.replaceChildren();const nw=rows.filter(r=>r.status==='new').length;
  for(const r of rows.slice(0,100)){const li=document.createElement('li'),p=document.createElement('p'),m=document.createElement('p'),a=document.createElement('a'),b1=document.createElement('button'),b2=document.createElement('button');
    p.textContent=(r.status==='new'?'DA GESTIRE · ':'Gestito · ')+new Date(r.created_at).toLocaleString('it-IT')+' · '+(TOPIC[r.topic]||r.topic)+' · '+r.name+' · '+r.email;
    m.textContent=r.message;m.style.whiteSpace='pre-wrap';
    a.href='mailto:'+encodeURIComponent(r.email).replace('%40','@')+'?subject='+encodeURIComponent('Re: il tuo messaggio al Trepuzzi Rugby');a.textContent='Rispondi';a.setAttribute('aria-label','Rispondi a '+r.name);
    b1.type='button';b1.textContent=r.status==='new'?'Segna come gestito':'Riapri';b1.onclick=()=>setStatus(r,r.status==='new'?'handled':'new');
    b2.type='button';b2.textContent='Elimina';b2.setAttribute('aria-label','Elimina il messaggio di '+r.name);b2.onclick=()=>del(r);
    li.append(p,m,a,document.createTextNode(' '),b1,document.createTextNode(' '),b2);ul.append(li)}
  say(nw+' da gestire su '+rows.length+' messaggi'+(rows.length>100?' (elenco: ultimi 100)':''))}
async function load(){if(!token||!['owner','editor'].includes(document.body.dataset.role))return;try{rows=await api('/rest/v1/contact_messages?select=id,created_at,name,email,topic,message,status&order=created_at.desc&limit=500');render()}catch{say('Non disponibile: eseguire backend/contact.sql su Supabase')}}
async function setStatus(r,st){if(busy)return;busy=true;try{const o=await api('/rest/v1/contact_messages?id=eq.'+encodeURIComponent(r.id),{method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify({status:st})});if(!Array.isArray(o)||o.length!==1)throw 0;r.status=st;render()}catch{say('Aggiornamento non riuscito')}finally{busy=false}}
async function del(r){if(busy||!confirm('Eliminare definitivamente il messaggio di '+r.name+'? L\u2019operazione non si può annullare.'))return;busy=true;try{const o=await api('/rest/v1/contact_messages?id=eq.'+encodeURIComponent(r.id),{method:'DELETE',headers:{Prefer:'return=representation'}});if(!Array.isArray(o)||o.length!==1)throw 0;rows=rows.filter(x=>x.id!==r.id);render()}catch{say('Eliminazione non riuscita')}finally{busy=false}}
new MutationObserver(()=>{const show=!el('panel').hidden&&!!token&&['owner','editor'].includes(document.body.dataset.role);el('messages').hidden=!show;if(show)load();else{rows=[];el('msg-list').replaceChildren()}}).observe(el('panel'),{attributes:true,attributeFilter:['hidden']});
})();
