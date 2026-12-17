import {PGlite} from '@electric-sql/pglite';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const db=new PGlite();
const u='00000000-0000-4000-8000-000000000001';
try{
await db.exec("create role anon;create role authenticated;create role service_role;create schema auth;create schema fantasy_private;create table auth.users(id uuid primary key);grant usage on schema fantasy_private to service_role,authenticated,anon;");
for(const f of ['fantasy_rate_limit','fantasy_command_quotas','fantasy_receipt_quota']){await db.exec(await readFile(new URL('../backend/'+f+'.sql',import.meta.url),'utf8'));console.log('PASS migration '+f);}
await db.query('insert into auth.users values($1)',[u]);
await db.exec('set role service_role');
const hit=async c=>(await db.query('select fantasy_private.consume_command_quota($1::uuid,$2::text) as allowed',[u,c])).rows[0].allowed;
for(let i=0;i<20;i++)assert.equal(await hit('receipt'),true);
assert.equal(await hit('receipt'),false);console.log('PASS receipt limit 20');
for(let i=0;i<20;i++)assert.equal(await hit('purchase'),true);
assert.equal(await hit('purchase'),false);console.log('PASS purchase limit unchanged');
for(let i=0;i<10;i++)assert.equal(await hit('submitLineup'),true);
assert.equal(await hit('submitLineup'),false);console.log('PASS lineup limit unchanged');
for(let i=0;i<7;i++)assert.equal(await hit('activateCard'),true);
assert.equal(await hit('activateCard'),false);console.log('PASS global limit 60');
await assert.rejects(hit('unknown'),/INVALID_INPUT/);console.log('PASS unknown command denied');
await db.exec('reset role;set role authenticated');
await assert.rejects(hit('receipt'),/permission denied/);console.log('PASS authenticated direct execution denied');
await db.exec('reset role;set role anon');
await assert.rejects(hit('receipt'),/permission denied/);console.log('PASS anon direct execution denied');
}finally{await db.close();}