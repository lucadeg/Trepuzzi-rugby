import test from 'node:test';import assert from 'node:assert/strict';import {createSnapshot,restoreSnapshot,appendSnapshot} from './snapshot.mjs';
const baseline=()=>({cards:{},targets:{},rosters:{},effects:[],eventIds:[],ledger:[]});
const e={id:'e',kind:'event',timestamp:100,payload:{playerId:'p',type:'turnover',quantity:1}};
test('snapshot roundtrip and append',()=>{const s=createSnapshot(baseline());const n=appendSnapshot(s,0,e);assert.equal(n.revision,1);assert.deepEqual(restoreSnapshot(JSON.parse(JSON.stringify(n))).eventIds,['e']);assert.equal(s.revision,0)});
test('stale revision rejected',()=>assert.throws(()=>appendSnapshot(createSnapshot(baseline()),1,e),/REVISION_CONFLICT/));
test('duplicate idempotent and conflict rejected',()=>{const s=createSnapshot(baseline(),[e]);assert.equal(appendSnapshot(s,1,e),s);assert.throws(()=>appendSnapshot(s,1,{...e,timestamp:200}),/JOURNAL_CONFLICT/)});
test('tampering rejected',()=>{const s=createSnapshot(baseline(),[e]);s.entries[0].timestamp=200;assert.throws(()=>restoreSnapshot(s),/SNAPSHOT_INTEGRITY/)});
