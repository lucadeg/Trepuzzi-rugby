import {LESSONS,SCENARIOS} from './academy-visual-data.mjs';
import {shuffle} from './academy-engine.mjs';
export function createRefereeAttempt(rng=Math.random){return {items:shuffle(SCENARIOS,rng).map(s=>({scenario:s,order:shuffle([0,1,2,3],rng)})),answers:[]}}
export function refereeAnswer(attempt,index){if(!Number.isInteger(index)||index<0||index>3||attempt.answers.length>=attempt.items.length)throw Error('Decisione non valida');const {scenario,order}=attempt.items[attempt.answers.length];const chosen=order[index];return {...attempt,answers:[...attempt.answers,{id:scenario.id,chosen,correct:chosen===scenario.correct}]}}
export function refereeResult(attempt){return {score:attempt.answers.filter(a=>a.correct).length,total:attempt.items.length,complete:attempt.answers.length===attempt.items.length}}
const NS='http://www.w3.org/2000/svg';
function el(tag,text){const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n}
function svg(tag,attrs={},text){const n=document.createElementNS(NS,tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,String(v));if(text!==undefined)n.textContent=text;return n}
function button(label,fn){const b=el('button',label);b.type='button';b.addEventListener('click',fn);return b}
function heading(root,text){root.replaceChildren();const h=el('h3',text);h.tabIndex=-1;root.append(h);return h}
function sourceLink(lesson){const a=el('a','Consulta la legge '+lesson.law+' su World Rugby');a.href=lesson.source;a.target='_blank';a.rel='noopener noreferrer';return a}
export function renderDiagram(lesson,step,{assessment=false}={}){
 const stage=lesson.stages[step];if(!stage)throw Error('Fase non valida');
 const figure=el('figure');figure.className='academy-diagram';
 const image=svg('svg',{viewBox:'0 0 640 420',role:'img','aria-label':assessment?'Schema orientativo della situazione: '+lesson.title:lesson.title+' – '+stage.title+'. '+stage.description});
 const x=v=>40+v*5.6,y=v=>40+v*3.4;
 image.append(svg('rect',{x:40,y:40,width:560,height:340,rx:4,fill:'#16563a',stroke:'#fff','stroke-width':2}),svg('rect',{x:x(0),y:40,width:56,height:340,fill:'#12452f'}),svg('rect',{x:x(90),y:40,width:56,height:340,fill:'#12452f'}));
 for(const v of [10,50,90])image.append(svg('line',{x1:x(v),y1:40,x2:x(v),y2:380,stroke:'#bde4ce','stroke-width':1.5}));
 image.append(svg('text',{x:320,y:22,'text-anchor':'middle',fill:'#fff','font-size':16},'Attacco A →'));
 for(const l of stage.lines){
  const color=l.kind==='mark'?'#ffcf39':l.kind==='arrow'?'#fff':l.kind==='bind'?'#f4b0ba':'#e5f5ec';
  image.append(svg('line',{x1:x(l.x1),y1:y(l.y1),x2:x(l.x2),y2:y(l.y2),stroke:color,'stroke-width':l.kind==='bind'?8:2.5,...(l.kind==='mark'?{'stroke-dasharray':'7 5'}:{})}));
  if(l.kind==='arrow'){const angle=Math.atan2(y(l.y2)-y(l.y1),x(l.x2)-x(l.x1));const px=x(l.x2),py=y(l.y2);const d=12;image.append(svg('path',{d:'M '+(px-d*Math.cos(angle-.5))+' '+(py-d*Math.sin(angle-.5))+' L '+px+' '+py+' L '+(px-d*Math.cos(angle+.5))+' '+(py-d*Math.sin(angle+.5)),stroke:color,'stroke-width':3,fill:'none'}))}
 }
 for(const p of stage.players){
  const group=svg('g');group.append(p.team==='A'?svg('circle',{cx:x(p.x),cy:y(p.y),r:13,fill:'#ffcf39',stroke:'#111827','stroke-width':2}):svg('rect',{x:x(p.x)-12,y:y(p.y)-12,width:24,height:24,rx:3,fill:'#f2f5ff',stroke:'#111827','stroke-width':2}));
  group.append(svg('text',{x:x(p.x),y:y(p.y)+4,'text-anchor':'middle','font-size':11,'font-weight':700,fill:'#111827'},p.team+p.label));image.append(group)
 }
 if(stage.ball)image.append(svg('ellipse',{cx:x(stage.ball.x)+9,cy:y(stage.ball.y)+11,rx:8,ry:4,fill:'#fff',stroke:'#111827','stroke-width':1.5,transform:'rotate(-30 '+(x(stage.ball.x)+9)+' '+(y(stage.ball.y)+11)+')'}));
 figure.append(image);
 const legend=el('figcaption','Cerchi A: squadra in attacco · quadrati B: difesa · ovale: pallone · linea tratteggiata: riferimento. Schema non in scala.');
 figure.append(legend);return figure
}
export function renderVisualMenu(root,{back,onVisit=()=>{}}){
 const h=heading(root,'Formazione visiva');root.append(el('p','Nove lezioni illustrate, con due fasi ciascuna. Gli schemi mostrano posizioni e regole, non tecniche fisiche di contatto.'));
 const grid=el('div');grid.className='academy-levels';
 for(const lesson of LESSONS){const card=el('article');card.append(el('h4',lesson.title),el('p','Legge '+lesson.law+' · '+lesson.stages.length+' fasi'),button('Apri lezione: '+lesson.title,()=>renderLesson(root,lesson.id,0,()=>renderVisualMenu(root,{back,onVisit}),onVisit)));grid.append(card)}
 root.append(grid,button('Torna ai livelli',back));h.focus()
}
export function renderLesson(root,id,step,back,onVisit=()=>{}){
 const lesson=LESSONS.find(l=>l.id===id);if(!lesson||!Number.isInteger(step)||step<0||step>=lesson.stages.length)throw Error('Lezione non valida');
 const stage=lesson.stages[step];onVisit(id,step);const h=heading(root,lesson.title);root.append(el('p','Fase '+(step+1)+'/'+lesson.stages.length),el('h4',stage.title),renderDiagram(lesson,step),el('p',stage.description),sourceLink(lesson));
 const controls=el('div');controls.className='academy-visual-controls';
 const prev=button('Fase precedente',()=>renderLesson(root,id,step-1,back,onVisit));prev.disabled=step===0;
 const next=button('Fase successiva',()=>renderLesson(root,id,step+1,back,onVisit));next.disabled=step===lesson.stages.length-1;
 controls.append(prev,next,button('Tutte le lezioni',back));root.append(controls);h.focus()
}
export function renderReferee(root,{back,onComplete=()=>{}}){
 let attempt=createRefereeAttempt(),feedback=false,done=false;
 function question(){const i=attempt.answers.length-(feedback?1:0),entry=attempt.items[i],{scenario:s,order}=entry,lesson=LESSONS.find(l=>l.id===s.lesson);
 const h=heading(root,'Simulatore arbitrale · Caso '+(i+1)+'/'+attempt.items.length);
 root.append(el('p','Valuta la situazione descritta. Lo schema è orientativo; le condizioni testuali determinano la decisione.'),renderDiagram(lesson,s.step,{assessment:true}),el('p',s.prompt));
 const choices=el('div');choices.className='academy-choices';for(const [index,opt] of order.entries()){const b=button(s.options[opt],()=>{if(feedback||done||attempt.answers.length!==i)return;attempt=refereeAnswer(attempt,index);feedback=true;question()});if(feedback){b.disabled=true;if(opt===s.correct)b.textContent+=' · Decisione corretta';else if(opt===attempt.answers.at(-1).chosen)b.textContent+=' · La tua decisione'}choices.append(b)}root.append(choices);
 if(feedback){const card=el('article');card.setAttribute('role','status');card.append(el('h4',attempt.answers.at(-1).correct?'Decisione corretta':'Decisione da rivedere'),el('p',s.explanation),sourceLink(lesson));root.append(card,button(i+1===attempt.items.length?'Risultato':'Prossimo caso',()=>{if(!feedback||done)return;feedback=false;if(attempt.answers.length===attempt.items.length)finish();else question()}))}
 root.append(button('Abbandona simulazione',back));h.focus()
 }
 function finish(){if(done)return;done=true;onComplete(attempt);const r=refereeResult(attempt),h=heading(root,'Simulazione completata');root.append(el('p',r.score+'/'+r.total+' decisioni corrette'),el('p','Esercitazione didattica locale, non una qualifica arbitrale. Nessun premio o avanzamento dei livelli.'));for(const a of attempt.answers.filter(a=>!a.correct)){const s=SCENARIOS.find(s=>s.id===a.id),card=el('article');card.append(el('h4',s.prompt),el('p','Decisione corretta: '+s.options[s.correct]),el('p',s.explanation));root.append(card)}root.append(button('Ripeti simulazione',()=>renderReferee(root,{back,onComplete})),button('Torna ai livelli',back));h.focus()}
 question()
}
