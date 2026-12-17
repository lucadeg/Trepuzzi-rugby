import {RULES} from './domain.mjs';
export function nextDue(state){
 const clock=state.matchClock;if(!clock)return null;
 let due=Infinity;
 for(const zones of Object.values(state.hands??{})){const t=clock.start+(zones.processed??0)*RULES.drawMs;if(t<clock.end)due=Math.min(due,t);}
 for(const card of Object.values(state.cards??{}))if(card.status==='armed')due=Math.min(due,card.expiresAt);
 return Number.isSafeInteger(due)?due:null;
}
