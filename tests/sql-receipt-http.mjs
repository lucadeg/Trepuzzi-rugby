import {PGlite} from '@electric-sql/pglite';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {createFantasyService} from '../engine/fantasy-service.mjs';
const db=new PGlite();
const u='00000000-0000-4000-8000-000000000001',v='00000000-0000-4000-8000-000000000002';
const payload={tournamentId:u,playerId:v,expectedPrice:60};
const body={command:'purchase',eventKey:'receipt-test',payload};
try{
await db.exec("create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create schema fantasy_private;create table auth.users(id uuid primary key);grant usage on schema fantasy_private to service_role;");
for(const f of ['fantasy_rate_limit','fantasy_command_quotas','fantasy_receipt_quota','fantasy_request_idempotency'])await db.exec(await readFile(new URL('../backend/'+f+'.sql',import.meta.url),'utf8'));
await db.query('insert into auth.users values($1),($2)',[u,v]);
await db.query("insert into fantasy_private.request_receipts(user_id,command,request_key,payload,response) values($1,'purchase','receipt-test',$2::jsonb,$3::jsonb)",[u,JSON.stringify(payload),JSON.stringify({balance:40})]);
const snapshot=async()=>JSON.stringify((await db.query('select * from fantasy_private.request_receipts order by user_id,command,request_key')).rows);
const before=await snapshot();
const handler=createFantasyService({auth:{getUser:async token=>({data:{user:token==='owner'?{id:u,is_anonymous:false}:token==='other'?{id:v,is_anonymous:false}:null}})},db});
const call=async(b=body,token='owner')=>{const r=await handler(new Request('https://fixture.invalid/api/fantasy/receipt',{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+token},body:JSON.stringify(b)}));assert.equal(r.headers.get('cache-control'),'no-store');return {status:r.status,body:await r.json()};};
await db.exec('set role service_role');
let r=await call();assert.equal(r.status,200);assert.deepEqual(r.body.data,{status:'COMMITTED',data:{balance:40}});console.log('PASS HTTP committed receipt');
r=await call(body,'other');assert.equal(r.status,200);assert.deepEqual(r.body.data,{status:'NOT_FOUND'});console.log('PASS HTTP cross-account isolation');
r=await call({...body,payload:{...payload,expectedPrice:61}});assert.deepEqual(r.body.data,{status:'PAYLOAD_MISMATCH'});console.log('PASS HTTP payload mismatch');
r=await call({...body,payload:{expectedPrice:60,playerId:v,tournamentId:u}});assert.equal(r.body.data.status,'COMMITTED');console.log('PASS JSONB semantic equality');
assert.equal((await call(body,'invalid')).status,401);console.log('PASS HTTP unauthenticated denied');
assert.equal((await call({...body,userId:v})).status,400);console.log('PASS HTTP identity spoof denied');
await db.exec('reset role');assert.equal(await snapshot(),before);console.log('PASS receipt rows unchanged');
}finally{await db.close();}