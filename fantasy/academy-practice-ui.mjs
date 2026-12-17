import {answer} from './academy-engine.mjs';
import {calendarKeys,newPractice,practiceSummary,completePractice} from './academy-practice.mjs';
import {SOURCE} from './academy-bank.mjs';
const names={daily:'Quiz giornaliero',weekly:'Challenge settimanale',review:'Ripasso adattivo'};
function el(tag,text){const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n}
function btn(label,fn){const b=el('button',label);b.type='button';b.addEventListener('click',fn);return b}
export function renderPracticeMenu(root,{state,scores,start,statistics}){
 const section=el('section');section.className='academy-practice-menu';section.append(el('h4','Allenamento intelligente'));
 const {daily,weekly}=calendarKeys(),summary=practiceSummary(state,scores);
 const grid=el('div');grid.className='academy-levels';
 for(const [kind,total,period,desc] of [['daily',5,daily,'Cinque quesiti base ogni giorno.'],['weekly',15,weekly,'Quindici quesiti base ogni settimana, da lunedì.'],['review',Math.min(10,summary.pending),null,'Rivedi le risposte errate più frequenti.']]){
  const card=el('article');card.append(el('h5',names[kind]),el('p',desc));
  if(period){card.append(el('p','Periodo: '+period));const prev=state.challenges[kind];card.append(el('p',prev?.period===period?'Miglior risultato locale: '+prev.score+'/'+total:'Non completato nel periodo corrente.'))}
  else card.append(el('p',summary.pending+' quesiti da ripassare.'));
  const b=btn('Avvia '+names[kind].toLowerCase(),()=>start(kind));b.disabled=total===0;card.append(b);grid.append(card)
 }
 section.append(grid,btn('Statistiche per argomento',statistics),el('p','Queste modalità non sbloccano livelli, premi o qualifiche. I risultati restano nel browser.'));root.append(section);
}
export function renderPracticeStats(root,{state,scores,back}){
 root.replaceChildren();const h=el('h3','Statistiche di allenamento');h.tabIndex=-1;root.append(h);
 const s=practiceSummary(state,scores);
 root.append(el('p',s.seen+'/'+s.available+' quesiti affrontati nei livelli accessibili · '+s.pending+' da ripassare.'));
 const list=el('div');list.className='academy-levels';
 for(const x of s.byLaw){const card=el('article');card.append(el('h4','Legge '+x.law),el('p',x.seen+'/'+x.available+' quesiti affrontati'),el('p',x.attempts?Math.round(100*x.correct/x.attempts)+'% risposte corrette su '+x.attempts+' tentativi':'Nessun tentativo'),el('p',x.pending+' da ripassare'));list.append(card)}
 root.append(list,btn('Torna ai livelli',back));h.focus()
}
export function renderPractice(root,{kind,state,scores,storage,onComplete,back}){
 let attempt=newPractice(kind,state,scores),feedback=false,done=false;
 function screen(text){root.replaceChildren();const h=el('h3',text);h.tabIndex=-1;root.append(h);return h}
 if(!attempt.questions.length){const h=screen(names[kind]);root.append(el('p','Nessun errore da ripassare.'),btn('Torna ai livelli',back));h.focus();return}
 function question(){const total=attempt.questions.length,i=attempt.answers.length-(feedback?1:0);const {q,order}=attempt.questions[i],h=screen(names[kind]+' · Domanda '+(i+1)+'/'+total);const p=el('progress');p.max=total;p.value=attempt.answers.length;p.setAttribute('aria-label','Domande completate');root.append(p,el('p',q.question));const choices=el('div');choices.className='academy-choices';for(const [index,option] of order.entries()){const b=btn(q.options[option],()=>{if(feedback||done||attempt.answers.length!==i)return;attempt=answer(attempt,index);feedback=true;question()});if(feedback){b.disabled=true;if(option===q.correct)b.textContent+=' · Risposta corretta';else if(option===attempt.answers.at(-1).chosen)b.textContent+=' · La tua risposta'}choices.append(b)}root.append(choices);
 if(feedback){const card=el('article');card.setAttribute('role','status');card.append(el('h4',attempt.answers.at(-1).correct?'Risposta corretta':'Risposta errata'),el('p',q.explanation));const a=el('a','Consulta la fonte ufficiale');a.href=q.source??SOURCE;a.target='_blank';a.rel='noopener noreferrer';card.append(a);root.append(card,btn(i+1===total?'Risultato':'Prossima domanda',()=>{if(!feedback||done)return;feedback=false;if(attempt.answers.length===total)finish();else question()}))}
 root.append(btn('Abbandona allenamento',back));h.focus()
 }
 function finish(){if(done)return;done=true;const r=completePractice(storage,state,attempt);onComplete(r.state);const h=screen('Allenamento completato');root.append(el('p',r.score+'/'+r.total+' · '+Math.round(r.score/r.total*100)+'%'),el('p',r.persisted?'Risultato locale salvato.':'Risultato disponibile soltanto durante questa visita.'),el('p','Nessun avanzamento di livello o premio ufficiale.'),btn('Torna ai livelli',back));h.focus()}
 question()
}
