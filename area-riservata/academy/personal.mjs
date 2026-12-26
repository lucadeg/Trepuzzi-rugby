import {renderRegisteredAcademy} from '../../fantasy/academy-registered.mjs';
const status=document.querySelector('#academy-status'),root=document.querySelector('#academy-content'),base=document.querySelector('meta[name="fantasy-api"]')?.content;
const services = new Set((document.querySelector('meta[name="treputium-services"]')?.content || '').split(' '));
const controller=new AbortController();addEventListener('pagehide',()=>{controller.abort();root.replaceChildren()},{once:true});
if(!base){status.textContent='Academy personale non ancora disponibile su questo sito. Nessun quiz pubblico.';}else{try{renderRegisteredAcademy(root,{base,signal:controller.signal,version:'v3',
  rankingEnabled:services.has('ranking'),badgesEnabled:services.has('badges'),
  back:()=>location.assign('/academy/'),onSession:()=>{status.textContent='Sessione personale verificata.'},onAuthLost:()=>{root.replaceChildren();status.textContent='Accedi al tuo account per continuare.'}})}catch{root.replaceChildren();status.textContent='Servizio Academy non disponibile.'}}
