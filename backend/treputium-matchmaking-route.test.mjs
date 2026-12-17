import test from 'node:test';
import assert from 'node:assert/strict';
import {createTurboBridge} from './treputium-turbo-bridge.mjs';
const actor='00000000-0000-4000-8000-000000000001',fixtureId='00000000-0000-4000-8000-000000000002',requestId='00000000-0000-4000-8000-000000000003',origin='https://example.test';
test('matchmaking routes enforce identity, csrf, exact fields and private receipts',async()=>{
 let calls=0;
 const handle=createTurboBridge({origin,enabled:true,authenticate:async r=>r.headers.get('authorization')?{userId:actor}:null,verifyCsrf:async(s,t)=>t==='valid',rateLimit:async()=>true,sessionContext:async()=>({csrf:'valid',sessionScope:'scope'}),service:{view(){},activate(){},assertJoinable(){}},admit(){throw Error('UNEXPECTED_QUOTA')},hasAdmission(){},handle:()=>new Response(null,{status:404}),matchmaking:{join(a,f,r){calls++;assert.deepEqual([a,f,r],[actor,fixtureId,requestId]);return {state:'paired',expires:123,match_id:'a'.repeat(48),peer:'private'}},status(){return null},cancel(){return true}}});
 const send=(op,body,auth=true,csrf='valid')=>handle(new Request(origin+'/api/fantasy/turbo/matchmaking/'+op,{method:'POST',headers:{origin,'content-type':'application/json','x-csrf-token':csrf,...(auth?{authorization:'fixture'}:{})},body:JSON.stringify(body)}));
 assert.equal((await send('join',{fixtureId,requestId},false)).status,401);
 assert.equal((await send('join',{fixtureId,requestId},true,'bad')).status,403);
 assert.equal((await send('join',{fixtureId,requestId,actor})).status,400);
 const response=await send('join',{fixtureId,requestId});assert.equal(response.status,200);assert.deepEqual(await response.json(),{state:'paired',expires:123,matchId:'a'.repeat(48)});assert.equal(calls,1);
 assert.deepEqual(await (await send('status',{fixtureId})).json(),{state:'none',expires:null,matchId:null});
 assert.deepEqual(await (await send('cancel',{fixtureId,requestId})).json(),{cancelled:true});
});
