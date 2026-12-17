import test from 'node:test';
import assert from 'node:assert/strict';
import {createRecoveryManager,ReadHttpError} from './recovery.mjs';
function fixture(options={}){
 const delays=[];return {delays,manager:createRecoveryManager({baseDelayMs:100,maxDelayMs:1000,random:()=>1,wait:async ms=>{delays.push(ms)},...options})};
}
test('successful read never retries',async()=>{const {manager,delays}=fixture();assert.equal(await manager.runRead({read:async()=>42}),42);assert.deepEqual(delays,[])});
test('temporary failures use bounded exponential backoff',async()=>{const {manager,delays}=fixture();assert.equal(await manager.runRead({read:async({attempt})=>{if(attempt<3)throw new ReadHttpError(503);return 'ok'}}),'ok');assert.deepEqual(delays,[100,200])});
test('attempt limit preserves final error',async()=>{const {manager,delays}=fixture();let calls=0;await assert.rejects(manager.runRead({read:async()=>{calls++;throw new TypeError('network')}}),TypeError);assert.equal(calls,3);assert.deepEqual(delays,[100,200])});
for(const status of [400,401,403,404,409,412])test('no retry for HTTP '+status,async()=>{const {manager,delays}=fixture();await assert.rejects(manager.runRead({read:async()=>{throw new ReadHttpError(status)}}),ReadHttpError);assert.deepEqual(delays,[])});
test('honors Retry-After seconds',async()=>{const {manager,delays}=fixture();await manager.runRead({read:async({attempt})=>{if(attempt===1)throw new ReadHttpError(429,'1');return true}});assert.deepEqual(delays,[1000])});
test('does not shorten excessive Retry-After',async()=>{const {manager,delays}=fixture();await assert.rejects(manager.runRead({read:async()=>{throw new ReadHttpError(429,'2')}}),ReadHttpError);assert.deepEqual(delays,[])});
test('obsolete context rejects late success',async()=>{const {manager}=fixture();let current=true;await assert.rejects(manager.runRead({isCurrent:()=>current,read:async()=>{current=false;return 42}}),{name:'AbortError'})});
test('cancellation prevents subsequent retry',async()=>{const {manager,delays}=fixture();const controller=new AbortController();await assert.rejects(manager.runRead({signal:controller.signal,read:async()=>{throw new TypeError('network')},onRetry:()=>controller.abort()}),{name:'AbortError'});assert.deepEqual(delays,[])});
test('manager exposes no automatic mutation execution',()=>{const {manager}=fixture();assert.deepEqual(Object.keys(manager),['runRead'])});
test('attempt timeout fences an abort-ignorant read',async()=>{const {manager,delays}=fixture({attemptTimeoutMs:100});let release;const result=manager.runRead({read:({attempt})=>attempt===1?new Promise(r=>release=r):Promise.resolve('current')});const keepAlive=setTimeout(()=>{},500);try{assert.equal(await result,'current');release('obsolete');assert.deepEqual(delays,[100])}finally{clearTimeout(keepAlive)}});
