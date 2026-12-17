import {LEVELS,VERSION} from './academy-bank.mjs';
export const ACCOUNT_VERSION='wr-xv-account-500-v1';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isScore=n=>Number.isInteger(n)&&n>=0&&n<=20;
const messages={academy_disabled:'Valutazione registrata non ancora attiva.',authentication_required:'Accedi al Game Center per continuare.',csrf:'Sessione scaduta: riapri la valutazione.',session_expired:'Sessione d’esame scaduta.',session_unavailable:'Sessione non disponibile.',submission_conflict:'Le risposte non corrispondono al tentativo già registrato.',level_locked:'Completa prima i livelli precedenti.',catalogue_unavailable:'Catalogo non ancora attivo.',rate_limit:'Limite richieste raggiunto.',service_unavailable:'Servizio non disponibile: riprova.'};
export function createRegisteredClient({base,origin,fetcher=fetch,signal,version='v2'}){
 if(!['v2','v3'].includes(version))throw Error('Versione Academy non autorizzata');
 const url=new URL(base,origin);
 if(url.origin!==origin||url.search||url.hash||url.username||url.password||url.pathname.replace(/\/$/,'')!=='/api/fantasy')throw Error('Endpoint Academy non autorizzato');
 const root=url.href.replace(/\/$/,'')+(version==='v3'?'/academy/v3/':'/academy/');
 let csrf,scope;
 async function call(op,input){
  const res=await fetcher(root+op,{method:input===undefined?'GET':'POST',credentials:'same-origin',redirect:'error',cache:'no-store',signal,headers:{Accept:'application/json',...(input===undefined?{}:{'Content-Type':'application/json','X-CSRF-Token':csrf??''})},...(input===undefined?{}:{body:JSON.stringify(input)})});
  let data;try{data=await res.json()}catch{throw Error('Risposta Academy non valida.')}
  if(!res.ok)throw Error(messages[data?.error]??'Servizio Academy non disponibile.');
  if(!data||typeof data!=='object')throw Error('Risposta Academy non valida.');
  return data;
 }
 return Object.freeze({
 async progress(){const data=await call('progress');if(data.version!==(version==='v3'?ACCOUNT_VERSION:VERSION)||typeof data.csrf!=='string'||!data.csrf||typeof data.sessionScope!=='string'||!data.sessionScope||!Array.isArray(data.levels)||data.levels.length!==5||data.levels.some((x,i)=>x.level!==i+1||typeof x.active!=='boolean'||(x.bestScore!==null&&!isScore(x.bestScore))))throw Error('Progressi non validi.');if(version==='v3'&&data.levels.some(x=>x.total!==100||!Number.isSafeInteger(x.attempts)||x.attempts<0||!Number.isInteger(x.seen)||x.seen<0||x.seen>100||!Number.isInteger(x.mastered)||x.mastered<0||x.mastered>x.seen||(x.attempts===0)!==(x.bestScore===null)||x.seen>20*x.attempts||(x.attempts>0&&x.seen<20)))throw Error('Copertura registrata non valida.');if(scope&&scope!==data.sessionScope)throw Error('Sessione cambiata: riapri la valutazione.');csrf=data.csrf;scope=data.sessionScope;return data.levels},
 async start(level){if(!csrf||!Number.isInteger(level)||level<1||level>5)throw Error('Livello non valido.');const data=await call('start',{level});if(!uuid.test(data.sessionId??'')||data.level!==level||!Number.isFinite(Date.parse(data.expiresAt))||!Array.isArray(data.questions)||data.questions.length!==20||new Set(data.questions.map(q=>q?.id)).size!==20||data.questions.some(q=>!q||!uuid.test(q.id??'')||typeof q.prompt!=='string'||!q.prompt||!Array.isArray(q.options)||q.options.length!==4||q.options.some(o=>typeof o!=='string'||!o)||new Set(q.options).size!==4||Object.hasOwn(q,'correct')||Object.hasOwn(q,'explanation')))throw Error('Sessione Academy non valida.');return data},
 async submit(sessionId,answers){if(!csrf||!uuid.test(sessionId??'')||!Array.isArray(answers)||answers.length!==20||answers.some(a=>!Number.isInteger(a)||a<0||a>3))throw Error('Risposte non valide.');const data=await call('submit',{sessionId,answers});if(!uuid.test(data.attemptId??'')||!isScore(data.score)||data.maximum!==20||data.passed!==(data.score>=16))throw Error('Ricevuta Academy non valida.');return data}
 });
}
function el(tag,text){const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n}
function button(text,fn){const b=el('button',text);b.type='button';b.addEventListener('click',fn);return b}
export function renderRegisteredAcademy(root,{base,signal,back,version='v2'}){
 const api=createRegisteredClient({base,origin:location.origin,signal,version});
 const wrapper=el('section');wrapper.className='academy';root.replaceChildren(wrapper);
 let session=null,answers=[],busy=false;
 function screen(title){wrapper.replaceChildren();const h=el('h3',title);h.tabIndex=-1;wrapper.append(h);h.focus()}
 function error(e,retry){screen('Valutazione registrata');const p=el('p',e instanceof Error?e.message:'Errore inatteso.');p.setAttribute('role','alert');wrapper.append(p,button('Riprova',retry),button('Torna all’allenamento',back))}
 async function run(fn,retry){if(busy||signal?.aborted)return;busy=true;for(const b of wrapper.querySelectorAll('button'))b.disabled=true;try{await fn()}catch(e){if(!signal?.aborted)error(e,retry)}finally{busy=false}}
 function home(){screen('Valutazione registrata');wrapper.append(el('p','Caricamento dei progressi…'));run(async()=>{const levels=await api.progress();if(signal?.aborted)return;screen('Valutazione registrata');wrapper.append(el('p','Risultati di allenamento registrati sul tuo account, non qualifiche ufficiali.'));if(version==='v3'){const seen=levels.reduce((n,l)=>n+l.seen,0),mastered=levels.reduce((n,l)=>n+l.mastered,0);wrapper.append(el('p',seen+'/500 quesiti affrontati su account · '+mastered+'/500 con ultima risposta corretta. I progressi locali non sono importati.'));}const grid=el('div');grid.className='academy-levels';for(const l of levels){const card=el('article');card.append(el('h4','Livello '+l.level+' · '+LEVELS[l.level-1]),el('p',l.bestScore===null?'Nessun risultato registrato':'Miglior risultato: '+l.bestScore+'/20'));if(version==='v3'){const p=el('progress');p.max=l.total;p.value=l.seen;p.setAttribute('aria-label','Copertura registrata livello '+l.level);card.append(p,el('p',l.seen+'/'+l.total+' affrontati · '+l.mastered+' corretti all’ultimo tentativo'),el('p',l.attempts+' tentativi registrati'));}const b=button('Inizia valutazione',()=>start(l.level));b.disabled=!l.active||levels.slice(0,l.level-1).some(x=>x.bestScore===null||x.bestScore<16);card.append(b);grid.append(card)}wrapper.append(grid,button('Aggiorna progressi account',home),button('Torna all’allenamento',back))},home)}
 function start(level){run(async()=>{session=await api.start(level);if(signal?.aborted)return;answers=[];question()},()=>start(level))}
 function question(){const i=answers.length;if(i===20)return review();const q=session.questions[i];screen('Domanda '+(i+1)+'/20');const p=el('progress');p.max=20;p.value=i;p.setAttribute('aria-label','Domande completate');wrapper.append(p,el('p',q.prompt));const grid=el('div');grid.className='academy-choices';q.options.forEach((option,index)=>grid.append(button(option,()=>{if(busy||answers.length!==i)return;answers.push(index);question()})));wrapper.append(grid);if(i>0)wrapper.append(button('Modifica risposta precedente',()=>{answers.pop();question()}));wrapper.append(button('Abbandona valutazione',home))}
 function review(){screen('Conferma le risposte');wrapper.append(el('p','20/20 risposte inserite. Il punteggio sarà calcolato dal server.'));wrapper.append(button('Invia risposte',submit),button('Modifica ultima risposta',()=>{answers.pop();question()}),button('Abbandona valutazione',home))}
 function submit(){const payload=[...answers],id=session.sessionId;run(async()=>{const receipt=await api.submit(id,payload);if(signal?.aborted)return;screen(receipt.passed?'Livello superato':'Livello da ripetere');wrapper.append(el('p',receipt.score+'/20'),el('p','Risultato registrato. Ricevuta: '+receipt.attemptId),button('Torna ai livelli registrati',home),button('Torna all’allenamento',back))},submit)}
 home();
}
