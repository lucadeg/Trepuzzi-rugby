import test from 'node:test';
import assert from 'node:assert/strict';
import {createDeadlineDatabase} from '../engine/transaction-deadlines.mjs';
function fixture(fail,rollbackFail=false){const calls=[];let released;const client={async query(sql,params){calls.push([sql,params]);if(sql===fail||rollbackFail&&sql==='ROLLBACK')throw Error(sql);return {rows:[{n:1}]};},release(v){released=v;}};return {db:createDeadlineDatabase({connect:async()=>client}),calls,released:()=>released};}
test('commit and local deadlines',async()=>{const f=fixture();assert.deepEqual(await f.db.query('select $1',[1]),{rows:[{n:1}]});assert.deepEqual(f.calls.map(x=>x[0]),['BEGIN',"select set_config('statement_timeout',$1,true),set_config('lock_timeout',$2,true)",'select $1','COMMIT']);assert.deepEqual(f.calls[1][1],['5000','2000']);assert.equal(f.released(),false);});
test('query failure rolls back',async()=>{const f=fixture('bad');await assert.rejects(f.db.query('bad'),/bad/);assert.equal(f.calls.at(-1)[0],'ROLLBACK');assert.equal(f.released(),false);});
test('rollback failure discards connection',async()=>{const f=fixture('bad',true);await assert.rejects(f.db.query('bad'),/bad/);assert.equal(f.released(),true);});
test('commit failure rolls back',async()=>{const f=fixture('COMMIT');await assert.rejects(f.db.query('ok'),/COMMIT/);assert.equal(f.calls.at(-1)[0],'ROLLBACK');});
test('invalid config',()=>assert.throws(()=>createDeadlineDatabase({connect(){}},{statementMs:100,lockMs:200}),/INVALID_DEADLINE_CONFIG/));
