import {PGlite} from '@electric-sql/pglite';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
const root=process.argv[2];if(!root)throw Error('REPO_REQUIRED');
const db=new PGlite();
const files=['platform_events','platform_multiclub','platform_social','fantasy_tournaments','fantasy_live_cards','platform_match_registry','fantasy_market_atomic','fantasy_tournament_lineups','fantasy_lineup_atomic','fantasy_card_atomic','fantasy_authoritative_clock','fantasy_clock_ingestion','fantasy_card_consumption_fence'];
try{
await db.exec("create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select null::uuid$$;");
for(const f of ['club_core_rls','fantasy_core',...files]){
try{await db.exec(await readFile(resolve(root,'backend',f+'.sql'),'utf8'));console.log('PASS '+f);}
catch(e){console.error('FAIL '+f+' '+e.code+' '+e.message);process.exitCode=1;break;}
}
if(!process.exitCode){
const u='00000000-0000-4000-8000-000000000001',t='00000000-0000-4000-8000-000000000002',p='00000000-0000-4000-8000-000000000003',q='00000000-0000-4000-8000-000000000004';
await db.exec(`insert into auth.users values ('${u}');insert into public.fantasy_tournaments(id,owner_id,name,mode,status,initial_budget,rules_version,starts_at,ends_at) values('${t}','${u}','Fixture tournament','classic','registration',100,'test',now(),now()+interval '1 day');insert into public.fantasy_tournament_members(tournament_id,user_id) values('${t}','${u}');insert into public.fantasy_credit_ledger(tournament_id,user_id,event_key,delta,reason) values('${t}','${u}','initial',100,'initial');insert into public.sport_player_registry(id,display_name,source_key,verified,fantasy_eligible) values('${p}','Fixture A','test-a',true,true),('${q}','Fixture B','test-b',true,true);insert into public.fantasy_market_offers values('${t}','${p}',60,true),('${t}','${q}',60,true);`);
const buy=(player,key)=>db.query('select fantasy_private.purchase_player($1,$2,$3,$4) as balance',[t,u,player,key]);
const a=await buy(p,'buy-a');if(Number(a.rows[0].balance)!==40)throw Error('BALANCE_FAIL');console.log('PASS purchase balance');
for(const [player,key,code] of [[q,'buy-b','INSUFFICIENT_CREDITS'],[p,'buy-a','EVENT_ALREADY_PROCESSED'],[p,'buy-c','PLAYER_ALREADY_OWNED']]){
let err;try{await buy(player,key)}catch(e){err=e}if(!err||!err.message.includes(code))throw Error('EXPECTED '+code+' GOT '+err);console.log('PASS '+code);}
const b=await db.query('select (select sum(delta) from public.fantasy_credit_ledger) as balance,(select count(*) from public.fantasy_roster_assets) as assets');if(Number(b.rows[0].balance)!==40||Number(b.rows[0].assets)!==1)throw Error('ROLLBACK_FAIL');console.log('PASS rejected purchases leave ledger and roster unchanged');
}
}finally{await db.close();}
