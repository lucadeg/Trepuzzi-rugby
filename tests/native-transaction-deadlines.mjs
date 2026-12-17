import EmbeddedPostgres from 'embedded-postgres';
import {randomUUID} from 'node:crypto';
import net from 'node:net';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
const root=process.argv[2];if(!root)throw Error('REPO_REQUIRED');
const port=await new Promise((ok,fail)=>{const s=net.createServer();s.on('error',fail);s.listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>ok(p))})});
const pg=new EmbeddedPostgres({databaseDir:'./native-race-'+randomUUID(),user:'postgres',password:randomUUID(),port,persistent:false,autoRehydrateSymlinks:true,initdbFlags:['--encoding=UTF8'],postgresFlags:['-h','127.0.0.1'],authMethod:'scram-sha-256'});
await pg.initialise();await pg.start();
const aClient=pg.getPgClient(),bClient=pg.getPgClient();
const db={exec:s=>aClient.query(s),query:(s,p)=>aClient.query(s,p)};

const files=['platform_events','platform_multiclub','platform_social','fantasy_tournaments','fantasy_live_cards','platform_match_registry','fantasy_market_atomic','fantasy_tournament_lineups','fantasy_lineup_atomic','fantasy_card_atomic','fantasy_authoritative_clock','fantasy_clock_ingestion','fantasy_card_consumption_fence','fantasy_clock_lock_order','fantasy_card_round_lock_order'];
try{
await Promise.all([aClient.connect(),bClient.connect()]);
await db.exec("create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select null::uuid$$;");
for(const f of ['club_core_rls','fantasy_core',...files]){
try{await db.exec(await readFile(resolve(root,'backend',f+'.sql'),'utf8'));console.log('PASS '+f);}
catch(e){console.error('FAIL '+f+' '+e.code+' '+e.message);process.exitCode=1;break;}
}
if(!process.exitCode){
const u='00000000-0000-4000-8000-000000000001',t='00000000-0000-4000-8000-000000000002',p='00000000-0000-4000-8000-000000000003',q='00000000-0000-4000-8000-000000000004';
await db.exec(`insert into auth.users values ('${u}');insert into public.fantasy_tournaments(id,owner_id,name,mode,status,initial_budget,rules_version,starts_at,ends_at) values('${t}','${u}','Fixture tournament','classic','registration',100,'test',now(),now()+interval '1 day');insert into public.fantasy_tournament_members(tournament_id,user_id) values('${t}','${u}');insert into public.fantasy_credit_ledger(tournament_id,user_id,event_key,delta,reason) values('${t}','${u}','initial',100,'initial');insert into public.sport_player_registry(id,display_name,source_key,verified,fantasy_eligible) values('${p}','Fixture A','test-a',true,true),('${q}','Fixture B','test-b',true,true);insert into public.fantasy_market_offers values('${t}','${p}',60,true),('${t}','${q}',60,true);`);
const buy=(client,player,key)=>client.query('select fantasy_private.purchase_player($1,$2,$3,$4) as balance',[t,u,player,key]);
await Promise.all([aClient.query("set statement_timeout='10s'"),bClient.query("set statement_timeout='10s'")]);
await aClient.query('begin');
await buy(aClient,p,'race-a');
const pending=buy(bClient,q,'race-b').then(x=>({ok:true,x}),e=>({ok:false,e}));
await new Promise(r=>setTimeout(r,200));
await aClient.query('commit');
const result=await pending;
if(result.ok||!result.e.message.includes('INSUFFICIENT_CREDITS'))throw Error('DOUBLE_SPEND '+JSON.stringify(result));
const b=await db.query('select (select sum(delta) from public.fantasy_credit_ledger) as balance,(select count(*) from public.fantasy_roster_assets) as assets');
if(Number(b.rows[0].balance)!==40||Number(b.rows[0].assets)!==1)throw Error('RACE_READBACK_FAIL');
console.log('PASS concurrent overspend rejected; balance 40, roster 1');
await db.query("insert into public.fantasy_credit_ledger(tournament_id,user_id,event_key,delta,reason) values($1,$2,'reward-race',100,'reward')",[t,u]);
await aClient.query('begin');
await buy(aClient,q,'duplicate-a');
const duplicate=buy(bClient,q,'duplicate-b').then(x=>({ok:true,x}),e=>({ok:false,e}));
await new Promise(r=>setTimeout(r,200));
await aClient.query('commit');
const d=await duplicate;if(d.ok||!d.e.message.includes('PLAYER_ALREADY_OWNED'))throw Error('DUPLICATE_RACE_FAIL');
const final=await db.query('select (select sum(delta) from public.fantasy_credit_ledger) as balance,(select count(*) from public.fantasy_roster_assets) as assets');
if(Number(final.rows[0].balance)!==80||Number(final.rows[0].assets)!==2)throw Error('DUPLICATE_READBACK_FAIL');
console.log('PASS concurrent duplicate purchase rejected; balance 80, roster 2');

await db.exec(await readFile(resolve(root,'backend','fantasy_service_grants.sql'),'utf8'));
await db.exec(await readFile(resolve(root,'backend','fantasy_request_idempotency.sql'),'utf8'));
const z='00000000-0000-4000-8000-000000000005';
await db.query("insert into public.sport_player_registry(id,display_name,source_key,verified,fantasy_eligible) values($1,'Fixture C','test-c',true,true)",[z]);
await db.query("insert into public.fantasy_market_offers values($1,$2,60,true)",[t,z]);
const execute=(client,player)=>client.query("select fantasy_private.execute_request($1,'purchase','same-request',$2::jsonb) as response",[u,JSON.stringify({tournamentId:t,playerId:player})]);
await Promise.all([aClient.query('set role service_role'),bClient.query('set role service_role')]);
await aClient.query('begin');
const first=await execute(aClient,z);
const replay=execute(bClient,z);
await new Promise(r=>setTimeout(r,200));
await aClient.query('commit');
const second=await replay;
if(first.rows[0].response.balance!==20||second.rows[0].response.balance!==20)throw Error('REPLAY_BALANCE');
console.log('PASS concurrent idempotent purchase replay');
let conflict;try{await execute(bClient,q)}catch(e){conflict=e}
if(conflict?.message!=='IDEMPOTENCY_CONFLICT')throw Error('REPLAY_CONFLICT');
console.log('PASS conflicting payload rejected');
await Promise.all([aClient.query('reset role'),bClient.query('reset role')]);
const check=await db.query("select (select sum(delta) from public.fantasy_credit_ledger) as balance,(select count(*) from public.fantasy_roster_assets) as assets,(select count(*) from fantasy_private.request_receipts) as receipts");
if(Number(check.rows[0].balance)!==20||Number(check.rows[0].assets)!==3||Number(check.rows[0].receipts)!==1)throw Error('REPLAY_READBACK');
console.log('PASS one debit, one asset, one receipt');
await db.exec(await readFile(resolve(root,'backend','fantasy_rate_limit.sql'),'utf8'));
await db.query("insert into fantasy_private.command_quota(user_id,bucket,hits) values($1,floor(extract(epoch from clock_timestamp())/60),59)",[u]);
await Promise.all([aClient.query('set role service_role'),bClient.query('set role service_role')]);
const consume=c=>c.query('select fantasy_private.consume_command_quota($1) as allowed',[u]);
const results=await Promise.all([consume(aClient),consume(bClient)]);
if(results.filter(x=>x.rows[0].allowed===true).length!==1)throw Error('QUOTA_RACE_FAIL');
console.log('PASS concurrent quota boundary');
await Promise.all([aClient.query('reset role'),bClient.query('reset role')]);
const quota=await db.query('select hits from fantasy_private.command_quota where user_id=$1',[u]);
if(quota.rows.length!==1||quota.rows[0].hits!==60)throw Error('QUOTA_READBACK_FAIL');
console.log('PASS quota persisted exactly 60');
await db.query(await readFile(resolve(root,'backend','fantasy_quota_retention.sql'),'utf8'));
await db.query(await readFile(resolve(root,'backend','fantasy_quota_maintenance_lock.sql'),'utf8'));
await db.query("insert into fantasy_private.command_quota(user_id,bucket,hits) values($1,1,1)",[u]);
await Promise.all([aClient.query('set role service_role'),bClient.query('set role service_role')]);
await aClient.query('begin');
const clean=c=>c.query('select fantasy_private.prune_command_quota_locked(1000) as n');
if((await clean(aClient)).rows[0].n!==1)throw Error('LOCK_CLEAN');
if((await clean(bClient)).rows[0].n!==-1)throw Error('LOCK_BUSY');
console.log('PASS distributed maintenance lock');
await aClient.query('rollback');
if((await clean(bClient)).rows[0].n!==1)throw Error('LOCK_ROLLBACK');
console.log('PASS rollback restores row and releases lock');
try{await bClient.query('select fantasy_private.prune_command_quota(1000)');throw Error('BYPASS_ALLOWED');}catch(e){if(e.code!=='42501')throw e;}
console.log('PASS direct maintenance bypass denied');
await Promise.all([aClient.query('reset role'),bClient.query('reset role')]);
await db.query(await readFile(resolve(root,'backend','fantasy_command_quotas.sql'),'utf8'));
await db.query(await readFile(resolve(root,'backend','fantasy_command_quota_retention.sql'),'utf8'));
await db.query('truncate fantasy_private.command_quota,fantasy_private.command_specific_quota');
await db.query("insert into fantasy_private.command_specific_quota(user_id,command,bucket,hits) values($1,'purchase',floor(extract(epoch from clock_timestamp())/60),19)",[u]);
await Promise.all([aClient.query('set role service_role'),bClient.query('set role service_role')]);
const specific=c=>c.query("select fantasy_private.consume_command_quota($1,'purchase') as allowed",[u]);
const sr=await Promise.all([specific(aClient),specific(bClient)]);
if(sr.filter(x=>x.rows[0].allowed===true).length!==1)throw Error('SPECIFIC_RACE');
console.log('PASS concurrent command quota');
await Promise.all([aClient.query('reset role'),bClient.query('reset role')]);
const counts=await db.query("select (select sum(hits)::int from fantasy_private.command_quota where user_id=$1) as global_hits,(select sum(hits)::int from fantasy_private.command_specific_quota where user_id=$1) as specific_hits",[u]);
if(counts.rows[0].global_hits!==2||counts.rows[0].specific_hits!==20)throw Error('SPECIFIC_READBACK');
console.log('PASS global and specific counters persisted');
const {createDeadlineDatabase}=await import(new URL('file:///'+resolve(root,'engine/transaction-deadlines.mjs').replaceAll('\\','/')));
let discarded=false;
const deadline=createDeadlineDatabase({connect:async()=>({query:(...args)=>bClient.query(...args),release:d=>{discarded=d}})},{statementMs:500,lockMs:100});
await db.query('create table deadline_fixture(id int primary key,n int);insert into deadline_fixture values(1,0)');
try{await deadline.query('with changed as (update deadline_fixture set n=1 returning n) select pg_sleep(2),n from changed');throw Error('TIMEOUT_MISSING');}catch(e){if(e.code!=='57014')throw e;}
if((await db.query('select n from deadline_fixture')).rows[0].n!==0||discarded)throw Error('TIMEOUT_ROLLBACK');
console.log('PASS statement timeout and rollback');
await aClient.query('begin');await aClient.query('update deadline_fixture set n=2');
try{try{await deadline.query('update deadline_fixture set n=3');throw Error('LOCK_TIMEOUT_MISSING');}catch(e){if(e.code!=='55P03')throw e;}}finally{await aClient.query('rollback');}
console.log('PASS lock timeout');
await deadline.query('update deadline_fixture set n=4');
if((await db.query('select n from deadline_fixture')).rows[0].n!==4)throw Error('RECOVERY');
console.log('PASS connection reusable after timeout');



}
}finally{await Promise.allSettled([aClient.end(),bClient.end()]);await pg.stop();}
