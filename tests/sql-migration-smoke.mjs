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
}finally{await db.close();}
