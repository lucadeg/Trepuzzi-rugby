import test from 'node:test';
import assert from 'node:assert/strict';
import {createDraftWorker} from './fantasy-draft-worker.mjs';
test('empty batch',async()=>assert.deepEqual(await createDraftWorker({query:async()=>({rows:[]})})(),{discovered:0,resolved:0,skipped:0,failed:0}));
test('bounded discovery and resolution',async()=>{const calls=[];const tick=createDraftWorker({batchSize:2,query:async(s,a)=>{calls.push(a);return {rows:calls.length===1?[{league_id:'a',version:0}]:[{receipt:{ok:true,version:1,skipped:true}}]}}});assert.deepEqual(await tick(),{discovered:1,resolved:1,skipped:1,failed:0});assert.deepEqual(calls,[[2],['a',0]])});
test('overlap',async()=>{let release;const tick=createDraftWorker({query:()=>new Promise(r=>release=r)});const first=tick();assert.deepEqual(await tick(),{busy:true});release({rows:[]});await first});
test('isolated failure',async()=>{let n=0;const logs=[];const tick=createDraftWorker({report:x=>logs.push(x),query:async()=>{n++;if(n===1)return {rows:[{league_id:'a',version:0},{league_id:'b',version:0}]};if(n===2)throw Error('version conflict');return {rows:[{receipt:{ok:true,version:1,skipped:false}}]}}});assert.deepEqual(await tick(),{discovered:2,resolved:1,skipped:0,failed:1});assert.equal(logs.length,1)});
test('reject invalid receipt',async()=>{let n=0;const tick=createDraftWorker({query:async()=>({rows:++n===1?[{league_id:'a',version:0}]:[{receipt:{ok:true,version:5,skipped:false}}]})});assert.equal((await tick()).failed,1)});
test('discovery recovery',async()=>{let n=0;const tick=createDraftWorker({query:async()=>{if(++n===1)throw Error('offline');return {rows:[]}}});await assert.rejects(tick(),/offline/);assert.equal((await tick()).discovered,0)});
