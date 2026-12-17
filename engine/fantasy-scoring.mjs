// Pure scoring kernel. Inputs must be authorized and persisted by the server.
const SCALE=100000;
function fail(code){throw Object.assign(new Error(code),{code});}
function fixed(n){if(typeof n!=='number'||!Number.isFinite(n)||Math.abs(n)>1e6)fail('INVALID_NUMBER');return Math.round(n*SCALE);}
export function scoreActions({rules,events,cards=[]}){
 if(!Array.isArray(rules)||!Array.isArray(events)||!Array.isArray(cards))fail('INVALID_INPUT');
 const weights=new Map();
 for(const r of rules){if(typeof r.id!=='string'||weights.has(r.id))fail('INVALID_RULE');weights.set(r.id,fixed(r.points));}
 const latest=new Map();
 for(const e of events){
  if(typeof e.key!=='string'||!e.key||!Number.isInteger(e.revision)||e.revision<1||!Number.isInteger(e.second)||e.second<0||!['pending','verified','void'].includes(e.status)||typeof e.playerId!=='string')fail('INVALID_EVENT');
  const prev=latest.get(e.key);
  if(prev&&prev.revision===e.revision){if(JSON.stringify(prev)!==JSON.stringify(e))fail('REVISION_CONFLICT');continue;}
  if(!prev||prev.revision<e.revision)latest.set(e.key,e);
 }
 const ids=new Set();
 for(const c of cards){if(typeof c.id!=='string'||ids.has(c.id)||typeof c.playerId!=='string'||!Array.isArray(c.actions)||!Number.isInteger(c.start)||!Number.isInteger(c.end)||c.start<0||c.end<=c.start||typeof c.multiplier!=='number'||!Number.isFinite(c.multiplier)||c.multiplier<0||c.multiplier>5)fail('INVALID_CARD');ids.add(c.id);}
 let total=0;const lines=[];
 for(const e of [...latest.values()].sort((a,b)=>a.second-b.second||a.key.localeCompare(b.key))){
  if(e.status!=='verified')continue;
  if(!weights.has(e.action))fail('UNKNOWN_ACTION');
  if(typeof e.quantity!=='number'||!Number.isFinite(e.quantity)||e.quantity<=0||e.quantity>100000)fail('INVALID_QUANTITY');
  const active=cards.filter(c=>c.playerId===e.playerId&&c.start<=e.second&&e.second<c.end&&c.actions.includes(e.action));
  if(active.length>1)fail('CARD_OVERLAP');
  const points=Math.round(weights.get(e.action)*e.quantity*(active[0]?.multiplier??1));
  if(!Number.isSafeInteger(points)||!Number.isSafeInteger(total+points))fail('SCORE_OVERFLOW');
  total+=points;lines.push({key:e.key,revision:e.revision,points:points/SCALE,cardId:active[0]?.id??null});
 }
 return {total:total/SCALE,lines};
}
