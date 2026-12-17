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

const receiptBody={command:'purchase',eventKey:'purchase:1',payload:{tournamentId:id,playerId:id,expectedPrice:60}};
const receiptReq={authorization:'Bearer fixture',command:'receipt',body:receiptBody};
test('receipt gateway injects authenticated identity and never executes purchase',async()=>{const g=createGateway({verifyToken:async()=>({id}),commands:{receipt:async x=>{assert.deepEqual(x,{...receiptBody,userId:id});return {status:'NOT_FOUND'};},purchase:async()=>assert.fail('write invoked')},consumeQuota:async(u,c)=>{assert.equal(u,id);assert.equal(c,'receipt');return true;}});assert.deepEqual(await g(receiptReq),{status:200,body:{data:{status:'NOT_FOUND'}}});});
test('receipt rejects spoofed identity and malformed payload',async()=>{const g=createGateway({verifyToken:async()=>({id}),commands:{receipt:async()=>assert.fail('receipt invoked')}});for(const b of [{...receiptBody,userId:id},{...receiptBody,command:'activateCard'},{...receiptBody,payload:{...receiptBody.payload,userId:id}},{...receiptBody,payload:{...receiptBody.payload,expectedPrice:0}},{...receiptBody,payload:[]},{...receiptBody,eventKey:'bad key'}])assert.equal((await g({...receiptReq,body:b})).status,400);});
test('receipt requires authenticated identity',async()=>{const g=createGateway({verifyToken:async()=>null,commands:{receipt:async()=>assert.fail('receipt invoked')}});assert.equal((await g(receiptReq)).status,401);});
test('receipt respects quota denial and outage',async()=>{for(const [quota,status] of [[async()=>false,429],[async()=>{throw Error('offline')},503]]){const g=createGateway({verifyToken:async()=>({id}),commands:{receipt:async()=>assert.fail('receipt invoked')},consumeQuota:quota});assert.equal((await g(receiptReq)).status,status);}});
test('receipt validates lineup picks',async()=>{const picks=Array.from({length:15},(_,i)=>({player_id:'00000000-0000-4000-8000-'+String(i+1).padStart(12,'0'),slot:i+1,captain:i===0}));const g=createGateway({verifyToken:async()=>({id}),commands:{receipt:async()=>({status:'COMMITTED',data:{id}})}});const b={command:'submitLineup',eventKey:'lineup:1',payload:{roundId:id,picks}};assert.equal((await g({...receiptReq,body:b})).status,200);assert.equal((await g({...receiptReq,body:{...b,payload:{...b.payload,picks:picks.slice(1)}}})).status,400);});