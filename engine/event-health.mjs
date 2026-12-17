const statuses=new Set(['pending','processing','completed','failed','dead_letter']);
export function createEventHealth({db,maxDueAgeMs=120000,maxExpired=0,maxDead=0,now=Date.now}={}){
 if(typeof db?.query!=='function'||typeof now!=='function'||![maxDueAgeMs,maxExpired,maxDead].every(x=>Number.isSafeInteger(x)&&x>=0))throw TypeError('INVALID_HEALTH_CONFIG');
 return async function inspect(){
 try{
 const {rows}=await db.query('select * from fantasy_private.event_health()');
 if(!Array.isArray(rows)||rows.length>5)throw Error('INVALID_HEALTH_RESPONSE');
 const counts=Object.fromEntries([...statuses].map(s=>[s,0]));const seen=new Set();let expired=0,oldestDueAgeMs=0;
 const time=now();if(!Number.isFinite(time))throw Error('INVALID_CLOCK');
 for(const r of rows){
 const n=Number(r.total),e=Number(r.expired_leases);
 if(!statuses.has(r.delivery_status)||seen.has(r.delivery_status)||r.total==null||r.expired_leases==null||!Number.isSafeInteger(n)||n<0||!Number.isSafeInteger(e)||e<0||e>n||(e>0&&r.delivery_status!=='processing'))throw Error('INVALID_HEALTH_ROW');
 seen.add(r.delivery_status);counts[r.delivery_status]=n;expired+=e;
 if(r.oldest_due_at!=null){const t=new Date(r.oldest_due_at).getTime();if(!Number.isFinite(t)||!['pending','failed'].includes(r.delivery_status))throw Error('INVALID_DUE_TIME');oldestDueAgeMs=Math.max(oldestDueAgeMs,time-t);}
 }
 const alerts=[];if(expired>maxExpired)alerts.push('EXPIRED_LEASES');if(counts.dead_letter>maxDead)alerts.push('DEAD_LETTER');if(oldestDueAgeMs>maxDueAgeMs)alerts.push('DELIVERY_DELAY');
 return {status:alerts.length?'degraded':'healthy',counts,expired,oldestDueAgeMs,alerts};
 }catch{return {status:'unknown',alerts:['HEALTH_UNAVAILABLE']};}
 };
}
