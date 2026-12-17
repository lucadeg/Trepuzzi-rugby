import test from 'node:test';
import assert from 'node:assert/strict';
import {createTurboClient} from './turbo-client.mjs';
const origin='https://game.example.test',base='/api/fantasy';
const json=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:{'content-type':'application/json'}});
const context={csrf:'token',sessionScope:'account-a'};
const data={...context,revision:0,hand:[{id:'card',definitionId:'action_try'}],roster:{active:['player']},scores:{a:0}};
test('same origin, session required, admission and activation',async()=>{
 const calls=[];const client=createTurboClient({base,origin,fetcher:async(url,options)=>{calls.push({url,options});return json(url.endsWith('/session')?context:url.endsWith('/join')?{admitted:true,remaining:9}:data)}});
 await assert.rejects(client.join('match'),/SESSION/);assert.equal(calls.length,0);
 await client.session();assert.equal((await client.join('match')).remaining,9);assert.equal((await client.view('match')).hand.length,1);
 await client.activate('match',{revision:0,requestId:'id',instanceId:'card',targetId:'player'});
 assert.equal(calls[3].options.headers['X-CSRF-Token'],'token');assert.equal(calls[3].options.credentials,'same-origin');await assert.rejects(client.join('../match'),/MATCH_ID/);
 assert.throws(()=>createTurboClient({base:'https://other.invalid/api/fantasy',origin}),/ENDPOINT/);
});
test('changed session denied and quota failure preserved',async()=>{
 let n=0;const client=createTurboClient({base,origin,fetcher:async()=>json(n++===0?context:{...data,sessionScope:'account-b'})});
 await client.session();await assert.rejects(client.view('match'),/SESSION_CHANGED/);await assert.rejects(client.join('match'),/SESSION/);
 const limited=createTurboClient({base,origin,fetcher:async(url)=>url.endsWith('/session')?json(context):json({code:'MONTHLY_LIMIT'},402)});
 await limited.session();await assert.rejects(limited.join('match'),e=>e.status===402&&e.message==='MONTHLY_LIMIT');
});
test('matchmaking client validates session, inputs and shared receipt',async()=>{
 const f='00000000-0000-4000-8000-000000000001',r='00000000-0000-4000-8000-000000000002',calls=[];
 const client=createTurboClient({base,origin,fetcher:async(url,options)=>{calls.push({url,options});return json(url.endsWith('/session')?context:url.endsWith('/cancel')?{cancelled:true}:{state:'paired',expires:123,matchId:'a'.repeat(48)})}});
 await assert.rejects(client.matchmakingJoin(f,r),/SESSION/);await client.session();
 await assert.rejects(client.matchmakingJoin('bad',r),/INVALID_REQUEST/);
 assert.equal((await client.matchmakingJoin(f,r)).matchId,'a'.repeat(48));assert.equal(calls[1].options.headers['X-CSRF-Token'],'token');
 await client.matchmakingStatus(f);assert.deepEqual(JSON.parse(calls[2].options.body),{fixtureId:f});
 assert.equal((await client.matchmakingCancel(f,r)).cancelled,true);
 const invalid=createTurboClient({base,origin,fetcher:async(url)=>json(url.endsWith('/session')?context:{state:'paired',expires:123,matchId:null})});await invalid.session();await assert.rejects(invalid.matchmakingStatus(f),/INVALID_RECEIPT/);
});
