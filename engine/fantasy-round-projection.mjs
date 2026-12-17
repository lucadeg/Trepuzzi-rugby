import {createHash} from 'node:crypto';
import {scoreActions} from './fantasy-scoring.mjs';
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const fail=code=>{throw Object.assign(new Error(code),{code});};
export function projectRound({roundId,rulesVersion,rules,events,lineups}){
 if(typeof roundId!=='string'||typeof rulesVersion!=='string'||!Array.isArray(rules)||!Array.isArray(events)||!Array.isArray(lineups))fail('INVALID_PROJECTION');
 const orderedRules=rules.map(({id,points})=>({id,points})).sort((a,b)=>cmp(a.id,b.id));
 const orderedEvents=events.map(({key,revision,second,status,playerId,action,quantity})=>({key,revision,second,status,playerId,action,quantity})).sort((a,b)=>cmp(a.key,b.key)||a.revision-b.revision);
 scoreActions({rules:orderedRules,events:orderedEvents});
 const users=new Set(),results=[],inputs=[];
 for(const l of [...lineups].sort((a,b)=>cmp(a.userId,b.userId))){
  if(typeof l.userId!=='string'||typeof l.id!=='string'||users.has(l.userId)||!Array.isArray(l.picks)||l.picks.length!==15||!Array.isArray(l.cards))fail('INVALID_LINEUP');
  users.add(l.userId);
  const picks=l.picks.map(({playerId,slot,captain})=>({playerId,slot,captain})).sort((a,b)=>a.slot-b.slot);
  if(new Set(picks.map(p=>p.playerId)).size!==15||picks.some((p,i)=>typeof p.playerId!=='string'||p.slot!==i+1||typeof p.captain!=='boolean')||picks.filter(p=>p.captain).length!==1)fail('INVALID_PICKS');
  const cards=l.cards.map(({id,playerId,actions,start,end,multiplier})=>({id,playerId,actions:[...actions].sort(cmp),start,end,multiplier})).sort((a,b)=>cmp(a.id,b.id));
  if(cards.some(c=>!picks.some(p=>p.playerId===c.playerId)))fail('INVALID_CARD_OWNER');
  scoreActions({rules:orderedRules,events:[],cards});
  // Resolve revisions globally before filtering by player; a correction may change player.
  const latest=new Map();for(const e of orderedEvents)latest.set(e.key,e);
  const players=picks.map(p=>({playerId:p.playerId,...scoreActions({rules:orderedRules,events:[...latest.values()].filter(e=>e.playerId===p.playerId),cards:cards.filter(c=>c.playerId===p.playerId)})}));
  const units=players.reduce((n,p)=>n+Math.round(p.total*100000),0);if(!Number.isSafeInteger(units))fail('SCORE_OVERFLOW');
  results.push({userId:l.userId,lineupId:l.id,total:units/100000,players});
  inputs.push({userId:l.userId,id:l.id,picks,cards});
 }
 const sourceDigest=createHash('sha256').update(JSON.stringify({roundId,rulesVersion,rules:orderedRules,events:orderedEvents,lineups:inputs})).digest('hex');
 return {roundId,rulesVersion,sourceDigest,results};
}
