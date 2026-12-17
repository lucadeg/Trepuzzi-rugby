import test from 'node:test';
import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {readFile} from 'node:fs/promises';
import {createScheduledMatchAdapters} from './treputium-scheduled-match.mjs';
import {ScheduledMatchService} from '../turbo/scheduled-match.mjs';
import {MatchStore} from '../turbo/store.mjs';
import {MatchService} from '../turbo/service.mjs';
import {createTurboBridge} from './treputium-turbo-bridge.mjs';
const uuid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const actor=uuid(1),opponent=uuid(2),fixtureId=uuid(3),requestId=uuid(4),competition=uuid(5),season=uuid(6),home=uuid(7),away=uuid(8),origin='https://qa.example.test';
test('real registry queries, social eligibility, protected challenge route, no quota charge',async()=>{
 const db=new PGlite(),store=new MatchStore(':memory:');
 try{
  await db.exec("create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select null::uuid$$;");
  for(const name of ['platform_multiclub','platform_match_registry','fantasy_league_core'])await db.exec(await readFile(new URL('./'+name+'.sql',import.meta.url),'utf8'));
  await db.exec('create table fantasy.follows(actor_id uuid,target_id uuid,primary key(actor_id,target_id));create table fantasy.blocks(actor_id uuid,target_id uuid,primary key(actor_id,target_id));');
  await db.query('insert into auth.users values($1),($2)',[actor,opponent]);
  await db.query("insert into fantasy.profiles(user_id,display_name,role) values($1,'Player A','fan'),($2,'Player B','fan')",[actor,opponent]);
  await db.query("insert into fantasy.follows values($1,$2),($2,$1)",[actor,opponent]);
  await db.query("insert into public.sport_clubs(id,slug,name,country,verified) values($1,'qa-home','QA Home','IT',true),($2,'qa-away','QA Away','IT',true)",[home,away]);
  await db.query("insert into public.sport_competitions(id,name,country,format,verified) values($1,'QA XV','IT','xv',true)",[competition]);
  await db.query("insert into public.sport_seasons(id,competition_id,label,starts_on,ends_on) values($1,$2,'QA','2026-01-01','2027-01-01')",[season,competition]);
  await db.query("insert into public.sport_season_clubs values($1,$2),($1,$3)",[season,home,away]);
  const kickoff=Date.now()+3600000;
  await db.query("insert into public.sport_match_registry(id,season_id,home_club_id,away_club_id,kickoff,source_uri,source_key) values($1,$2,$3,$4,$5,'https://qa.example.test/fixture','qa-fixture')",[fixtureId,season,home,away,new Date(kickoff).toISOString()]);
  for(const [club,offset] of [[home,100],[away,200]])for(let n=1;n<=15;n++){
   const player=uuid(offset+n);await db.query("insert into public.sport_player_registry(id,display_name,source_key,verified,fantasy_eligible) values($1,$2,$3,true,true)",[player,'QA Player '+n,'qa-'+player]);
   await db.query('insert into public.sport_match_lineups values($1,$2,$3,$4,true)',[fixtureId,player,club,n]);
  }
  const adapters=createScheduledMatchAdapters({registryQuery:(s,a)=>db.query(s,a),profileQuery:(s,a)=>db.query(s,a)});
  assert.equal(await adapters.eligibleOpponent(actor,opponent),true);assert.equal((await adapters.loadFixture(fixtureId)).home.players.length,15);
  await db.query('insert into fantasy.blocks values($1,$2)',[opponent,actor]);assert.equal(await adapters.eligibleOpponent(actor,opponent),false);await db.query('delete from fantasy.blocks where actor_id=$1',[opponent]);
  const scheduledMatches=new ScheduledMatchService(store,adapters),service=new MatchService(store);let charged=0;
  const route=createTurboBridge({origin,enabled:true,authenticate:async r=>r.headers.get('authorization')==='qa'?{userId:actor}:null,verifyCsrf:(_,v)=>v==='csrf',rateLimit:()=>true,sessionContext:()=>({csrf:'csrf',sessionScope:'scope'}),service,scheduledMatches,admit:async()=>{charged++;return {allowed:true}},hasAdmission:async()=>false,handle:()=>new Response('fallback')});
  const send=(body,headers={})=>route(new Request(origin+'/api/fantasy/turbo/challenges',{method:'POST',headers:{origin,authorization:'qa','x-csrf-token':'csrf','content-type':'application/json',...headers},body:JSON.stringify(body)}));
  const opts=await route(new Request(origin+'/api/fantasy/turbo/options',{headers:{authorization:'qa'}}));assert.equal(opts.status,200);const available=await opts.json();assert.equal(available.fixtures.length,1);assert.equal(available.fixtures[0].id,fixtureId);assert.equal(available.opponents[0].id,opponent);assert.equal((await route(new Request(origin+'/api/fantasy/turbo/options'))).status,401);
  const input={fixtureId,opponentId:opponent,side:'home',requestId};
  assert.equal((await send(input,{authorization:'none'})).status,401);assert.equal((await send(input,{'x-csrf-token':'invalid'})).status,403);assert.equal((await send({...input,actorId:opponent})).status,400);
  const created=await send(input);assert.equal(created.status,200);const receipt=await created.json();assert.match(receipt.matchId,/^[a-f0-9]{48}$/);assert.equal(receipt.replayed,false);
  const replay=await send(input);assert.equal((await replay.json()).replayed,true);assert.equal(charged,0);assert.equal(store.db.prepare('select count(*) as n from matches').get().n,1);
  assert.equal((await send({...input,requestId:uuid(9)})).status,409);
 }finally{store.close();await db.close()}
});
