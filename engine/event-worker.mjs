export function createEventWorker({db,consume,batch=10,leaseSeconds=60,atomicAck=false}={}){
 if(typeof atomicAck!=='boolean'||typeof db?.query!=='function'||typeof consume!=='function'||!Number.isInteger(batch)||batch<1||batch>100||!Number.isInteger(leaseSeconds)||leaseSeconds<5||leaseSeconds>300)throw new TypeError('INVALID_WORKER_CONFIG');
 let running=false;
 return Object.freeze({async run(){
 if(running)return {status:'busy',completed:0,failed:0,unconfirmed:0};
 running=true;let completed=0,failed=0,unconfirmed=0;
 try{
 for(let i=0;i<batch;i++){
 const result=await db.query("select * from fantasy_private.claim_events($1,$2,$3)",['fantasy_projection',1,leaseSeconds]);
 if(!Array.isArray(result.rows)||result.rows.length>1)throw Error('INVALID_CLAIM_RESPONSE');
 if(!result.rows.length)break;
 const event=result.rows[0];let ok=true;
 try{const outcome=await consume(Object.freeze({id:event.event_id,type:event.event_type,payload:event.payload,leaseToken:event.lease_token,attempt:event.attempts}));if(atomicAck){if(outcome==='completed')completed++;else unconfirmed++;continue;}}catch{if(atomicAck){unconfirmed++;continue;}ok=false;}
 try{
 const ack=await db.query("select fantasy_private.finish_event($1,$2,$3,$4,$5) as status",[event.event_id,'fantasy_projection',event.lease_token,ok,ok?null:'CONSUMER_FAILURE']);
 const status=ack.rows?.[0]?.status;
 if(ok&&status==='completed')completed++;
 else if(!ok&&['failed','dead_letter'].includes(status))failed++;
 else unconfirmed++;
 }catch{unconfirmed++;}
 }
 return {status:'finished',completed,failed,unconfirmed};
 }finally{running=false;}
 }});
}
