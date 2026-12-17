import test from 'node:test';
import assert from 'node:assert/strict';
import {createDraftScheduler} from './fantasy-draft-scheduler.mjs';
test('invalid configuration',()=>assert.throws(()=>createDraftScheduler({tick(){},intervalMs:1})));
test('start and stop with in-flight work',async()=>{let release;const s=createDraftScheduler({tick:()=>new Promise(r=>release=r)});assert.equal(s.start(),true);assert.equal(s.start(),false);await Promise.resolve();const a=s.stop(),b=s.stop();assert.equal(a,b);assert.equal(s.start(),false);release();await a;assert.deepEqual(s.status(),{active:false,running:false,stopping:false})});
test('recovery after failure',async()=>{let n=0;const logs=[];let done;const second=new Promise(r=>done=r);const s=createDraftScheduler({intervalMs:250,report:x=>logs.push(x),tick:()=>{if(++n===1)throw Error('offline');done()}});try{s.start();await second;assert.equal(logs.length,1);assert.equal(n,2)}finally{await s.stop()}});
test('restart after shutdown',async()=>{let n=0;const s=createDraftScheduler({tick:()=>{n++}});s.start();await s.stop();s.start();await s.stop();assert.equal(n,2)});
