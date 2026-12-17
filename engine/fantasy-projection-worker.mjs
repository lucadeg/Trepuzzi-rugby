import {createEventWorker} from './event-worker.mjs';
export function createFantasyProjectionWorker({db,batch=10,leaseSeconds=60}={}){
 return createEventWorker({db,batch,leaseSeconds,atomicAck:true,consume:async event=>{
 const r=await db.query('select fantasy_private.project_fantasy_event($1::uuid,$2::uuid) as status',[event.id,event.leaseToken]);
 return r.rows?.[0]?.status;
 }});
}
