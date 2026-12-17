import test from 'node:test';
import assert from 'node:assert/strict';
import {createQuotaMaintenance} from '../engine/quota-maintenance.mjs';
test('bounded',async()=>{const run=createQuotaMaintenance({query:async()=>({rows:[{n:2}]})},{batch:2,maxBatches:3});assert.deepEqual(await run(),{status:'bounded',deleted:6});});
test('completed',async()=>{let n=0;const run=createQuotaMaintenance({query:async()=>({rows:[{n:n++===0?2:1}]})},{batch:2});assert.deepEqual(await run(),{status:'completed',deleted:3});});
test('overlap',async()=>{let release;const run=createQuotaMaintenance({query:()=>new Promise(r=>release=r)});const first=run();assert.equal((await run()).status,'skipped');release({rows:[{n:0}]});assert.equal((await first).status,'completed');});
test('recovery',async()=>{let n=0;const run=createQuotaMaintenance({query:async()=>{if(n++===0)throw Error('offline');return {rows:[{n:0}]}}});await assert.rejects(run(),/offline/);assert.equal((await run()).status,'completed');});
test('invalid result',async()=>{await assert.rejects(createQuotaMaintenance({query:async()=>({rows:[{n:-2}]})})(),/INVALID_RETENTION_RESULT/);});
test('invalid config',()=>assert.throws(()=>createQuotaMaintenance({query(){}},{batch:0}),/INVALID_MAINTENANCE_CONFIG/));

test('distributed lock busy',async()=>{const run=createQuotaMaintenance({query:async()=>({rows:[{n:-1}]})});assert.deepEqual(await run(),{status:'skipped',reason:'SKIPPED_LOCKED',deleted:0});});
