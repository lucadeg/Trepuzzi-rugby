import {PGlite} from '@electric-sql/pglite';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
const root=process.argv[2]||process.cwd(),db=new PGlite(),id=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0');
const u=id(1),v=id(2),t=id(3),other=id(4),h=id(5),a=id(6),comp=id(7),season=id(8),match=id(9),otherMatch=id(10),r=id(11),r2=id(12),p=id(13),q=id(14),bad=id(15),card=id(16),used=id(17),privateCard=id(18),lineup=id(19),older=id(20);let n=0;
const pass=s=>{n++;console.log('PASS '+s);};
const apply=async f=>db.exec(await readFile(resolve(root,'backend',f+'.sql'),'utf8'));
const snap=async round=>(await db.query('select public.fantasy_live_snapshot($1) as data',[round])).rows[0].data;
const who=async x=>db.query("select set_config('request.jwt.claim.sub',$1,false)",[x]);
try{
await db.exec("create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated,anon;");
for(const f of ['club_core_rls','fantasy_core','platform_events','platform_multiclub','platform_social','fantasy_tournaments','fantasy_live_cards','platform_match_registry','fantasy_market_atomic','fantasy_tournament_lineups','fantasy_lineup_atomic','fantasy_card_atomic','fantasy_authoritative_clock','fantasy_clock_ingestion','fantasy_card_consumption_fence','fantasy_clock_lock_order','fantasy_card_round_lock_order','fantasy_live_snapshot'])await apply(f);
pass('migration chain');
await db.exec(`insert into auth.users values ('${u}'),('${v}');
insert into public.fantasy_tournaments(id,owner_id,name,mode,status,initial_budget,rules_version,starts_at,ends_at) values ('${t}','${u}','First tournament','classic','active',100,'test',now()-interval '1 day',now()+interval '1 day'),('${other}','${v}','Other tournament','classic','active',100,'test',now()-interval '1 day',now()+interval '1 day');
insert into public.fantasy_tournament_members(tournament_id,user_id) values ('${t}','${u}'),('${other}','${v}');
insert into public.sport_clubs(id,slug,name,country,verified) values ('${h}','home','Home','IT',true),('${a}','away','Away','IT',true);
insert into public.sport_competitions(id,name,country,format,verified) values ('${comp}','Competition','IT','xv',true);
insert into public.sport_seasons(id,competition_id,label,starts_on,ends_on) values ('${season}','${comp}','Season',current_date,current_date+30);
insert into public.sport_season_clubs values ('${season}','${h}'),('${season}','${a}');
insert into public.sport_match_registry(id,season_id,home_club_id,away_club_id,kickoff,status,source_uri,source_key) values ('${match}','${season}','${h}','${a}',now(),'live','https://example.invalid','source-secret'),('${otherMatch}','${season}','${h}','${a}',now(),'scheduled','https://example.invalid','other-secret');
insert into public.fantasy_tournament_rounds(id,tournament_id,match_id,locks_at) values ('${r}','${t}','${match}',now()-interval '1 minute'),('${r2}','${other}','${otherMatch}',now()+interval '1 day');
insert into public.sport_player_registry(id,display_name,source_key,verified,fantasy_eligible) values ('${p}','Player A','p-secret',true,true),('${q}','Player B','q-secret',true,true),('${bad}','Hidden name','bad-secret',false,false);
insert into public.sport_match_lineups values ('${match}','${p}','${h}',1,true),('${match}','${q}','${h}',2,true),('${match}','${bad}','${a}',1,true);
insert into public.fantasy_market_offers values ('${t}','${p}',10,true),('${t}','${q}',10,true);
insert into public.fantasy_roster_assets(tournament_id,user_id,player_id,purchase_price) values ('${t}','${u}','${p}',10),('${t}','${u}','${q}',10);
insert into public.fantasy_tournament_lineups(id,round_id,tournament_id,user_id,revision) values ('${older}','${r}','${t}','${u}',1),('${lineup}','${r}','${t}','${u}',2);
insert into public.fantasy_tournament_picks(lineup_id,tournament_id,user_id,player_id,slot,captain) values ('${older}','${t}','${u}','${q}',1,true),('${lineup}','${t}','${u}','${p}',1,true);
insert into public.sport_match_clock(match_id,game_second,revision,source_event_key,observed_at,received_at,running) values ('${match}',123,9,'clock-secret',clock_timestamp(),clock_timestamp(),true);
insert into public.sport_match_actions(id,match_id,player_id,source_event_key,revision,action_code,game_second,quantity,status,source_uri) values
('${id(30)}','${match}','${p}','corrected',1,'try',100,1,'verified','https://example.invalid'),
('${id(31)}','${match}','${p}','corrected',2,'try',101,2,'verified','https://example.invalid'),
('${id(32)}','${match}','${q}','voided',1,'tackle',110,1,'verified','https://example.invalid'),
('${id(33)}','${match}','${q}','voided',2,'tackle',110,1,'void','https://example.invalid'),
('${id(34)}','${match}','${q}','pending',1,'try',120,1,'verified','https://example.invalid'),
('${id(35)}','${match}','${q}','pending',2,'try',120,1,'pending','https://example.invalid'),
('${id(36)}','${match}','${bad}','unverified-player',1,'try',122,1,'verified','https://example.invalid'),
('${id(37)}','${match}','${q}','valid-other',1,'tackle',99,1,'verified','https://example.invalid');
insert into public.fantasy_card_definitions values ('active',1,'Active card',array['try'],2,300,true),('inactive',1,'Inactive card',array['try'],1,300,false);
insert into public.fantasy_card_inventory(id,tournament_id,user_id,card_id) values ('${card}','${t}','${u}','active'),('${used}','${t}','${u}','inactive'),('${privateCard}','${other}','${v}','active');
insert into public.fantasy_card_consumptions(inventory_id,activation_model,activation_id) values ('${used}','tournament','${id(40)}');`);
await db.exec('set role authenticated');await who(u);
const s=await snap(r);assert.equal(s.match_id,match);assert.equal(s.tournament_id,t);assert.equal(s.home,'Home');assert.equal(s.status,'live');pass('authorized match metadata');
assert.equal(s.clock.second,123);assert.equal(s.clock.revision,'9');assert.equal(s.clock.fresh,true);pass('authoritative clock sample');
assert.deepEqual(s.events.map(x=>[x.id,x.in_lineup]),[[id(31),true],[id(37),false]]);assert.equal(s.events[0].quantity,'2.000');pass('latest revisions only; void pending and unverified excluded');
assert.equal(s.cards.length,2);assert.equal(s.cards.find(c=>c.id===used).consumed,true);assert.equal(s.cards.find(c=>c.id===used).active,false);assert.equal(s.cards.find(c=>c.id===card).consumed,false);pass('own active and consumed card inventory');
assert.equal(s.score_available,false);assert(!JSON.stringify(s).includes('secret'));assert(!JSON.stringify(s).includes('example.invalid'));assert(!JSON.stringify(s).includes(privateCard));pass('no false score or private source data');
await assert.rejects(()=>snap(r2),e=>e.code==='42501');await assert.rejects(()=>snap(id(999)),e=>e.code==='42501');pass('foreign and unknown round denied');
for(const table of ['sport_match_actions','sport_match_clock','fantasy_card_consumptions','sport_match_registry'])await assert.rejects(()=>db.query('select * from public.'+table),e=>e.code==='42501');pass('restricted raw tables remain denied');
await who(v);const o=await snap(r2);assert.equal(o.clock,null);assert.deepEqual(o.events,[]);assert.deepEqual(o.cards.map(x=>x.id),[privateCard]);await assert.rejects(()=>snap(r),e=>e.code==='42501');pass('identity isolation and absent clock');
await who('');await assert.rejects(()=>snap(r),e=>e.code==='42501');pass('missing identity denied');
await db.exec('reset role;set role anon');await assert.rejects(()=>snap(r),e=>e.code==='42501');pass('anonymous execute denied');
await db.exec('reset role');await db.query("update public.sport_match_clock set observed_at=clock_timestamp()-interval '10 seconds' where match_id=$1",[match]);await db.exec('set role authenticated');await who(u);assert.equal((await snap(r)).clock.fresh,false);pass('stale clock marked');
await db.exec('reset role');await db.query("update public.sport_match_clock set observed_at=clock_timestamp()+interval '10 seconds' where match_id=$1",[match]);await db.exec('set role authenticated');await who(u);assert.equal((await snap(r)).clock.fresh,false);pass('future clock marked stale');
await db.exec('reset role');await db.query("update public.sport_match_clock set observed_at=clock_timestamp(),received_at=clock_timestamp(),running=false where match_id=$1",[match]);await db.exec('set role authenticated');await who(u);const stopped=await snap(r);assert.equal(stopped.clock.running,false);assert.equal(stopped.clock.fresh,true);pass('stopped clock not advanced');
await db.exec('reset role');await db.query("insert into public.sport_match_actions(match_id,player_id,source_event_key,revision,action_code,game_second,quantity,status,source_uri) select $1,$2,'extra-'||n,1,'tackle',n,1,'verified','https://example.invalid' from generate_series(200,249) n",[match,p]);await db.exec('set role authenticated');await who(u);assert.equal((await snap(r)).events.length,41);pass('bounded event response');
console.log('TOTAL '+n+'/'+n);
}finally{await db.close();}
