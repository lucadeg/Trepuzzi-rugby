import test from 'node:test';
import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {readFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {createFantasyHandler} from './fantasy-api.mjs';
import {createPostgresExecutor} from './fantasy-postgres.mjs';
import {createReadExecutor} from './fantasy-read.mjs';
import {createSessionStore} from './fantasy-session-store.mjs';
import {createSessionSecurity} from './fantasy-session.mjs';
import {createSessionContext} from './fantasy-session-context.mjs';
import {createAuthHandler} from './fantasy-auth.mjs';
const migrations=['core','gameplay','market','lineups','league_join','competitions','invites','reconciliation','scoring','social','sessions','api_role','invite_transactions','h2h','h2h_configure','h2h_rounds','knockout','draft','draft_timeout','draft_worker','lock_order','scoring_lock_order','auth_correlation'];
test('persisted round robin and enrollment fence on disposable database',async t=>{
 const db=new PGlite();const q=async(sql,args=[])=> (await db.query(sql,args)).rows;
 try{
 await db.exec('create role anon; create role authenticated; create schema auth; create table auth.users(id uuid primary key);');
 for(const m of migrations)await db.exec(await readFile(new URL('./fantasy_'+m+'.sql',import.meta.url),'utf8'));
 console.log('PASS '+migrations.length+' migrations');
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
 await t.test('owner configuration through restricted role',async()=>{
 const league=randomUUID(),key=randomUUID(),hash='a'.repeat(64);
 await q("insert into fantasy.leagues(id,owner_id,name,mode,budget,max_roster,lineup_size,max_teams,weights) values($1,$2,'QA Owner','head-to-head',100,20,1,10,'{}')",[league,users[0]]);
 for(const u of users.slice(0,2))await q("insert into fantasy.teams(league_id,owner_id,name,balance) values($1,$2,'QA Team',100)",[league,u]);
 await q("insert into fantasy.rounds(league_id,number,locks_at) values($1,1,clock_timestamp()+interval '1 day')",[league]);
 await db.exec('set role fantasy_api');
 try{
 const call=(u,v,k=key,h=hash)=>q('select fantasy.configure_h2h($1,$2,3,1,0,$3,$4,$5) as receipt',[u,league,v,k,h]);
 await assert.rejects(call(users[1],0),/unavailable/);
 await assert.rejects(call(users[0],1),/version conflict/);
 await assert.rejects(q('select fantasy.generate_h2h($1,3,1,0)',[league]),/permission denied/);
 const first=(await call(users[0],0))[0].receipt;assert.equal(first.ok,true);assert.equal(first.version,1);
 assert.deepEqual((await call(users[0],0))[0].receipt,first);
 await assert.rejects(call(users[0],0,key,'b'.repeat(64)),/idempotency conflict/);
 await assert.rejects(call(users[0],1,randomUUID()),/already frozen/);
 }finally{await db.exec('reset role')}
 await db.exec('set role authenticated');try{await assert.rejects(q('select fantasy.configure_h2h($1,$2,3,1,0,0,$3,$4)',[users[0],league,key,hash]),/permission denied/)}finally{await db.exec('reset role')}
 assert.equal((await q("select count(*)::int as n from fantasy.transactions where user_id=$1 and idempotency_key=$2",[users[0],key]))[0].n,1);
 });
 await t.test('initialize future rounds atomically through restricted role',async()=>{
 const league=randomUUID(),key=randomUUID(),hash='c'.repeat(64),dates=[1,2,3].map(d=>new Date(Date.now()+d*86400000).toISOString());
 await q("insert into fantasy.leagues(id,owner_id,name,mode,budget,max_roster,lineup_size,max_teams,weights) values($1,$2,'QA Rounds','head-to-head',100,20,1,10,'{}')",[league,users[0]]);
 for(const u of users.slice(0,3))await q("insert into fantasy.teams(league_id,owner_id,name,balance) values($1,$2,'QA Team',100)",[league,u]);
 await db.exec('set role fantasy_api');
 try{
 const call=(u,ds,v=0,k=key,h=hash)=>q('select fantasy.initialize_h2h_rounds($1,$2,$3::timestamptz[],$4,$5,$6) as receipt',[u,league,ds,v,k,h]);
 await assert.rejects(call(users[1],dates),/unavailable/);
 await assert.rejects(call(users[0],dates,1),/version conflict/);
 await assert.rejects(call(users[0],dates.slice(0,2)),/round count/);
 await assert.rejects(call(users[0],[dates[0],dates[0],dates[2]]),/chronology/);
 assert.equal((await q('select count(*)::int as n from fantasy.rounds where league_id=$1',[league]))[0].n,0);
 const receipt=(await call(users[0],dates))[0].receipt;assert.equal(receipt.roundCount,3);assert.equal(receipt.version,1);
 assert.deepEqual((await call(users[0],dates))[0].receipt,receipt);
 await assert.rejects(call(users[0],dates,0,key,'d'.repeat(64)),/idempotency conflict/);
 await assert.rejects(call(users[0],dates,1,randomUUID()),/already initialized/);
 assert.equal((await q('select fantasy.configure_h2h($1,$2,3,1,0,1,$3,$4) as receipt',[users[0],league,randomUUID(),hash]))[0].receipt.version,2);
 }finally{await db.exec('reset role')}
 });
 await t.test('knockout configuration restricted role and atomicity',async()=>{
 const league=randomUUID(),key=randomUUID(),hash='e'.repeat(64),teams=users.slice(0,3).map(()=>randomUUID()),dates=[1,2].map(d=>new Date(Date.now()+d*86400000).toISOString());
 await q("insert into fantasy.leagues(id,owner_id,name,mode,budget,max_roster,lineup_size,max_teams,weights) values($1,$2,'QA Knockout','knockout',100,20,1,10,'{}')",[league,users[0]]);
 for(let i=0;i<3;i++)await q("insert into fantasy.teams(id,league_id,owner_id,name,balance) values($1,$2,$3,'QA Team',100)",[teams[i],league,users[i]]);
 await db.exec('set role fantasy_api');
 try{
 const call=(u,seeds=teams,ds=dates,v=0,k=key,h=hash)=>q("select fantasy.configure_knockout($1,$2,$3::uuid[],$4::timestamptz[],'manual',$5,$6,$7) as receipt",[u,league,seeds,ds,v,k,h]);
 await assert.rejects(call(users[1]),/unavailable/);
 await assert.rejects(call(users[0],teams,dates,1),/version conflict/);
 await assert.rejects(call(users[0],[teams[0],teams[0],teams[2]]),/invalid seeds/);
 await assert.rejects(call(users[0],teams,[dates[0],dates[0]]),/chronology/);
 assert.equal((await q('select count(*)::int as n from fantasy.knockout_config where league_id=$1',[league]))[0].n,0);
 const receipt=(await call(users[0]))[0].receipt;assert.equal(receipt.roundCount,2);assert.equal(receipt.version,1);
 assert.deepEqual((await call(users[0]))[0].receipt,receipt);
 await assert.rejects(call(users[0],teams,dates,0,key,'f'.repeat(64)),/idempotency conflict/);
 assert.deepEqual((await q('select team_id from fantasy.knockout_seeds where league_id=$1 order by seed',[league])).map(x=>x.team_id),teams);
 await assert.rejects(q("insert into fantasy.teams(league_id,owner_id,name,balance) values($1,$2,'Late Team',100)",[league,users[64]]),/registration closed/);
 }finally{await db.exec('reset role')}
 });
 await t.test('draft restricted transactions and ledger',async()=>{
 const league=randomUUID(),champ=randomUUID(),teams=[randomUUID(),randomUUID()],players=Array.from({length:4},()=>randomUUID()),key=randomUUID(),hash='a'.repeat(64);
 await q("insert into fantasy.championships(id,name,season,source_url) values($1,'QA Draft','2026','https://example.invalid')",[champ]);
 await q("insert into fantasy.leagues(id,owner_id,name,mode,budget,max_roster,lineup_size,max_teams,weights) values($1,$2,'QA Draft','draft',100,2,1,10,'{}')",[league,users[0]]);
 await q('insert into fantasy.league_championships values($1,$2)',[league,champ]);
 for(let i=0;i<2;i++)await q("insert into fantasy.teams(id,league_id,owner_id,name,balance) values($1,$2,$3,'QA Team',100)",[teams[i],league,users[i]]);
 for(let i=0;i<4;i++)await q("insert into fantasy.players(id,championship_id,display_name,source_key,price,active) values($1,$2,'QA Player',$3,$4,true)",[players[i],champ,'p'+i,[60,40,30,40][i]]);
 await db.exec('set role fantasy_api');
 try{
 const setup=u=>q('select fantasy.configure_draft($1,$2,$3::uuid[],2,3600,0,$4,$5) as receipt',[u,league,teams,key,hash]);
 await assert.rejects(setup(users[1]),/unavailable/);
 const first=(await setup(users[0]))[0].receipt;assert.deepEqual((await setup(users[0]))[0].receipt,first);
 const pick=(u,t,p,v,k=randomUUID())=>q('select fantasy.draft_pick($1,$2,$3,$4,$5,$6,$7) as receipt',[u,league,t,p,v,k,hash]);
 await assert.rejects(pick(users[1],teams[1],players[0],0),/wrong turn/);
 await assert.rejects(pick(users[1],teams[0],players[0],0),/team unavailable/);
 await assert.rejects(q("select fantasy.market_mutate($1,$2,$3,'buy',0,$4,$5)",[users[0],teams[0],players[0],randomUUID(),hash]),/draft market disabled/);
 const pk=randomUUID(),a=(await pick(users[0],teams[0],players[0],0,pk))[0].receipt;
 assert.deepEqual((await pick(users[0],teams[0],players[0],0,pk))[0].receipt,a);
 await assert.rejects(pick(users[1],teams[1],players[0],1),/player unavailable/);
 await assert.rejects(pick(users[1],teams[1],players[1],0),/version conflict/);
 await pick(users[1],teams[1],players[1],1);await pick(users[1],teams[1],players[2],2);
 assert.equal((await pick(users[0],teams[0],players[3],3))[0].receipt.complete,true);
 await assert.rejects(q("insert into fantasy.teams(league_id,owner_id,name,balance) values($1,$2,'Late Team',100)",[league,users[64]]),/registration closed/);
 }finally{await db.exec('reset role')}
 const ledger=await q('select t.balance::int as balance,coalesce(sum(r.purchase_price),0)::int as spent from fantasy.teams t join fantasy.roster r on r.team_id=t.id where t.league_id=$1 group by t.id order by t.balance',[league]);
 assert.deepEqual(ledger,[{balance:0,spent:100},{balance:30,spent:70}]);
 });
 await t.test('draft timeout deterministic selection and skip',async()=>{
 const league=randomUUID(),champ=randomUUID(),teams=[randomUUID(),randomUUID()],players=[randomUUID(),randomUUID(),randomUUID(),randomUUID()],hash='a'.repeat(64);
 await q("insert into fantasy.championships(id,name,season,source_url) values($1,'QA Timeout','2026','https://example.invalid')",[champ]);
 await q("insert into fantasy.leagues(id,owner_id,name,mode,budget,max_roster,lineup_size,max_teams,weights) values($1,$2,'QA Timeout','draft',100,2,1,10,'{}')",[league,users[0]]);
 await q('insert into fantasy.league_championships values($1,$2)',[league,champ]);
 for(let i=0;i<2;i++)await q("insert into fantasy.teams(id,league_id,owner_id,name,balance) values($1,$2,$3,'QA Team',100)",[teams[i],league,users[i]]);
 for(let i=0;i<4;i++)await q("insert into fantasy.players(id,championship_id,display_name,source_key,price,active) values($1,$2,'QA Player',$3,$4,true)",[players[i],champ,'p'+i,[10,20,200,300][i]]);
 await q('select fantasy.configure_draft($1,$2,$3::uuid[],2,60,0,$4,$5)',[users[0],league,teams,randomUUID(),hash]);
 const resolve=v=>q('select fantasy.resolve_draft_timeout($1,$2) as receipt',[league,v]);
 await assert.rejects(resolve(0),/not expired/);
 await db.exec('set role fantasy_api');try{await assert.rejects(resolve(0),/permission denied/)}finally{await db.exec('reset role')}
 for(let i=0;i<4;i++){
 await q("update fantasy.draft_config set deadline=clock_timestamp()-interval '1 second' where league_id=$1",[league]);
 const receipt=(await resolve(i))[0].receipt;
 assert.equal(receipt.teamId,teams[[0,1,1,0][i]]);
 assert.equal(receipt.playerId,i<2?players[i]:null);
 assert.equal(receipt.skipped,i>=2);assert.equal(receipt.complete,i===3);
 await assert.rejects(resolve(i),/version conflict/);
 }
 assert.equal((await q('select count(*)::int as n from fantasy.draft_skips where league_id=$1',[league]))[0].n,2);
 assert.equal((await q('select sum(balance)::int as n from fantasy.teams where league_id=$1',[league]))[0].n,170);
 });
 await t.test('worker least privilege and bounded discovery',async()=>{
 await db.exec('set role fantasy_draft_worker');
 try{
 assert.deepEqual(await q('select * from fantasy.expired_drafts(20)'),[]);
 await assert.rejects(q('select * from fantasy.expired_drafts(101)'),/invalid batch limit/);
 await assert.rejects(q('select * from fantasy.draft_config'),/permission denied/);
 await assert.rejects(q('select fantasy.draft_pick($1,$2,$3,$4,0,$5,$6)',[users[0],randomUUID(),randomUUID(),randomUUID(),randomUUID(),'a'.repeat(64)]),/permission denied/);
 await assert.rejects(q('select fantasy.resolve_draft_timeout($1,0)',[randomUUID()]),/unavailable/);
 }finally{await db.exec('reset role')}
 await db.exec('set role fantasy_api');try{await assert.rejects(q('select * from fantasy.expired_drafts(20)'),/permission denied/)}finally{await db.exec('reset role')}
 });
 await t.test('worker resolves persisted expired draft',async()=>{
 const league=randomUUID(),champ=randomUUID(),teams=[randomUUID(),randomUUID()],players=[randomUUID(),randomUUID()];
 await q("insert into fantasy.championships(id,name,season,source_url) values($1,'QA Worker','2026','https://example.invalid')",[champ]);
 await q("insert into fantasy.leagues(id,owner_id,name,mode,budget,max_roster,lineup_size,max_teams,weights) values($1,$2,'QA Worker','draft',100,1,1,10,'{}')",[league,users[0]]);
 await q('insert into fantasy.league_championships values($1,$2)',[league,champ]);
 for(let i=0;i<2;i++){await q("insert into fantasy.teams(id,league_id,owner_id,name,balance) values($1,$2,$3,'QA Team',100)",[teams[i],league,users[i]]);await q("insert into fantasy.players(id,championship_id,display_name,source_key,price,active) values($1,$2,'QA Player',$3,$4,true)",[players[i],champ,'p'+i,10+i]);}
 await q('select fantasy.configure_draft($1,$2,$3::uuid[],1,60,0,$4,$5)',[users[0],league,teams,randomUUID(),'a'.repeat(64)]);
 await q("update fantasy.draft_config set deadline=clock_timestamp()-interval '1 second' where league_id=$1",[league]);
 await db.exec('set role fantasy_draft_worker');
 try{const rows=await q('select * from fantasy.expired_drafts(20)');assert.equal(rows.length,1);assert.equal(rows[0].league_id,league);const result=(await q('select fantasy.resolve_draft_timeout($1,$2) as receipt',[league,rows[0].version]))[0].receipt;assert.equal(result.playerId,players[0]);assert.deepEqual(await q('select * from fantasy.expired_drafts(20)'),[]);}finally{await db.exec('reset role')}
 assert.equal((await q('select balance::int as n from fantasy.teams where id=$1',[teams[0]]))[0].n,90);
 });
 await t.test('league-first market and lineup preserve ledger and permissions',async()=>{
 const league=randomUUID(),champ=randomUUID(),team=randomUUID(),player=randomUUID(),round=randomUUID(),hash='a'.repeat(64);
 await q("insert into fantasy.championships(id,name,season,source_url) values($1,'QA Lock','2026','https://example.invalid')",[champ]);
 await q("insert into fantasy.leagues(id,owner_id,name,mode,budget,max_roster,lineup_size,max_teams,weights) values($1,$2,'QA Lock','classic',100,2,1,10,'{}')",[league,users[0]]);
 await q('insert into fantasy.league_championships values($1,$2)',[league,champ]);
 await q("insert into fantasy.teams(id,league_id,owner_id,name,balance) values($1,$2,$3,'QA Team',100)",[team,league,users[0]]);
 await q("insert into fantasy.players(id,championship_id,display_name,source_key,price,active) values($1,$2,'QA Player','lock',10,true)",[player,champ]);
 await q("insert into fantasy.rounds(id,league_id,number,locks_at) values($1,$2,1,clock_timestamp()+interval '1 day')",[round,league]);
 const buy=(u,k)=>q("select fantasy.market_mutate($1,$2,$3,'buy',0,$4,$5) as receipt",[u,team,player,k,hash]);
 const save=(u,k)=>q("select fantasy.save_lineup($1,$2,$3,$4::uuid[],$5::uuid[],$6,1,$7,$8) as receipt",[u,team,round,[player],[],player,k,hash]);
 await db.exec('set role fantasy_api');
 try{await assert.rejects(buy(users[1],randomUUID()),/team unavailable/);const k=randomUUID(),a=(await buy(users[0],k))[0].receipt;assert.equal(a.balance,90);assert.deepEqual((await buy(users[0],k))[0].receipt,a);await assert.rejects(save(users[1],randomUUID()),/team unavailable/);const sk=randomUUID(),s=(await save(users[0],sk))[0].receipt;assert.equal(s.version,2);assert.deepEqual((await save(users[0],sk))[0].receipt,s);await assert.rejects(q("select fantasy.market_mutate($1,$2,$3,'sell',2,$4,$5)",[users[0],team,player,randomUUID(),hash]),/player assigned to lineup/);}finally{await db.exec('reset role')}
 assert.equal((await q('select balance::int as n from fantasy.teams where id=$1',[team]))[0].n,90);
 });
 await t.test('league-first scoring rejects open rounds and recalculates closed rounds',async()=>{
 const league=randomUUID(),team=randomUUID(),round=randomUUID();
 await q("insert into fantasy.leagues(id,owner_id,name,mode,budget,max_roster,lineup_size,max_teams,weights) values($1,$2,'QA Scoring','classic',100,2,1,10,'{}')",[league,users[0]]);
 await q("insert into fantasy.teams(id,league_id,owner_id,name,balance) values($1,$2,$3,'QA Team',100)",[team,league,users[0]]);
 await q("insert into fantasy.rounds(id,league_id,number,locks_at) values($1,$2,1,clock_timestamp()+interval '1 day')",[round,league]);
 await assert.rejects(q('select fantasy.recalculate_round($1)',[round]),/round unavailable or not locked/);
 await assert.rejects(q('select fantasy.recalculate_round($1)',[randomUUID()]),/round unavailable or not locked/);
 await db.exec('set role fantasy_api');try{await assert.rejects(q('select fantasy.recalculate_round($1)',[round]),/permission denied/);}finally{await db.exec('reset role')}
 await q("update fantasy.rounds set locks_at=clock_timestamp()-interval '1 second' where id=$1",[round]);
 const a=(await q('select fantasy.recalculate_round($1) as receipt',[round]))[0].receipt;
 assert.equal(a.teams,1);assert.equal(a.roundId,round);
 assert.deepEqual((await q('select fantasy.recalculate_round($1) as receipt',[round]))[0].receipt,a);
 assert.deepEqual(await q('select team_id,points::int as points from fantasy.team_scores where round_id=$1',[round]),[{team_id:team,points:0}]);
 });
 await t.test('authentication correlation persisted under restricted role',async()=>{
 const origin='https://qa.test',attempt=randomUUID(),other=randomUUID(),query=(sql,args)=>db.query(sql,args);
 const store=createSessionStore({query,verifyIdentity:async proof=>proof==='qa-a'?users[0]:proof==='qa-b'?users[1]:null});
 const security=createSessionSecurity({lookupSession:store.lookupSession});
 const sessionContext=createSessionContext({secret:Buffer.alloc(32,7),verifyCsrf:security.verifyCsrf});
 const api=createFantasyHandler({origin,authenticate:security.authenticate,verifyCsrf:security.verifyCsrf,rateLimit:store.rateLimit,sessionContext,execute:async()=>{throw Error('Unexpected mutation')},read:createReadExecutor({query,resolveTeam:async()=>null})});
 const handler=createAuthHandler({origin,store,security,allowLogin:async()=>true,handle:api});
 const login=(proof,loginAttemptId)=>handler(new Request(origin+'/api/fantasy/auth/login',{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify(loginAttemptId===undefined?{proof}:{proof,loginAttemptId})}));
 const cookies=response=>response.headers.getSetCookie().map(c=>c.split(';')[0]).join('; ');
 const status=cookie=>handler(new Request(origin+'/api/fantasy/teams',{headers:{cookie}}));
 await db.exec('set role fantasy_api');
 try{
 const rejected=await login('invalid',other);assert.equal(rejected.status,401);
 assert.equal((await q('select count(*)::int as n from fantasy.sessions where login_attempt_id=$1',[other]))[0].n,0);
 const a=await login('qa-a',attempt);assert.equal(a.status,200);
 const cookieA=cookies(a),responseA=await status(cookieA);assert.equal(responseA.status,200);
 const stateA=await responseA.json();assert.equal(stateA.loginAttemptId,attempt);
 assert.equal((await q('select user_id from fantasy.sessions where login_attempt_id=$1',[attempt]))[0].user_id,users[0]);
 assert.equal((await login('qa-b',attempt)).status,503);
 assert.equal((await q('select count(*)::int as n from fantasy.sessions where login_attempt_id=$1',[attempt]))[0].n,1);
 const b=await login('qa-b',other);assert.equal(b.status,200);const cookieB=cookies(b);
 const stateB=await (await status(cookieB)).json();assert.equal(stateB.loginAttemptId,other);assert.notEqual(stateB.sessionScope,stateA.sessionScope);
 const legacyA=await login('qa-a'),legacyB=await login('qa-b');assert.equal(legacyA.status,200);assert.equal(legacyB.status,200);
 assert.equal((await (await status(cookies(legacyA))).json()).loginAttemptId,null);
 assert.equal((await q('select count(*)::int as n from fantasy.sessions where login_attempt_id is null'))[0].n,2);
 const logout=await handler(new Request(origin+'/api/fantasy/auth/logout',{method:'POST',headers:{origin,cookie:cookieA,'x-csrf-token':stateA.csrf}}));assert.equal(logout.status,200);
 assert.equal((await status(cookieA)).status,401);assert.equal((await status(cookieB)).status,200);
 }finally{await db.exec('reset role')}
 await db.exec('set role authenticated');
 try{await assert.rejects(q('select login_attempt_id from fantasy.sessions'),/permission denied/)}finally{await db.exec('reset role')}
 });
 await t.test('draft API persisted snapshot and replay',async()=>{
 const league=randomUUID(),champ=randomUUID(),teams=[randomUUID(),randomUUID()],players=[randomUUID(),randomUUID()],origin='https://qa.test';
 await q("insert into fantasy.championships(id,name,season,source_url) values($1,'QA API Draft','2026','https://example.invalid')",[champ]);
 await q("insert into fantasy.leagues(id,owner_id,name,mode,budget,max_roster,lineup_size,max_teams,weights) values($1,$2,'QA API Draft','draft',100,1,1,10,'{}')",[league,users[0]]);
 await q('insert into fantasy.league_championships values($1,$2)',[league,champ]);
 for(let i=0;i<2;i++){await q("insert into fantasy.teams(id,league_id,owner_id,name,balance) values($1,$2,$3,'QA Team',100)",[teams[i],league,users[i]]);await q("insert into fantasy.players(id,championship_id,display_name,source_key,price,active) values($1,$2,'QA Player',$3,$4,true)",[players[i],champ,'p'+i,10+i]);}
 const query=(s,a)=>db.query(s,a),resolveTeam=async()=>null;
 const execute=createPostgresExecutor({query,resolveTeam,resolveRound:resolveTeam}),read=createReadExecutor({query,resolveTeam});
 const h=u=>createFantasyHandler({origin,authenticate:async()=>({userId:u}),verifyCsrf:async()=>true,rateLimit:async()=>true,sessionContext:async()=>({csrf:'qa',sessionScope:'qa'}),execute,read});
 const get=u=>h(u)(new Request(origin+'/api/fantasy/draft?leagueId='+league));
 const post=(path,p,key,v=0)=>h(users[0])(new Request(origin+'/api/fantasy/'+path,{method:'POST',headers:{origin,'content-type':'application/json','idempotency-key':key,'if-match':'"'+v+'"'},body:JSON.stringify(p)}));
 await db.exec('set role fantasy_api');
 try{
 assert.equal((await get(users[2])).status,404);
 let response=await get(users[0]);assert.equal(response.status,200);assert.equal((await response.json()).configured,false);
 response=await post('draft/configure',{leagueId:league,teams,rounds:1,seconds:60},randomUUID());assert.equal(response.status,200);
 response=await get(users[0]);assert.equal(response.status,200);let state=await response.json();assert.equal(state.currentTeamId,teams[0]);assert.equal(state.canPick,true);assert.equal(state.players.length,2);
 const key=randomUUID(),payload={leagueId:league,teamId:teams[0],playerId:players[0]};
 response=await post('draft/pick',payload,key);assert.equal(response.status,200);const receipt=await response.json();
 assert.deepEqual(await (await post('draft/pick',payload,key)).json(),receipt);
 const rec=await post('transactions/reconcile',{key},randomUUID());assert.equal(rec.status,200);assert.equal((await rec.json()).status,'committed');
 state=await (await get(users[1])).json();assert.equal(state.currentTeamId,teams[1]);assert.equal(state.canPick,true);assert.equal(state.players.length,1);assert.equal(state.history.length,1);assert.equal(state.teams.find(t=>t.id===teams[0]).balance,90);
 const postB=(payload,key,v)=>h(users[1])(new Request(origin+'/api/fantasy/draft/pick',{method:'POST',headers:{origin,'content-type':'application/json','idempotency-key':key,'if-match':'"'+v+'"'},body:JSON.stringify(payload)}));
 const second={leagueId:league,teamId:teams[1],playerId:players[1]},secondKey=randomUUID();
 assert.notEqual((await postB({...second,playerId:players[0]},randomUUID(),1)).status,200);
 assert.notEqual((await postB(second,randomUUID(),0)).status,200);
 response=await postB(second,secondKey,1);assert.equal(response.status,200);const secondReceipt=await response.json();assert.equal(secondReceipt.complete,true);
 assert.deepEqual(await (await postB(second,secondKey,1)).json(),secondReceipt);
 for(const u of users.slice(0,2)){const final=await (await get(u)).json();assert.equal(final.complete,true);assert.equal(final.players.length,0);assert.equal(final.history.length,2);assert.equal(final.teams.find(t=>t.id===teams[1]).balance,89);}

 }finally{await db.exec('reset role')}
 });
 }finally{await db.close()}
});
