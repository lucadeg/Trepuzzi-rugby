import {applyEvent} from './engine.mjs';
export function canonicalEvents(events){
 const ids=new Map();
 for(const e of events){if(typeof e.id!=='string'||!e.id||!Number.isSafeInteger(e.timestamp)||typeof e.playerId!=='string'||typeof e.type!=='string'||!Number.isFinite(e.quantity)||e.quantity<=0)throw Error('INVALID_EVENT');
 const key=JSON.stringify([e.timestamp,e.playerId,e.type,e.quantity]);if(ids.has(e.id)&&ids.get(e.id).key!==key)throw Error('EVENT_ID_CONFLICT');ids.set(e.id,{key,event:e});}
 return [...ids.values()].map(x=>x.event).sort((a,b)=>a.timestamp-b.timestamp||(a.id<b.id?-1:a.id>b.id?1:0));
}
export function replayEvents(baseline,events){
 if(baseline.eventIds.length||baseline.ledger.length)throw Error('BASELINE_NOT_EMPTY');
 return canonicalEvents(events).reduce(applyEvent,baseline);
}
