import test from 'node:test';
import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {readFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
const migrations=['core','gameplay','market','lineups','league_join','competitions','invites','reconciliation','scoring','social','sessions','api_role','invite_transactions','h2h'];
test('persisted round robin and enrollment fence on disposable database',async t=>{
 const db=new PGlite();const q=async(sql,args=[])=> (await db.query(sql,args)).rows;
 try{
 await db.exec('create role anon; create role authenticated; create schema auth; create table auth.users(id uuid primary key);');
 for(const m of migrations)await db.exec(await readFile(new URL('./fantasy_'+m+'.sql',import.meta.url),'utf8'));
 console.log('PASS 14 migrations');
 const users=Array.from({length:65},()=>randomUUID());
 for(const user of users){await q('insert into auth.users(id) values($1)',[user]);await q("insert into fantasy.profiles(user_id,display_name,role) values($1,'QA User','fan')",[user])}
 for(const n of [2,3,4,5,8,16,32,63,64])await t.test(n+' teams',async()=>{
 const league=randomUUID(),teams=users.slice(0,n).map(()=>randomUUID()),roundCount=n%2?n:n-1;
 await q("insert into fantasy.leagues(id,owner_id,name,mode,budget,max_roster,lineup_size,max_teams,weights) values($1,$2,'QA League','head-to-head',100,20,1,100,'{}')",[league,users[0]]);
 for(let i=0;i<n;i++)await q("insert into fantasy.teams(id,league_id,owner_id,name,balance) values($1,$2,$3,'QA Team',100)",[teams[i],league,users[i]]);
 for(let i=1;i<=roundCount;i++)await q("insert into fantasy.rounds(league_id,number,locks_at) values($1,$2,clock_timestamp()+interval '1 day')",[league,i]);
 const first=(await q('select fantasy.generate_h2h($1,3,1,0) as receipt',[league]))[0].receipt;
 assert.equal(first.replayed,false);
 const rows=await q('select round_id,home_id,away_id from fantasy.h2h_matches where league_id=$1',[league]);
 const pairs=new Set(),perRound=new Map(),byes=new Map();
 for(const m of rows){const seen=perRound.get(m.round_id)??new Set();for(const id of [m.home_id,m.away_id].filter(Boolean)){assert.ok(teams.includes(id));assert.ok(!seen.has(id));seen.add(id)}perRound.set(m.round_id,seen);if(m.away_id===null)byes.set(m.home_id,(byes.get(m.home_id)??0)+1);else{const k=[m.home_id,m.away_id].sort().join(':');assert.ok(!pairs.has(k));pairs.add(k)}}
 assert.equal(pairs.size,n*(n-1)/2);assert.equal(perRound.size,roundCount);assert.ok([...perRound.values()].every(s=>s.size===n));assert.ok(teams.every(id=>(byes.get(id)??0)===n%2));
 assert.equal(rows.length,pairs.size+(n%2?n:0));
 const replay=(await q('select fantasy.generate_h2h($1,3,1,0) as receipt',[league]))[0].receipt;assert.equal(replay.replayed,true);assert.equal(replay.matches,first.matches);
 await assert.rejects(q('select fantasy.generate_h2h($1,4,1,0)',[league]),/different rules/);
 await assert.rejects(q("insert into fantasy.teams(league_id,owner_id,name,balance) values($1,$2,'Late Team',100)",[league,users[64]]),/registration closed/);
 });
 }finally{await db.close()}
});
