import {readFile} from 'node:fs/promises';
import {createNativeFixtures} from './fantasy-native-fixtures.mjs';
import {verifyDraftRace} from './fantasy-native-draft-races.mjs';
import {verifyLeagueRace} from './fantasy-native-league-races.mjs';
import {verifySocialMarketRace} from './fantasy-native-social-market-races.mjs';
const migrations=['core','gameplay','market','lineups','league_join','competitions','invites','reconciliation','scoring','social','sessions','api_role','invite_transactions','h2h','h2h_configure','h2h_rounds','knockout','draft','draft_timeout','draft_worker','lock_order','scoring_lock_order','auth_correlation'];
const scenarios=[['C01','double-pick',verifyDraftRace],['C02','pick-timeout',verifyDraftRace],['C03','lineup-scoring',verifyLeagueRace],['C04','join-configure',verifyLeagueRace],['C05','social-block',verifySocialMarketRace],['C06','market-lineup',verifySocialMarketRace]];
async function main(){
 if(process.env.FANTASY_QA_CONFIRM!=='DISPOSABLE_ONLY')throw Error('Explicit disposable database confirmation required');
 const url=new URL(process.env.FANTASY_QA_DATABASE_URL??'');
 if(!['postgres:','postgresql:'].includes(url.protocol)||!['localhost','127.0.0.1','[::1]'].includes(url.hostname)||!/^\/fantasy_qa_[a-z0-9_]+$/.test(url.pathname)||url.search||url.hash)throw Error('Local dedicated QA database URL required');
 const {Client}=await import('pg');
 const connect=async()=>{const c=new Client({connectionString:url.href,connectionTimeoutMillis:5000,query_timeout:35000});await c.connect();return c;};
 const admin=await connect();
 try{
 const identity=(await admin.query("select current_database() as db,version() as version,host(inet_server_addr()) as addr")).rows[0];
 if(identity.db!==url.pathname.slice(1)||!['127.0.0.1','::1'].includes(identity.addr)||!/PostgreSQL/.test(identity.version))throw Error('QA identity mismatch');
 const existing=(await admin.query("select nspname from pg_namespace where nspname in ('fantasy','auth')")).rows;
 const resume=process.env.FANTASY_QA_RESUME==='VERIFIED_EXISTING_QA';
 if(existing.length&&!resume)throw Error('Fresh QA database required');
 if(resume&&(identity.db!=='fantasy_qa_concurrency'||existing.length!==2))throw Error('Resume identity mismatch');
 const roles=(await admin.query("select rolname from pg_roles where rolname in ('anon','authenticated','fantasy_api','fantasy_draft_worker')")).rows;
 if(resume&&roles.length!==4)throw Error('Resume roles mismatch');
 if(!resume){
 if(roles.length)throw Error('Fresh dedicated PostgreSQL cluster required: QA roles already exist');
 await admin.query('create role anon nologin; create role authenticated nologin; create schema auth; create table auth.users(id uuid primary key);');
 for(const m of migrations){await admin.query(await readFile(new URL('./fantasy_'+m+'.sql',import.meta.url),'utf8'));console.log('MIGRATION PASS',m);}
 }else{console.log('RESUME: existing QA schema; migrations not reapplied');}
 const prepare=createNativeFixtures(admin),results=[];
 for(const [id,kind,run] of scenarios){
 const start=Date.now();
 try{await run({connect,prepare,kind});results.push({id,status:'PASS',ms:Date.now()-start});}
 catch(e){results.push({id,status:'FAIL',ms:Date.now()-start,error:e.message});}
 }
 console.log(JSON.stringify({server:identity.version,migrationsApplied:resume?0:migrations.length,resume,results},null,2));
 if(results.some(x=>x.status!=='PASS'))process.exitCode=1;
 }finally{await admin.end();}
}
main().catch(e=>{console.error('QA BLOCKED:',e.message);process.exitCode=1;});
