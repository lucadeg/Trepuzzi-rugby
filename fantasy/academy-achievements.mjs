import {QUESTIONS,VERSION} from './academy-catalog.mjs';
import {LESSONS,SCENARIOS,VISUAL_VERSION} from './academy-visual-data.mjs';
import {calendarKeys,normalize} from './academy-practice.mjs';
const KEY='trepuzzi-academy-achievements:'+VERSION+':'+VISUAL_VERSION;
const known=new Set(LESSONS.map(l=>l.id));
const validDay=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+'T00:00:00Z'))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s;
const int=(n,max)=>Number.isInteger(n)&&n>=0&&n<=max;
export function normalizeAchievements(raw){
 const stages={};
 for(const l of LESSONS){const a=raw?.stages?.[l.id];if(Array.isArray(a)){const valid=[...new Set(a.filter(x=>int(x,l.stages.length-1)))].sort((a,b)=>a-b);if(valid.length)stages[l.id]=valid}}
 const refereeBest=int(raw?.refereeBest,SCENARIOS.length)?raw.refereeBest:null;
 const goal=[3,5,7].includes(raw?.goal)?raw.goal:3;
 const days=Array.isArray(raw?.days)?[...new Set(raw.days.filter(validDay))].sort().slice(-366):[];
 return {stages,refereeBest,goal,days}
}
export function readAchievements(storage){try{return normalizeAchievements(JSON.parse(storage.getItem(KEY)||'{}'))}catch{return normalizeAchievements(null)}}
function write(storage,state){try{storage.setItem(KEY,JSON.stringify(state));return {state,persisted:true}}catch{return {state,persisted:false}}}
export function visitStage(storage,state,id,step){
 const l=LESSONS.find(x=>x.id===id);if(!l||!int(step,l.stages.length-1))throw Error('Fase non valida');
 const next=normalizeAchievements(state);next.stages[id]=[...new Set([...(next.stages[id]??[]),step])].sort((a,b)=>a-b);return write(storage,next)
}
export function recordReferee(storage,state,attempt){
 if(!attempt||!Array.isArray(attempt.answers)||attempt.answers.length!==SCENARIOS.length)throw Error('Simulazione incompleta');
 const seen=new Set();let score=0;
 for(const a of attempt.answers){const s=SCENARIOS.find(x=>x.id===a.id);if(!s||seen.has(a.id)||!int(a.chosen,3)||a.correct!==(a.chosen===s.correct))throw Error('Decisione non valida');seen.add(a.id);score+=Number(a.correct)}
 const next=normalizeAchievements(state);next.refereeBest=Math.max(next.refereeBest??0,score);return write(storage,next)
}
export function recordStudyDay(storage,state,date=new Date()){
 const next=normalizeAchievements(state);next.days=[...new Set([...next.days,calendarKeys(date).daily])].sort().slice(-366);return write(storage,next)
}
export function setStudyGoal(storage,state,goal){
 if(![3,5,7].includes(goal))throw Error('Obiettivo non valido');
 return write(storage,{...normalizeAchievements(state),goal})
}
export function achievementSummary(scores,practice,state,date=new Date()){
 const s=normalizeAchievements(state),p=normalize(practice),keys=calendarKeys(date);
 let levels=0;for(let i=1;i<=5;i++){if(!int(scores?.[i],20)||scores[i]<16)break;levels++}
 const seen=QUESTIONS.filter(q=>p.history[q.id]).length,correct=QUESTIONS.filter(q=>p.history[q.id]?.lastCorrect).length;
 const lessons=LESSONS.filter(l=>s.stages[l.id]?.length===l.stages.length).length,stages=Object.values(s.stages).reduce((n,a)=>n+a.length,0);
 const totalStages=LESSONS.reduce((n,l)=>n+l.stages.length,0);
 const daily=p.challenges.daily?.period===keys.daily?p.challenges.daily.score:0,weekly=p.challenges.weekly?.period===keys.weekly?p.challenges.weekly.score:0;
 const studyDays=s.days.filter(d=>d>=keys.weekly&&d<=keys.daily).length;
 const badge=(id,title,description,value,target)=>({id,title,description,value:Math.min(value,target),target,earned:value>=target});
 const badges=[
 badge('first','Prima meta','Supera il primo livello.',levels,1),
 badge('three','Terza linea','Supera tre livelli consecutivi.',levels,3),
 badge('five','Percorso completo','Supera tutti i cinque livelli.',levels,5),
 badge('perfect','Precisione','Ottieni 20/20 in un livello superato.',Array.from({length:levels},(_,i)=>scores[i+1]).includes(20)?1:0,1),
 badge('explorer','Esploratore','Affronta 25 quesiti distinti.',seen,25),
 badge('half','Metà campo','Affronta 50 quesiti distinti.',seen,50),
 badge('all','Catalogo esplorato','Affronta tutti i quesiti del catalogo.',seen,QUESTIONS.length),
 badge('mastery','Conoscenza consolidata','Ultima risposta corretta su tutti i quesiti.',correct,QUESTIONS.length),
 badge('visual','Lettore del gioco','Visita tutte le fasi delle nove lezioni.',stages,totalStages),
 badge('referee','Decisioni sicure','Ottieni almeno 12/15 nel simulatore.',s.refereeBest??0,12),
 badge('referee-perfect','Simulazione perfetta','Ottieni 15/15 nel simulatore.',s.refereeBest??0,15),
 badge('daily','Sfida del giorno','Ottieni 5/5 oggi; si rinnova ogni giorno.',daily,5),
 badge('weekly','Sfida della settimana','Ottieni almeno 12/15 questa settimana.',weekly,12),
 badge('habit','Costanza','Completa allenamenti in tre giorni distinti della settimana.',studyDays,3)
 ];
 return {badges,earned:badges.filter(x=>x.earned).length,levels,seen,correct,lessons,stages,totalStages,studyDays,goal:s.goal,goalReached:studyDays>=s.goal,week:keys.weekly}
}
