import test from 'node:test';
import assert from 'node:assert/strict';
import {createAcademyApi} from './academy-api.mjs';
const user='11111111-1111-4111-8111-111111111111',session='22222222-2222-4222-8222-222222222222';
function fixture({authStatus=200,identity={id:user,is_anonymous:false},rpcStatus=200,rpcBody={ok:true}}={}){
 const calls=[];
 const handler=createAcademyApi({supabaseUrl:'https://example.test',publishableKey:'public-test',serviceRoleKey:'service-test',fetcher:async(url,options)=>{
  calls.push({path:url.pathname,options});
  return new Response(JSON.stringify(url.pathname==='/auth/v1/user'?identity:rpcBody),{status:url.pathname==='/auth/v1/user'?authStatus:rpcStatus});
 }});
 return {handler,calls};
}
const req=(route,body,options={})=>new Request('https://app.test/academy/'+route,{method:body===undefined?'GET':'POST',headers:{Authorization:'Bearer user-token',...(body===undefined?{}:{'Content-Type':'application/json'})},...(body===undefined?{}:{body:JSON.stringify(body)}),...options});
test('configuration rejects insecure origin and reused key',()=>{assert.throws(()=>createAcademyApi({supabaseUrl:'http://example.test',publishableKey:'p',serviceRoleKey:'s'}));assert.throws(()=>createAcademyApi({supabaseUrl:'https://example.test',publishableKey:'p',serviceRoleKey:'p'}))});
test('missing bearer fails before contacting upstream',async()=>{const {handler,calls}=fixture();assert.equal((await handler(req('progress',undefined,{headers:{}}))).status,401);assert.equal(calls.length,0)});
test('bad route and method do not contact upstream',async()=>{const {handler,calls}=fixture();assert.equal((await handler(req('admin'))).status,404);assert.equal((await handler(req('start'))).status,405);assert.equal(calls.length,0)});
test('invalid or anonymous authenticated user rejected',async()=>{for(const cfg of [{authStatus:401},{identity:{id:'invalid'}},{identity:{id:user,is_anonymous:true}}]){const {handler,calls}=fixture(cfg);assert.equal((await handler(req('progress'))).status,401);assert.equal(calls.length,1)}});
test('progress derives identity from verified auth response',async()=>{const {handler,calls}=fixture();const r=await handler(req('progress'));assert.equal(r.status,200);assert.equal(r.headers.get('Cache-Control'),'no-store');assert.equal(calls[0].options.headers.Authorization,'Bearer user-token');assert.equal(calls[1].path,'/rest/v1/rpc/academy_progress_v2');assert.deepEqual(JSON.parse(calls[1].options.body),{p_user:user});assert.equal(calls[1].options.headers.Authorization,'Bearer service-test')});
test('start rejects tampered identity and invalid level',async()=>{for(const input of [{level:1,userId:session},{level:0},{level:6},{level:1.5},{level:'1'}]){const {handler,calls}=fixture();assert.equal((await handler(req('start',input))).status,400);assert.equal(calls.length,1)}});
test('start passes only verified identity and requested level',async()=>{const {handler,calls}=fixture();assert.equal((await handler(req('start',{level:2}))).status,200);assert.deepEqual(JSON.parse(calls[1].options.body),{p_user:user,p_level:2})});
test('submit rejects client score, invalid session and invalid answer shapes',async()=>{const answers=Array(20).fill(0);for(const input of [{sessionId:session,answers,score:20},{sessionId:'bad',answers},{sessionId:session,answers:[]},{sessionId:session,answers:[...answers.slice(1),4]},{sessionId:session,answers:[...answers.slice(1),'0']}]){const {handler,calls}=fixture();assert.equal((await handler(req('submit',input))).status,400);assert.equal(calls.length,1)}});
test('submit forwards raw answers, not client score',async()=>{const {handler,calls}=fixture({rpcBody:{score:16,maximum:20,passed:true}});const answers=Array(20).fill(1);const r=await handler(req('submit',{sessionId:session,answers}));assert.equal(r.status,200);assert.deepEqual(await r.json(),{score:16,maximum:20,passed:true});assert.deepEqual(JSON.parse(calls[1].options.body),{p_user:user,p_session:session,p_answers:answers})});
test('known RPC failures mapped and unknown internal details hidden',async()=>{for(const [message,status] of [['level_locked',403],['submission_conflict',409],['session_expired',410],['secret internal detail',503]]){const {handler}=fixture({rpcStatus:400,rpcBody:{message}});const r=await handler(req('start',{level:1}));assert.equal(r.status,status);assert.equal((await r.json()).error,status===503?'service_unavailable':message)}});
test('oversized body rejected without scoring',async()=>{const {handler,calls}=fixture();const r=await handler(req('start',{level:1,pad:'x'.repeat(5000)}));assert.equal(r.status,400);assert.equal(calls.length,1)});
