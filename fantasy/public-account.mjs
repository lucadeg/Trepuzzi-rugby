import {createSessionClient} from './session-client.mjs';
// A static host cannot issue game sessions. Only use fixed, same-site destinations.
if (!document.querySelector('meta[name="fantasy-api"]')?.content) {
  location.replace('../treputium/#arcade');
}
const $=id=>document.getElementById(id),status=$('account-status'),form=$('public-auth'),tools=$('account-tools');
const base=document.querySelector('meta[name="fantasy-api"]')?.content,sitekey=document.querySelector('meta[name="treputium-turnstile"]')?.content;
let client,session,widget,captchaToken='',busy=false,closed=false;
const reset=()=>{captchaToken='';$('password').value='';if(widget!==undefined)globalThis.turnstile?.reset(widget)};
addEventListener('pagehide',()=>{closed=true;reset();session=null;form.hidden=true;tools.hidden=true},{once:true});
async function boot(){
 if(!base||!sitekey){status.textContent='Registrazione pubblica non ancora attiva su questo sito.';return}
 try{
  client=createSessionClient({base,origin:location.origin});session=await client.status();if(closed)return;
  if(session){tools.hidden=false;status.textContent='Account verificato.';return}
  const script=document.createElement('script');script.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';script.async=true;
  await new Promise((resolve,reject)=>{script.onload=resolve;script.onerror=reject;document.head.append(script)});
  if(closed)return;
  await new Promise((resolve,reject)=>{const timeout=setTimeout(()=>reject(Error('CAPTCHA_TIMEOUT')),10000);globalThis.turnstile.ready(()=>{clearTimeout(timeout);resolve()})});
  if(closed)return;
  widget=globalThis.turnstile.render('#captcha',{sitekey,callback:t=>{captchaToken=t},'expired-callback':()=>{captchaToken=''},'error-callback':()=>{captchaToken='';status.textContent='Verifica anti-bot non disponibile.'}});
  form.hidden=false;status.textContent='Accedi oppure crea il tuo account.';
 }catch{if(!closed)status.textContent='Servizio di autenticazione non disponibile.'}
}
form.onsubmit=async e=>{e.preventDefault();if(busy||closed||!captchaToken)return;const register=e.submitter?.value==='register';if(register&&(!$('privacy').checked||$('password').value.length<12)){status.textContent='Per registrarti, leggi la privacy e usa almeno 12 caratteri nella password.';return}busy=true;for(const b of form.querySelectorAll('button'))b.disabled=true;try{const r=await fetch(base+'/auth/'+(register?'register':'password'),{method:'POST',credentials:'same-origin',cache:'no-store',redirect:'error',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:$('email').value.trim(),password:$('password').value,captchaToken}),signal:AbortSignal.timeout(15000)});const d=await r.json();if(closed)return;if(register&&r.status===202&&d.accepted===true){status.textContent='Se la richiesta e valida, riceverai le istruzioni per confermare la tua email.';return}if(!r.ok||d.ok!==true)throw Error('AUTH');session=await client.status();if(!session)throw Error('SESSION');if(closed)return;form.hidden=true;tools.hidden=false;status.textContent='Account verificato.'}catch{if(!closed)status.textContent='Operazione non confermata. Verifica i dati e riprova.'}finally{reset();busy=false;for(const b of form.querySelectorAll('button'))b.disabled=false}};
$('logout').onclick=async()=>{if(!session||busy||closed)return;busy=true;tools.hidden=true;try{await client.logout(session.csrf);session=null;location.reload()}catch{if(!closed){status.textContent='Uscita non confermata. Ricarica la pagina.'}}finally{busy=false}};
boot();
