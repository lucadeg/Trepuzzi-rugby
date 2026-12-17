import {PGlite} from '@electric-sql/pglite';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
const root=process.argv[2]||process.cwd(),db=new PGlite();
const id=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0');
const u=id(1),v=id(2),t=id(3),other=id(4),p=id(5),q=id(6),r=id(7),hidden=id(8),bad=id(9);
let passed=0;
function pass(label){passed++;console.log('PASS '+label);}
try{
 await db.exec("create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated,anon;");
 for(const f of ['club_core_rls','fantasy_core','platform_events','platform_multiclub','platform_social','fantasy_tournaments','platform_match_registry','fantasy_market_atomic','fantasy_market_snapshot'])await db.exec(await readFile(resolve(root,'backend',f+'.sql'),'utf8'));
 pass('migration chain');
 await db.exec(`insert into auth.users values ('${u}'),('${v}');
 insert into public.fantasy_tournaments(id,owner_id,name,mode,status,initial_budget,rules_version,starts_at,ends_at) values ('${t}','${u}','First tournament','classic','registration',100,'test',now(),now()+interval '1 day'),('${other}','${v}','Other tournament','classic','registration',100,'test',now(),now()+interval '1 day');
 insert into public.fantasy_tournament_members(tournament_id,user_id) values ('${t}','${u}'),('${other}','${v}');
 insert into public.sport_player_registry(id,display_name,source_key,verified,fantasy_eligible) values ('${p}','Owned','owned',true,true),('${q}','Available','available',true,true),('${r}','Inactive owned','inactive',false,false),('${hidden}','Other private','hidden',true,true),('${bad}','Unverified','bad',false,false);
 insert into public.fantasy_market_offers values ('${t}','${p}',60,true),('${t}','${q}',30,true),('${t}','${r}',10,false),('${t}','${bad}',1,true),('${other}','${hidden}',10,true);
 insert into public.fantasy_roster_assets(tournament_id,user_id,player_id,purchase_price) values ('${t}','${u}','${p}',60),('${t}','${u}','${r}',10),('${other}','${v}','${hidden}',10);
 insert into public.fantasy_credit_ledger(tournament_id,user_id,event_key,delta,reason,created_at) values ('${t}','${u}','initial',100,'initial',now()-interval '2 days'),('${t}','${u}','buy',-70,'purchase',now()-interval '1 day'),('${other}','${v}','initial',999,'initial',now());
 insert into public.fantasy_credit_ledger(tournament_id,user_id,event_key,delta,reason) select '${t}','${u}','reward-'||n,1,'reward' from generate_series(1,25) n;`);
 await db.exec("set role authenticated");
 await db.query("select set_config('request.jwt.claim.sub',$1,false)",[u]);
 const snap=async(tournament=t,offset=0)=>(await db.query('select public.fantasy_market_snapshot($1,$2) as data',[tournament,offset])).rows[0].data;
 const s=await snap();assert.equal(s.balance,'55');assert.equal(s.ledger.length,20);assert(s.ledger.every(x=>x.reason==='reward'));pass('complete exact ledger balance despite bounded history');
 assert.deepEqual(s.market.map(x=>[x.player_id,x.owned]),[[p,true],[q,false]]);pass('market verified active offers and ownership');
 assert.deepEqual(s.roster.map(x=>x.player_id),[p,r]);pass('inactive roster retained');
 assert.equal((await snap(t,1)).market[0].player_id,q);assert.equal((await snap(t,2)).market.length,0);pass('stable offset pagination');
 await assert.rejects(()=>snap(other),e=>e.code==='42501');pass('nonmember snapshot denied');
 await assert.rejects(()=>snap(t,-1),e=>e.code==='22023');pass('negative offset denied');
 await assert.rejects(()=>snap(t,null),e=>e.code==='22023');pass('null offset denied');
 const names=(await db.query('select id,display_name from public.sport_player_registry order by id')).rows;assert.deepEqual(names.map(x=>x.id),[p,q,r]);pass('direct registry RLS isolates private players');
 await assert.rejects(()=>db.query('select source_key from public.sport_player_registry'),e=>e.code==='42501');pass('registry source key denied');
 await assert.rejects(()=>db.query("update public.fantasy_credit_ledger set delta=100"),e=>e.code==='42501');pass('direct ledger mutation denied');
 await db.query("select set_config('request.jwt.claim.sub',$1,false)",[v]);const otherSnapshot=await snap(other);assert.equal(otherSnapshot.balance,'999');assert.deepEqual(otherSnapshot.roster.map(x=>x.player_id),[hidden]);await assert.rejects(()=>snap(t),e=>e.code==='42501');pass('identity switch isolated');
 await db.query("select set_config('request.jwt.claim.sub','',false)");await assert.rejects(()=>snap(t),e=>e.code==='42501');pass('missing identity denied');
 await db.exec('reset role; set role anon');await assert.rejects(()=>snap(t),e=>e.code==='42501');pass('anonymous execute denied');
 console.log('TOTAL '+passed+'/'+passed);
}finally{await db.close();}
