import {QUESTIONS,VERSION,PERIODIC_QUESTIONS} from './academy-catalog.mjs';
import {shuffle,unlocked} from './academy-engine.mjs';
const KEY='trepuzzi-academy-practice:'+VERSION;
const validIds=new Set(QUESTIONS.map(q=>q.id));
const isDay=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+'T00:00:00Z'))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s;
const integer=n=>Number.isSafeInteger(n)&&n>=0&&n<=1000000;
export function calendarKeys(date=new Date()){
 const parts=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Rome',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(date).map(x=>[x.type,x.value]));
 const day=parts.year+'-'+parts.month+'-'+parts.day;
 const monday=new Date(day+'T00:00:00Z');monday.setUTCDate(monday.getUTCDate()-((monday.getUTCDay()+6)%7));
 return {daily:day,weekly:monday.toISOString().slice(0,10)};
}
export function normalize(raw){
 const history={},challenges={};
 for(const [id,x] of Object.entries(raw?.history??{})){
  if(!validIds.has(id)||!x||!integer(x.attempts)||!integer(x.correct)||x.attempts<1||x.correct>x.attempts||typeof x.lastCorrect!=='boolean'||!isDay(x.lastDay))continue;
  history[id]={attempts:x.attempts,correct:x.correct,lastCorrect:x.lastCorrect,lastDay:x.lastDay};
 }
 for(const kind of ['daily','weekly']){
  const x=raw?.challenges?.[kind],total=kind==='daily'?5:15;
  if(x&&isDay(x.period)&&Number.isInteger(x.score)&&x.score>=0&&x.score<=total&&x.total===total)challenges[kind]={period:x.period,score:x.score,total};
 }
 return {history,challenges};
}
export function readPractice(storage){try{return normalize(JSON.parse(storage.getItem(KEY)||'{}'))}catch{return normalize(null)}}
function persist(storage,state){try{storage.setItem(KEY,JSON.stringify(state));return {state,persisted:true}}catch{return {state,persisted:false}}}
function seedRng(str){let s=2166136261;for(const c of str){s=Math.imul(s^c.charCodeAt(0),16777619)>>>0}return ()=>{s=(s+0x6D2B79F5)>>>0;let x=s;x=Math.imul(x^x>>>15,x|1);x^=x+Math.imul(x^x>>>7,x|61);return ((x^x>>>14)>>>0)/4294967296}}
export function eligibleQuestions(scores){return QUESTIONS.filter(q=>unlocked(q.level,scores))}
export function newPractice(kind,state,scores,date=new Date(),rng=Math.random){
 if(!['review','daily','weekly'].includes(kind))throw Error('Modalità non valida');
 const keys=calendarKeys(date),period=kind==='review'?keys.daily:keys[kind],eligible=eligibleQuestions(scores);let picked;
 if(kind==='review'){
  picked=eligible.filter(q=>state.history[q.id]&&!state.history[q.id].lastCorrect).sort((a,b)=>{const x=state.history[a.id],y=state.history[b.id];return (y.attempts-y.correct)-(x.attempts-x.correct)||x.lastDay.localeCompare(y.lastDay)||a.id.localeCompare(b.id)}).slice(0,10);
 }else{
  // Fixed public challenge from level 1, same for all learners on the same Rome calendar period.
  const seeded=seedRng(VERSION+':'+kind+':'+period);
  picked=shuffle(PERIODIC_QUESTIONS.filter(q=>q.level===1),seeded).slice(0,kind==='daily'?5:15);
 }
 return {kind,period,questions:picked.map(q=>({q,order:shuffle([0,1,2,3],rng)})),answers:[]};
}
export function practiceSummary(state,scores){
 const pool=eligibleQuestions(scores),byLaw=new Map();
 for(const q of pool){
  const row=byLaw.get(q.law)??{law:q.law,available:0,seen:0,attempts:0,correct:0,pending:0};row.available++;
  const h=state.history[q.id];if(h){row.seen++;row.attempts+=h.attempts;row.correct+=h.correct;if(!h.lastCorrect)row.pending++}
  byLaw.set(q.law,row);
 }
 const seen=pool.filter(q=>state.history[q.id]).length,pending=pool.filter(q=>state.history[q.id]&&!state.history[q.id].lastCorrect).length;
 return {available:pool.length,seen,pending,byLaw:[...byLaw.values()].sort((a,b)=>b.pending-a.pending||a.law-b.law)};
}
export function completePractice(storage,state,attempt,date=new Date()){
 if(!attempt||!['level','review','daily','weekly'].includes(attempt.kind??'level')||!Array.isArray(attempt.questions)||!attempt.questions.length||attempt.answers.length!==attempt.questions.length)throw Error('Tentativo incompleto');
 const kind=attempt.kind??'level',total=attempt.questions.length;
 if((kind==='daily'&&total!==5)||(kind==='weekly'&&total!==15)||(kind==='level'&&total!==20)||(kind==='review'&&total>10))throw Error('Tentativo non valido');
 const next=normalize(state),day=calendarKeys(date).daily,seen=new Set();let score=0;
 for(let i=0;i<total;i++){const a=attempt.answers[i],q=attempt.questions[i].q;if(!validIds.has(q.id)||seen.has(q.id)||a.id!==q.id||!Number.isInteger(a.chosen)||a.chosen<0||a.chosen>3||a.correct!==(a.chosen===q.correct))throw Error('Risposta non valida');seen.add(q.id);const h=next.history[q.id]??{attempts:0,correct:0};if(h.attempts>=1000000)continue;next.history[q.id]={attempts:h.attempts+1,correct:h.correct+(a.correct?1:0),lastCorrect:a.correct,lastDay:day};}
 score=attempt.answers.filter(a=>a.correct).length;
 if(kind==='daily'||kind==='weekly'){
  if(!isDay(attempt.period))throw Error('Periodo non valido');
  const current=next.challenges[kind];
  if(!current||current.period<attempt.period||(current.period===attempt.period&&score>current.score))next.challenges[kind]={period:attempt.period,score,total};
 }
 return {...persist(storage,next),score,total};
}
