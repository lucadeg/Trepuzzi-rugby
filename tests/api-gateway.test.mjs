import test from 'node:test';
import assert from 'node:assert/strict';
import {createGateway} from '../engine/api-gateway.mjs';
const id='00000000-0000-4000-8000-000000000001';
const body={tournamentId:id,playerId:id,eventKey:'purchase:1',expectedPrice:60};
const req={authorization:'Bearer fixture',command:'purchase',body};
let calls=0;
const gateway=createGateway({verifyToken:async t=>t==='fixture'?{id}:null,commands:{purchase:async x=>{calls++;return x},activateCard:async x=>x}});
test('authenticated identity injected',async()=>assert.deepEqual(await gateway(req),{status:200,body:{data:{...body,userId:id}}}));
for(const authorization of [undefined,'Basic fixture','Bearer ','Bearer a b','Bearer invalid'])test('reject invalid authentication',async()=>assert.equal((await gateway({...req,authorization})).status,401));
for(const invalid of [null,[],{...body,userId:id},{...body,playerId:'bad'},{...body,eventKey:'a b'},{tournamentId:id,playerId:id}])test('reject invalid payload',async()=>{const before=calls;assert.equal((await gateway({...req,body:invalid})).status,400);assert.equal(calls,before)});
for(const command of ['unknown','constructor','__proto__'])test('reject unknown command',async()=>assert.equal((await gateway({...req,command})).status,404));
test('card command',async()=>assert.equal((await gateway({...req,command:'activateCard',body:{inventoryId:id,lineupId:id,playerId:id,eventKey:'card:1'}})).status,200));
test('auth outage',async()=>assert.equal((await createGateway({verifyToken:async()=>{throw Error('secret')},commands:{}})(req)).status,503));
test('database details redacted',async()=>assert.deepEqual(await createGateway({verifyToken:async()=>({id}),commands:{purchase:async()=>{throw Error('secret')}}})(req),{status:500,body:{code:'INTERNAL_ERROR'}}));

for(const expectedPrice of [undefined,null,0,-1,1.5,100000001,'60'])test('reject invalid expected price '+String(expectedPrice),async()=>{const before=calls;assert.equal((await gateway({...req,body:{...body,expectedPrice}})).status,400);assert.equal(calls,before)});
test('price changed mapped to conflict',async()=>assert.deepEqual(await createGateway({verifyToken:async()=>({id}),commands:{purchase:async()=>{throw Error('PRICE_CHANGED')}}})(req),{status:409,body:{code:'PRICE_CHANGED'}}));
