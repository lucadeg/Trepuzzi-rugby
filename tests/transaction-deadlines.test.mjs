import test from 'node:test';
import assert from 'node:assert/strict';
import {createDeadlineDatabase} from '../engine/transaction-deadlines.mjs';
function fixture(fail,rollbackFail=false){const calls=[];let released;const client={async query(sql,params){calls.push([sql,params]);if(sql===fail||rollbackFail&&sql==='ROLLBACK')throw Error(sql);return {rows:[{n:1}]};},release(v){released=v;}};return {db:createDeadlineDatabase({connect:async()=>client}),calls,released:()=>released};}
test('commit and local deadlines',async()=>{const f=fixture();assert.deepEqual(await f.db.query('select $1',[1]),{rows:[{n:1}]});assert.deepEqual(f.calls.map(x=>x[0]),['BEGIN',"select set_config('statement_timeout',$1,true),set_config('lock_timeout',$2,true)",'select $1','COMMIT']);assert.deepEqual(f.calls[1][1],['5000','2000']);assert.equal(f.released(),false);});
test('query failure rolls back',async()=>{const f=fixture('bad');await assert.rejects(f.db.query('bad'),/bad/);assert.equal(f.calls.at(-1)[0],'ROLLBACK');assert.equal(f.released(),false);});
test('rollback failure discards connection',async()=>{const f=fixture('bad',true);await assert.rejects(f.db.query('bad'),/bad/);assert.equal(f.released(),true);});
test('commit failure rolls back',async()=>{const f=fixture('COMMIT');await assert.rejects(f.db.query('ok'),/COMMIT/);assert.equal(f.calls.at(-1)[0],'ROLLBACK');});
test('invalid config',()=>assert.throws(()=>createDeadlineDatabase({connect(){}},{statementMs:100,lockMs:200}),/INVALID_DEADLINE_CONFIG/));

test('acquisition timeout releases late connection',async()=>{let resolve,released=0;const db=createDeadlineDatabase({connect:()=>new Promise(r=>{resolve=r})},{acquireMs:10});await assert.rejects(db.query('never'),{code:'57014',message:'POOL_ACQUIRE_TIMEOUT'});resolve({release(){released++}});await new Promise(r=>setImmediate(r));assert.equal(released,1);});
test('pool rejection propagates',async()=>{const db=createDeadlineDatabase({connect:async()=>{throw Error('POOL_DOWN')}});await assert.rejects(db.query('never'),/POOL_DOWN/);});
test('invalid acquisition timeout',()=>assert.throws(()=>createDeadlineDatabase({connect(){}},{acquireMs:0}),/INVALID_DEADLINE_CONFIG/));
