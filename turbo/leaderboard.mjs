import {SCORING} from './catalog.mjs';
const cents=n=>{if(!Number.isFinite(n))throw Error('INVALID_SCORE');const v=Math.round(n*100);if(!Number.isSafeInteger(v))throw Error('INVALID_SCORE');return v};
const empty=()=>({base:0,buff:0,malus:0,bonus:0,total:0,events:0});
function add(row,raw,adjusted,bonus){row.base+=raw;row.buff+=Math.max(0,adjusted-raw);row.malus+=Math.min(0,adjusted-raw);row.bonus+=bonus;row.total+=adjusted+bonus;row.events++;if(!Object.values(row).every(Number.isSafeInteger))throw Error('SCORE_OVERFLOW')}
function format(row){return Object.fromEntries(Object.entries(row).map(([k,v])=>[k,k==='events'?v:v/100]))}
export function leaderboard(state,entries,actor){
 if(!Object.hasOwn(state.rosters,actor))throw Error('FORBIDDEN');
 const events=new Map(entries.filter(e=>e.kind==='event').map(e=>[e.id,e.payload]));
 const participants=new Map(Object.keys(state.rosters).map(id=>[id,empty()]));
 const players=new Map();const seen=new Set();
 for(const x of state.ledger){const event=events.get(x.eventId),row=participants.get(x.participantId),key=JSON.stringify([x.participantId,x.eventId]);if(!event||!row||!Object.hasOwn(SCORING,event.type)||seen.has(key))throw Error('LEDGER_INTEGRITY');seen.add(key);const raw=cents(SCORING[event.type]*event.quantity),adjusted=cents(x.base),bonus=cents(x.bonus);if(cents(x.total)!==adjusted+bonus)throw Error('LEDGER_INTEGRITY');add(row,raw,adjusted,bonus);if(x.participantId===actor){if(!players.has(x.playerId))players.set(x.playerId,{providerPlayerId:x.providerPlayerId,score:empty()});add(players.get(x.playerId).score,raw,adjusted,bonus)}}
 for(const id of state.rosters[actor].active??[]){if(!players.has(id))players.set(id,{providerPlayerId:state.targets[id]?.providerPlayerId??null,score:empty()})}
 const ranked=[...participants].sort((a,b)=>b[1].total-a[1].total||(a[0]<b[0]?-1:a[0]>b[0]?1:0));let rank=0,last;
 const standings=ranked.map(([participantId,row],i)=>{if(row.total!==last)rank=i+1;last=row.total;return {participantId,rank,total:row.total/100}});
 return {standings,own:{participantId:actor,...format(participants.get(actor)),players:[...players].sort((a,b)=>b[1].score.total-a[1].score.total||(a[0]<b[0]?-1:1)).map(([playerId,p])=>({playerId,providerPlayerId:p.providerPlayerId,...format(p.score)}))}};
}
