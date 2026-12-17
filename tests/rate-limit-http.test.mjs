import test from 'node:test';
import assert from 'node:assert/strict';
import {createGateway} from '../engine/api-gateway.mjs';
import {createHttpHandler} from '../engine/http-handler.mjs';
const id='00000000-0000-4000-8000-000000000001';
for(const [name,quota,status,code,calls] of [
 ['allowed',async()=>true,200,undefined,1],
 ['denied',async()=>false,429,'RATE_LIMITED',0],
 ['unavailable',async()=>{throw Error('db offline')},503,'QUOTA_UNAVAILABLE',0],
 ['invalid result',async()=>undefined,503,'QUOTA_UNAVAILABLE',0]
]){
 test(name,async()=>{
 let executed=0;
 const handle=createHttpHandler(createGateway({verifyToken:async()=>({id}),consumeQuota:quota,commands:{purchase:async()=>{executed++;return {balance:10}}}}));
 const r=await handle(new Request('https://fixture.invalid/api/purchase',{method:'POST',headers:{authorization:'Bearer test','content-type':'application/json'},body:JSON.stringify({tournamentId:id,playerId:id,eventKey:'test',expectedPrice:60})}));
 assert.equal(r.status,status);assert.equal((await r.json()).code,code);assert.equal(executed,calls);
 assert.equal(r.headers.get('retry-after'),status===429?'60':null);
 });
}
