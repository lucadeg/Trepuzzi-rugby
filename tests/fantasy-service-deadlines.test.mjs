import test from 'node:test';
import assert from 'node:assert/strict';
import {createFantasyService} from '../engine/fantasy-service.mjs';
const id='00000000-0000-4000-8000-000000000001';
const auth={getUser:async()=>({data:{user:{id,is_anonymous:false}}})};
function fixture(code){const calls=[];const pool={connect:async()=>({release:d=>calls.push(['release',d]),query:async(sql,params)=>{calls.push([sql,params]);if(sql.includes('consume_command_quota'))return {rows:[{allowed:true}]};if(sql.includes('execute_quoted_purchase')){if(code)throw Object.assign(Error('database failure'),{code});return {rows:[{response:{balance:40}}]};}return {rows:[]};}})};return {calls,handler:createFantasyService({auth,pool})};}
const request=()=>new Request('https://fixture.invalid/api/purchase',{method:'POST',headers:{authorization:'Bearer token','content-type':'application/json'},body:JSON.stringify({tournamentId:id,playerId:id,eventKey:'test',expectedPrice:60})});
test('pool service applies deadlines to quota and command',async()=>{const f=fixture();const r=await f.handler(request());assert.equal(r.status,200);assert.equal(f.calls.filter(x=>x[0]==='COMMIT').length,2);assert.equal(f.calls.filter(x=>x[0].includes('set_config')).length,2);});
for(const code of ['55P03','57014'])test('HTTP 503 '+code,async()=>{const f=fixture(code);const r=await f.handler(request());assert.equal(r.status,503);assert.equal((await r.json()).code,'TEMPORARILY_UNAVAILABLE');assert.equal(f.calls.filter(x=>x[0]==='ROLLBACK').length,1);});
test('reject ambiguous database',()=>assert.throws(()=>createFantasyService({auth,db:{},pool:{}}),/AMBIGUOUS_DATABASE/));
test('reject missing database',()=>assert.throws(()=>createFantasyService({auth}),/DATABASE_REQUIRED/));
