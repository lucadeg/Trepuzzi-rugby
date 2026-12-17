import test from 'node:test';
import assert from 'node:assert/strict';
import {createEventWorker} from '../engine/event-worker.mjs';
function fixture({count=1,fail=false,ackFail=false,batch=10}={}){
 let claims=0;const acks=[];
 const db={async query(sql,args){if(sql.includes('claim_events'))return {rows:claims++<count?[{event_id:'event-'+claims,event_type:'fantasy.lineup.submitted',payload:{},lease_token:'token-'+claims,attempts:1}]:[]};acks.push(args);if(ackFail)throw Error('offline');return {rows:[{status:args[3]?'completed':'failed'}]};}};
 return {acks,worker:createEventWorker({db,batch,consume:async()=>{if(fail)throw Error('private details')}})};
}
test('successful delivery',async()=>{const f=fixture();assert.deepEqual(await f.worker.run(),{status:'finished',completed:1,failed:0,unconfirmed:0});assert.equal(f.acks[0][2],'token-1');});
test('failure redacted',async()=>{const f=fixture({fail:true});assert.equal((await f.worker.run()).failed,1);assert.equal(f.acks[0][4],'CONSUMER_FAILURE');});
test('uncertain acknowledgement',async()=>{const f=fixture({ackFail:true});assert.deepEqual(await f.worker.run(),{status:'finished',completed:0,failed:0,unconfirmed:1});});
test('bounded batch',async()=>{const f=fixture({count:20,batch:2});assert.equal((await f.worker.run()).completed,2);});
test('empty queue',async()=>{const f=fixture({count:0});assert.equal((await f.worker.run()).completed,0);});
test('overlapping run rejected',async()=>{const f=fixture();const first=f.worker.run();assert.equal((await f.worker.run()).status,'busy');await first;});
test('claim failure releases local guard',async()=>{let n=0;const w=createEventWorker({db:{query:async()=>{if(n++===0)throw Error('offline');return {rows:[]}}},consume:async()=>{}});await assert.rejects(w.run(),/offline/);assert.equal((await w.run()).status,'finished');});
test('invalid configuration',()=>assert.throws(()=>createEventWorker({batch:0}),/INVALID_WORKER_CONFIG/));
