'use strict';(()=>{
const SB='https://lsyuurxsxyyonjhkcuxe.supabase.co',KEY='sb_publishable_ZOh89MQy_VGH2Dd7WKyNdA__6DMrTP4';
const here=document.currentScript?.src||location.href,priv=new URL('../privacy/',here).href;
const st=document.createElement('style');st.textContent='.nl{max-width:46rem;margin:2rem auto;padding:1.25rem;background:#101c30;color:#fff;border-radius:8px}.nl h2{margin:0 0 .4rem;color:#fff}.nl p{margin:.3rem 0}.nl form{display:grid;gap:.6rem;margin-top:.6rem}.nl label{font-weight:700}.nl input[type=email]{min-height:44px;padding:.5rem .7rem;border:2px solid #fff;border-radius:6px;font:inherit;background:#fff;color:#101c30}.nl .ck{display:flex;gap:.6rem;align-items:flex-start;font-weight:400}.nl .ck input{width:24px;height:24px;margin-top:.1rem;flex:none}.nl a{color:#ffda35;text-decoration:underline}.nl button{min-height:44px;padding:.5rem 1.2rem;border:0;border-radius:6px;background:#ffda35;color:#101c30;font:inherit;font-weight:800;cursor:pointer}.nl button:disabled{opacity:.6}.nl .hp{position:absolute;left:-9999px;width:1px;height:1px;overflow:hidden}.nl [role=status]{min-height:1.5rem}';
document.head.append(st);
let n=0;
for(const box of document.querySelectorAll('[data-newsletter]')){
  const id='nl'+(++n),src=(box.dataset.newsletter||'sito').slice(0,40);
  box.className='nl';
  box.innerHTML='<h2 id="'+id+'-t">Resta aggiornato</h2><p>Notizie, risultati ed eventi del Trepuzzi Rugby direttamente nella tua email.</p><form novalidate aria-labelledby="'+id+'-t"><label for="'+id+'-e">Email</label><input id="'+id+'-e" type="email" autocomplete="email" required maxlength="160"><div class="hp" aria-hidden="true"><label>Non compilare <input name="website" tabindex="-1" autocomplete="off"></label></div><label class="ck" for="'+id+'-c"><input id="'+id+'-c" type="checkbox" required><span>Acconsento a ricevere la newsletter del club all’indirizzo indicato. Posso disiscrivermi in qualsiasi momento dal link in ogni messaggio. Ho letto l’<a href="'+priv+'">informativa privacy</a>.</span></label><button type="submit">Iscriviti</button><p role="status" id="'+id+'-s"></p></form>';
  const f=box.querySelector('form'),s=box.querySelector('[role=status]');
  f.addEventListener('submit',async e=>{
    e.preventDefault();
    const email=f.querySelector('input[type=email]').value.trim(),btn=f.querySelector('button');
    if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)){s.textContent='Inserisci un indirizzo email valido.';return}
    if(!f.querySelector('input[type=checkbox]').checked){s.textContent='Per iscriverti serve il tuo consenso.';return}
    if(f.querySelector('[name=website]').value){s.textContent='Iscrizione registrata, grazie!';f.reset();return}
    btn.disabled=true;s.textContent='Invio in corso…';
    try{
      const r=await fetch(SB+'/rest/v1/rpc/newsletter_subscribe',{method:'POST',headers:{'Content-Type':'application/json',apikey:KEY},body:JSON.stringify({p_email:email,p_source:src})});
      if(r.ok){s.textContent='Iscrizione registrata, grazie! Riceverai le prossime novità del club.';f.reset()}
      else s.textContent=r.status===400?'Controlla l’indirizzo email.':'Troppe richieste o servizio non disponibile: riprova più tardi.';
    }catch{s.textContent='Connessione non riuscita. Riprova più tardi.'}
    btn.disabled=false;
  });
}
})();
