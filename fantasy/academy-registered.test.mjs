import test from 'node:test';
import assert from 'node:assert/strict';
import {createRegisteredClient} from './academy-registered.mjs';
import {VERSION} from './academy-bank.mjs';
const origin='https://club.test',id='11111111-1111-4111-8111-111111111111';
const levels=Array.from({length:5},(_,i)=>({level:i+1,active:true,bestScore:i===0?16:null}));
const progress={version:VERSION,csrf:'test-csrf',sessionScope:'test-scope',levels};
const questions=Array.from({length:20},(_,i)=>({id:'aca20261-1217-4000-8000-'+String(i+1).padStart(12,'0'),prompt:'Q'+i,options:['Uno','Due','Tre','Quattro']}));
const session={sessionId:id,level:2,expiresAt:'2026-12-17T13:00:00Z',questions};
function fixture(responses){const calls=[];const client=createRegisteredClient({base:'/api/fantasy',origin,fetcher:async(url,options)=>{calls.push({url,options});const r=responses.shift();return new Response(JSON.stringify(r?.body??r),{status:r?.status??200})}});return {client,calls}}
test('same origin exact path required',()=>{for(const base of ['https://evil.test/api/fantasy','/api/other','/api/fantasy?x=1'])assert.throws(()=>createRegisteredClient({base,origin}))});
test('start and submit require authenticated progress first',async()=>{const {client,calls}=fixture([]);await assert.rejects(client.start(1));await assert.rejects(client.submit(id,Array(20).fill(0)));assert.equal(calls.length,0)});
test('progress rejects invalid version and invalid scores',async()=>{for(const data of [{...progress,version:'old'},{...progress,levels:levels.map(l=>({...l,bestScore:99}))}]){await assert.rejects(fixture([data]).client.progress())}});
test('rejects changed session scope',async()=>{const {client}=fixture([progress,{...progress,sessionScope:'new'}]);await client.progress();await assert.rejects(client.progress(),/Sessione cambiata/)});
test('valid start sends CSRF with same-origin request and accepts twenty unique questions',async()=>{const {client,calls}=fixture([progress,session]);await client.progress();const a=await client.start(2);assert.equal(a.questions.length,20);assert.equal(calls[1].options.headers['X-CSRF-Token'],'test-csrf');assert.equal(calls[1].options.credentials,'same-origin');assert.deepEqual(JSON.parse(calls[1].options.body),{level:2})});
test('rejects leaked solutions and repeated question IDs',async()=>{for(const qs of [questions.map(q=>({...q,correct:0})),Array(20).fill(questions[0])]){const {client}=fixture([progress,{...session,questions:qs}]);await client.progress();await assert.rejects(client.start(2))}});
test('submit sends answers only and verifies server receipt',async()=>{const {client,calls}=fixture([progress,{attemptId:id,score:16,maximum:20,passed:true}]);await client.progress();const answers=Array(20).fill(1);const r=await client.submit(id,answers);assert.equal(r.score,16);assert.deepEqual(JSON.parse(calls[1].options.body),{sessionId:id,answers})});
test('rejects inconsistent receipt and untrusted answers',async()=>{const {client,calls}=fixture([progress,{attemptId:id,score:15,maximum:20,passed:true}]);await client.progress();await assert.rejects(client.submit(id,Array(20).fill(4)));assert.equal(calls.length,1);await assert.rejects(client.submit(id,Array(20).fill(0)))});
test('disabled catalogue is not reported as success',async()=>{await assert.rejects(fixture([{status:503,body:{error:'academy_disabled'}}]).client.progress(),/non ancora attiva/)});
