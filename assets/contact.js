'use strict';(()=>{
const SB='https://lsyuurxsxyyonjhkcuxe.supabase.co',KEY='sb_publishable_ZOh89MQy_VGH2Dd7WKyNdA__6DMrTP4';
const f=document.getElementById('cform'),s=document.getElementById('cf-s');if(!f)return;
{const q=new URLSearchParams(location.search);if(q.get('tema')==='tesseramento'){const cat={under18:'under 18',over18:'over 18'}[q.get('cat')]||'';
document.getElementById('cf-t2').value='info';
document.getElementById('cf-m').value='Vorrei richiedere il tesseramento'+(cat?' (categoria '+cat+')':'')+'. Vi chiedo di ricontattarmi con disponibilità, documenti necessari e modalità di pagamento.'}}
f.addEventListener('submit',async e=>{
  e.preventDefault();
  const v=id=>document.getElementById(id).value.trim(),btn=f.querySelector('button');
  const name=v('cf-n'),email=v('cf-e'),topic=v('cf-t2'),message=v('cf-m');
  if(name.length<2){s.textContent='Inserisci il tuo nome.';return}
  if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)){s.textContent='Inserisci un indirizzo email valido.';return}
  if(message.length<10){s.textContent='Scrivi un messaggio di almeno 10 caratteri.';return}
  if(!document.getElementById('cf-c').checked){s.textContent='Per inviare il messaggio serve il tuo consenso al trattamento dei dati.';return}
  if(f.querySelector('[name=website]').value){s.textContent='Messaggio inviato, grazie! Ti risponderemo il prima possibile.';f.reset();return}
  btn.disabled=true;s.textContent='Invio in corso…';
  try{
    const r=await fetch(SB+'/rest/v1/rpc/contact_send',{method:'POST',headers:{'Content-Type':'application/json',apikey:KEY},body:JSON.stringify({p_name:name,p_email:email,p_topic:topic,p_message:message})});
    if(r.ok){s.textContent='Messaggio inviato, grazie! Ti risponderemo il prima possibile all’indirizzo indicato.';f.reset()}
    else s.textContent=r.status===400?'Controlla i dati inseriti e riprova.':'Troppe richieste o servizio non disponibile: riprova più tardi oppure scrivi all’email ufficiale.';
  }catch{s.textContent='Connessione non riuscita. Riprova più tardi o scrivi all’email ufficiale.'}
  btn.disabled=false;
});
})();
