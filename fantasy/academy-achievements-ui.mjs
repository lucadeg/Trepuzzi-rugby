import {achievementSummary,setStudyGoal} from './academy-achievements.mjs';
function el(tag,text){const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n}
function button(label,fn){const b=el('button',label);b.type='button';b.addEventListener('click',fn);return b}
function meter(value,total,label){const p=el('progress');p.max=total;p.value=value;p.setAttribute('aria-label',label);return p}
export function renderAchievementMenu(root,{scores,practice,state,open}){
 const s=achievementSummary(scores,practice,state);
 const section=el('section');section.className='academy-achievement-menu';
 section.append(el('h4','Traguardi formativi'),el('p',s.earned+'/'+s.badges.length+' badge attivi · '+s.studyDays+'/'+s.goal+' giorni di allenamento questa settimana'),meter(Math.min(s.studyDays,s.goal),s.goal,'Obiettivo settimanale'),button('Badge e obiettivi',open));
 root.append(section)
}
export function renderAchievements(root,{scores,practice,state,storage,onChange,back}){
 root.replaceChildren();
 const h=el('h3','Badge e obiettivi');h.tabIndex=-1;root.append(h);
 const s=achievementSummary(scores,practice,state);
 root.append(el('p','Traguardi didattici locali. Non costituiscono qualifiche, premi, crediti o classifiche ufficiali.'),el('p',s.earned+'/'+s.badges.length+' badge attivi'));
 const goal=el('article');goal.className='academy-goal';
 goal.append(el('h4','Obiettivo settimanale'),el('p','Settimana dal '+s.week+' · '+s.studyDays+'/'+s.goal+' giorni di allenamento'),meter(Math.min(s.studyDays,s.goal),s.goal,'Giorni di allenamento'),el('p',s.goalReached?'Obiettivo raggiunto.':'Completa un allenamento in giorni distinti per avanzare.'));
 const label=el('label','Giorni di allenamento desiderati');const select=el('select');for(const n of [3,5,7]){const opt=el('option',n+' giorni');opt.value=String(n);opt.selected=n===s.goal;select.append(opt)}label.append(select);goal.append(label);
 goal.append(button('Salva obiettivo',()=>{const r=setStudyGoal(storage,state,Number(select.value));onChange(r.state);renderAchievements(root,{scores,practice,state:r.state,storage,onChange,back});const status=el('p',r.persisted?'Obiettivo salvato nel browser.':'Obiettivo aggiornato solo per questa visita.');status.setAttribute('role','status');root.append(status)}));
 root.append(goal);
 const grid=el('div');grid.className='academy-levels academy-badge-grid';
 for(const b of s.badges){const card=el('article');card.className=b.earned?'academy-badge earned':'academy-badge';const mark=el('span',b.earned?'Raggiunto':'Da raggiungere');mark.className='academy-badge-status';card.append(mark,el('h4',b.title),el('p',b.description),meter(b.value,b.target,b.title),el('p',b.value+'/'+b.target));grid.append(card)}
 root.append(grid,button('Torna ai livelli',back));h.focus()
}
