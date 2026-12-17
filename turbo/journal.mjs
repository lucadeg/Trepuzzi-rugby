import {applyEvent,activate,tickDraw,tickExpiry} from './engine.mjs';
import {createHash} from 'node:crypto';
function rng(seed){let i=0;return ()=>createHash('sha256').update(JSON.stringify([seed,i++])).digest().readUInt32BE(0)/2**32;}
function canonical(v){if(v===null||typeof v==='string'||typeof v==='boolean'||(typeof v==='number'&&Number.isFinite(v)))return JSON.stringify(v);if(Array.isArray(v))return '['+v.map(canonical).join(',')+']';if(v&&typeof v==='object'&&Object.getPrototypeOf(v)===Object.prototype)return '{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}';throw Error('NON_SERIALIZABLE');}
export function digestState(state){return createHash('sha256').update(canonical(state)).digest('hex');}
export function replayJournal(baseline,entries){
 if(baseline.eventIds.length||baseline.ledger.length)throw Error('BASELINE_NOT_EMPTY');
 const ids=new Map();
 for(const e of entries){if(typeof e.id!=='string'||!e.id||!Number.isSafeInteger(e.timestamp)||!['event','activate','draw','expiry'].includes(e.kind))throw Error('INVALID_ENTRY');const key=canonical(e);if(ids.has(e.id)&&ids.get(e.id).key!==key)throw Error('JOURNAL_CONFLICT');ids.set(e.id,{key,e});}
 const order={draw:0,expiry:1,activate:2,event:3};
 return [...ids.values()].map(x=>x.e).sort((a,b)=>a.timestamp-b.timestamp||order[a.kind]-order[b.kind]||(a.id<b.id?-1:a.id>b.id?1:0)).reduce((s,e)=>{
 if(e.kind==='event')return applyEvent(s,{...e.payload,id:e.id,timestamp:e.timestamp});
 if(e.kind==='expiry')return tickExpiry(s,e.timestamp);
 if(typeof e.seed!=='string'||!e.seed)throw Error('MISSING_SEED');
 const command={...e.payload,now:e.timestamp,random:rng(e.seed)};
 return e.kind==='draw'?tickDraw(s,command):activate(s,command);
 },baseline);
}
