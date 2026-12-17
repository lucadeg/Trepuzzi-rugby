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
if(!process.exitCode){
const u='00000000-0000-4000-8000-000000000001',t='00000000-0000-4000-8000-000000000002';
const id=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0');
await db.exec(`insert into public.sport_clubs(id,slug,name,country) values('${id(1)}','fixture-home','Home','IT'),('${id(2)}','fixture-away','Away','IT');insert into public.sport_competitions(id,name,country,format) values('${id(3)}','Fixture league','IT','xv');insert into public.sport_seasons(id,competition_id,label,starts_on,ends_on) values('${id(4)}','${id(3)}','Fixture',current_date,current_date+30);insert into public.sport_season_clubs values('${id(4)}','${id(1)}'),('${id(4)}','${id(2)}');insert into public.sport_match_registry(id,season_id,home_club_id,away_club_id,kickoff,status,source_uri,source_key) values('${id(5)}','${id(4)}','${id(1)}','${id(2)}',now()+interval '1 day','scheduled','https://example.invalid','fixture-match');insert into public.fantasy_tournament_rounds(id,tournament_id,match_id,locks_at) values('${id(6)}','${t}','${id(5)}',now()+interval '1 hour');`);
const picks=[];
for(let n=10;n<25;n++){const p=id(n);await db.query('insert into public.sport_player_registry(id,display_name,source_key,verified,fantasy_eligible) values($1,$2,$3,true,true)',[p,'Fixture '+n,'fixture-'+n]);await db.query('insert into public.fantasy_market_offers values($1,$2,1,true)',[t,p]);await db.query('insert into public.fantasy_roster_assets(tournament_id,user_id,player_id,purchase_price) values($1,$2,$3,1)',[t,u,p]);picks.push({player_id:p,slot:n-9,captain:n===10});}
const submit=p=>db.query('select fantasy_private.submit_lineup($1,$2,$3::jsonb) as id',[id(6),u,JSON.stringify(p)]);
await submit(picks);await submit(picks.map((p,i)=>({...p,captain:i===1})));console.log('PASS lineup revisions');
for(const [p,code] of [[picks.slice(1),'INVALID_LINEUP_SIZE'],[picks.map(p=>({...p,captain:false})),'INVALID_CAPTAIN_COUNT'],[picks.map((p,i)=>i===1?{...p,slot:1}:p),'23505'],[picks.map((p,i)=>i===1?{...p,player_id:id(999)}:p),'23503']]){
let err;try{await submit(p)}catch(e){err=e}if(!err||!(err.message.includes(code)||err.code===code))throw Error('EXPECTED '+code+' GOT '+err);console.log('PASS lineup '+code);}
const counts=await db.query('select (select count(*) from public.fantasy_tournament_lineups) as lineups,(select count(*) from public.fantasy_tournament_picks) as picks');if(Number(counts.rows[0].lineups)!==2||Number(counts.rows[0].picks)!==30)throw Error('LINEUP_ROLLBACK_FAIL');console.log('PASS lineup rollback');
await db.query("update public.fantasy_tournament_rounds set locks_at=now()-interval '1 second' where id=$1",[id(6)]);let err;try{await submit(picks)}catch(e){err=e}if(!err?.message.includes('LINEUP_LOCKED'))throw Error('DEADLINE_FAIL');console.log('PASS lineup deadline');
}
if(!process.exitCode){
const match='10000000-0000-4000-8000-000000000005';
const ingest=(second,revision,key)=>db.query("select fantasy_private.ingest_match_clock($1,$2,$3,$4,'2026-01-01T00:00:00Z',true) as result",[match,second,revision,key]);
if((await ingest(60,1,'clock-a')).rows[0].result!=='ACCEPTED')throw Error('CLOCK_ACCEPT_FAIL');console.log('PASS clock accepted');
if((await ingest(60,1,'clock-a')).rows[0].result!=='DUPLICATE')throw Error('CLOCK_DUPLICATE_FAIL');console.log('PASS clock duplicate');
for(const [sec,rev,key,code] of [[61,1,'clock-b','CLOCK_REVISION_CONFLICT'],[59,2,'clock-c','CLOCK_REGRESSION'],[-1,3,'clock-d','INVALID_CLOCK_EVENT']]){
let err;try{await ingest(sec,rev,key)}catch(e){err=e}if(!err?.message.includes(code))throw Error('EXPECTED '+code+' GOT '+err);console.log('PASS '+code);}
if((await ingest(61,2,'clock-e')).rows[0].result!=='ACCEPTED')throw Error('CLOCK_ADVANCE_FAIL');console.log('PASS clock advance');
const c=await db.query('select game_second,revision from public.sport_match_clock where match_id=$1',[match]);if(Number(c.rows[0].game_second)!==61||Number(c.rows[0].revision)!==2)throw Error('CLOCK_STATE_FAIL');console.log('PASS clock persisted state');
}
if(!process.exitCode){
const u='00000000-0000-4000-8000-000000000001',t='00000000-0000-4000-8000-000000000002',match='10000000-0000-4000-8000-000000000005',player='10000000-0000-4000-8000-000000000010';
const l=(await db.query('select id from public.fantasy_tournament_lineups order by revision desc limit 1')).rows[0].id;
await db.query("update public.sport_match_registry set status='live' where id=$1",[match]);
await db.exec("insert into public.fantasy_card_definitions(id,version,label,action_ids,multiplier,duration_seconds,active) values('fixture-card',1,'Fixture card',array['tackle'],2,900,true)");
const cards=[];for(let i=0;i<2;i++)cards.push((await db.query("insert into public.fantasy_card_inventory(tournament_id,user_id,card_id) values($1,$2,'fixture-card') returning id",[t,u])).rows[0].id);
const activate=(card,key)=>db.query('select fantasy_private.activate_tournament_card($1,$2,$3,$4,61,$5)',[card,l,player,u,key]);
await activate(cards[0],'activate-a');console.log('PASS card activation');
for(const [card,key,code] of [[cards[0],'activate-b','CARD_ALREADY_USED'],[cards[1],'activate-c','CARD_OVERLAP']]){let err;try{await activate(card,key)}catch(e){err=e}if(!err?.message.includes(code))throw Error('EXPECTED '+code+' GOT '+err);console.log('PASS '+code);}
const a=await db.query('select multiplier,definition_version,starts_game_second,ends_game_second from public.fantasy_tournament_card_activations');if(a.rows.length!==1||Number(a.rows[0].multiplier)!==2||a.rows[0].definition_version!==1||a.rows[0].starts_game_second!==61||a.rows[0].ends_game_second!==961)throw Error('SNAPSHOT_FAIL');console.log('PASS card snapshot');
const c=await db.query('select inventory_id from public.fantasy_card_consumptions');if(c.rows.length!==1||c.rows[0].inventory_id!==cards[0])throw Error('CONSUMPTION_FAIL');console.log('PASS consumption registry');
}
if(!process.exitCode){
const u='00000000-0000-4000-8000-000000000001',t='00000000-0000-4000-8000-000000000002',match='10000000-0000-4000-8000-000000000005',player='10000000-0000-4000-8000-000000000011';
const l=(await db.query('select id from public.fantasy_tournament_lineups order by revision desc limit 1')).rows[0].id;
const card=(await db.query("insert into public.fantasy_card_inventory(tournament_id,user_id,card_id) values($1,$2,'fixture-card') returning id",[t,u])).rows[0].id;
const activate=()=>db.query('select fantasy_private.activate_card_from_clock($1,$2,$3,$4,$5) as id',[card,l,player,u,'clock-card']);
async function rejects(code){let err;try{await activate()}catch(e){err=e}if(!err?.message.includes(code))throw Error('EXPECTED '+code+' GOT '+err);console.log('PASS '+code);}
await rejects('CLOCK_STALE');
await db.query("update public.sport_match_clock set running=false where match_id=$1",[match]);await rejects('CLOCK_STOPPED');
await db.query("update public.sport_match_clock set running=true,observed_at=clock_timestamp(),received_at=clock_timestamp() where match_id=$1",[match]);
const a=await activate();const row=(await db.query('select starts_game_second from public.fantasy_tournament_card_activations where id=$1',[a.rows[0].id])).rows[0];if(row.starts_game_second!==61)throw Error('AUTHORITATIVE_SECOND_FAIL');console.log('PASS authoritative activation');
await rejects('CARD_ALREADY_USED');
}
if(!process.exitCode){
const u='00000000-0000-4000-8000-000000000001',v='00000000-0000-4000-8000-000000000099';
await db.query('insert into auth.users values($1)',[v]);
await db.exec("create or replace function auth.uid() returns uuid language sql stable as $auth$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$auth$;grant usage on schema auth to authenticated;grant execute on function auth.uid() to authenticated;set role authenticated;");
const tables=['fantasy_credit_ledger','fantasy_roster_assets','fantasy_tournament_lineups','fantasy_tournament_picks','fantasy_card_inventory','fantasy_tournament_card_activations','fantasy_tournaments'];
for(const who of [u,v]){
await db.query("select set_config('request.jwt.claim.sub',$1,false)",[who]);
for(const table of tables){const n=Number((await db.query('select count(*) as n from public.'+table)).rows[0].n);if(who===u?n===0:n!==0)throw Error('RLS_FAIL '+table+' '+who+' '+n);console.log('PASS RLS '+table+' '+(who===u?'owner':'outsider'));}
}
let err;try{await db.exec("delete from public.fantasy_credit_ledger")}catch(e){err=e}if(err?.code!=='42501')throw Error('WRITE_PERMISSION_FAIL');console.log('PASS direct ledger write denied');await db.exec('reset role');
}
if(!process.exitCode){
const roles=['anon','authenticated'];
const tables=['platform_events','platform_event_deliveries','sport_match_clock','sport_match_actions','fantasy_card_consumptions'];
for(const role of roles)for(const table of tables){
const a=await db.query("select has_table_privilege($1,$2,'SELECT') as r,has_table_privilege($1,$2,'INSERT') as w,has_table_privilege($1,$2,'UPDATE') as u,has_table_privilege($1,$2,'DELETE') as d",[role,'public.'+table]);
if(Object.values(a.rows[0]).some(Boolean))throw Error('PRIVILEGE_LEAK '+role+' '+table);console.log('PASS restricted '+role+' '+table);}
const f=await db.query("select p.proname,has_function_privilege('authenticated',p.oid,'EXECUTE') as auth,has_function_privilege('anon',p.oid,'EXECUTE') as anon from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='fantasy_private'");
if(f.rows.length!==6)throw Error('FUNCTION_COUNT '+f.rows.length);
for(const row of f.rows){if(row.auth||row.anon)throw Error('RPC_LEAK '+row.proname);console.log('PASS private function '+row.proname);}
}
if(!process.exitCode){
await db.exec(await readFile(resolve(root,'backend','fantasy_service_grants.sql'),'utf8'));
await db.exec('set role service_role');
const u='00000000-0000-4000-8000-000000000001',t='00000000-0000-4000-8000-000000000002',q='00000000-0000-4000-8000-000000000004';
let err;try{await db.query('select fantasy_private.purchase_player($1,$2,$3,$4)',[t,u,q,'server-buy'])}catch(e){err=e}if(!err?.message.includes('INSUFFICIENT_CREDITS'))throw Error('SERVER_PURCHASE '+err);console.log('PASS service role purchase authorization');
const round='10000000-0000-4000-8000-000000000006';const picks=Array.from({length:15},(_,i)=>({player_id:'10000000-0000-4000-8000-'+String(i+10).padStart(12,'0'),slot:i+1,captain:i===0}));
await db.query("update public.fantasy_tournament_rounds set locks_at=now()+interval '1 hour' where id=$1",[round]);
await db.query('select fantasy_private.submit_lineup($1,$2,$3::jsonb)',[round,u,JSON.stringify(picks)]);console.log('PASS service role lineup persistence');
await db.exec('reset role');
}
if(!process.exitCode){
const u='00000000-0000-4000-8000-000000000001',t='00000000-0000-4000-8000-000000000002',q='00000000-0000-4000-8000-000000000004';
await db.query("insert into public.fantasy_credit_ledger(tournament_id,user_id,event_key,delta,reason) values($1,$2,'fixture-reward',100,'reward')",[t,u]);
await db.exec('set role service_role');
const a=await db.query('select fantasy_private.purchase_player($1,$2,$3,$4) as balance',[t,u,q,'server-success']);
if(Number(a.rows[0].balance)!==80)throw Error('SERVER_BALANCE_FAIL');console.log('PASS service role successful purchase');
await db.exec('reset role');
const b=await db.query("select count(*) as n from public.fantasy_credit_ledger where event_key='server-success' and delta=-60");if(Number(b.rows[0].n)!==1)throw Error('SERVER_LEDGER_FAIL');console.log('PASS service role ledger readback');
}
if(!process.exitCode){
const {createGateway}=await import(new URL('file:///'+resolve(root,'engine/api-gateway.mjs').replaceAll('\\','/')));
const {createDatabaseCommands}=await import(new URL('file:///'+resolve(root,'engine/database-commands.mjs').replaceAll('\\','/')));
const {createHttpHandler}=await import(new URL('file:///'+resolve(root,'engine/http-handler.mjs').replaceAll('\\','/')));
const u='00000000-0000-4000-8000-000000000001',t='00000000-0000-4000-8000-000000000002',p='00000000-0000-4000-8000-000000000003',v='00000000-0000-4000-8000-000000000099';
const round='10000000-0000-4000-8000-000000000006';
const picks=Array.from({length:15},(_,i)=>({player_id:'10000000-0000-4000-8000-'+String(i+10).padStart(12,'0'),slot:i+1,captain:i===0}));
const handler=createHttpHandler(createGateway({verifyToken:async token=>token==='owner'?{id:u}:token==='outsider'?{id:v}:null,commands:createDatabaseCommands(db),legacyPurchase:true}));
const call=(command,body,token='owner')=>handler(new Request('https://fixture.invalid/api/'+command,{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+token},body:JSON.stringify(body)}));
await db.exec('set role service_role');
const a=await call('submitLineup',{roundId:round,eventKey:'http-lineup',picks});if(a.status!==200)throw Error('HTTP_LINEUP '+await a.text());const lineup=(await a.json()).data.id;console.log('PASS HTTP lineup');
const b=await call('submitLineup',{roundId:round,eventKey:'http-lineup',picks},'outsider');if(b.status!==403)throw Error('HTTP_OWNERSHIP '+await b.text());console.log('PASS HTTP outsider denied');
const c=await call('purchase',{tournamentId:t,playerId:p,eventKey:'http-duplicate'});if(c.status!==409)throw Error('HTTP_CONFLICT '+await c.text());console.log('PASS HTTP purchase conflict');
await db.exec('reset role');
const row=(await db.query('select user_id from public.fantasy_tournament_lineups where id=$1',[lineup])).rows[0];if(row?.user_id!==u)throw Error('HTTP_READBACK');console.log('PASS HTTP persisted owner');
}
if(!process.exitCode){
await db.exec(await readFile(resolve(root,'backend','fantasy_request_idempotency.sql'),'utf8'));
const u='00000000-0000-4000-8000-000000000001',round='10000000-0000-4000-8000-000000000006';
const picks=Array.from({length:15},(_,i)=>({player_id:'10000000-0000-4000-8000-'+String(i+10).padStart(12,'0'),slot:i+1,captain:i===0}));
const payload={roundId:round,picks};
const run=(p,key='lineup-replay')=>db.query('select fantasy_private.execute_request($1,$2,$3,$4::jsonb) as response',[u,'submitLineup',key,JSON.stringify(p)]);
const before=Number((await db.query('select count(*) as n from public.fantasy_tournament_lineups')).rows[0].n);
await db.exec('set role service_role');
const a=(await run(payload)).rows[0].response,b=(await run(payload)).rows[0].response;
if(a.id!==b.id)throw Error('REPLAY_FAIL');console.log('PASS idempotent response');
let err;try{await run({...payload,picks:picks.map((p,i)=>({...p,captain:i===1}))})}catch(e){err=e}if(err?.message!=='IDEMPOTENCY_CONFLICT')throw Error('CONFLICT_FAIL');console.log('PASS payload conflict');
err=null;try{await run({...payload,picks:[]},'failed-request')}catch(e){err=e}if(err?.message!=='INVALID_LINEUP_SIZE')throw Error('ROLLBACK_FAIL');console.log('PASS failed request rejected');
await db.exec('reset role');
const after=Number((await db.query('select count(*) as n from public.fantasy_tournament_lineups')).rows[0].n);
if(after!==before+1)throw Error('DUPLICATE_WRITE');console.log('PASS single persisted revision');
if(Number((await db.query('select count(*) as n from fantasy_private.request_receipts')).rows[0].n)!==1)throw Error('RECEIPT_ROLLBACK');console.log('PASS receipt rollback');
}
if(!process.exitCode){
await db.exec(await readFile(resolve(root,'backend','fantasy_rate_limit.sql'),'utf8'));
for(const name of ['fantasy_quota_retention','fantasy_quota_maintenance_lock','fantasy_command_quotas','fantasy_command_quota_retention'])await db.exec(await readFile(resolve(root,'backend',name+'.sql'),'utf8'));
await db.exec(await readFile(resolve(root,'backend','fantasy_transactional_outbox.sql'),'utf8'));
const {createFantasyService}=await import(new URL('file:///'+resolve(root,'engine/fantasy-service.mjs').replaceAll('\\','/')));
const u='00000000-0000-4000-8000-000000000001',round='10000000-0000-4000-8000-000000000006';
const picks=Array.from({length:15},(_,i)=>({player_id:'10000000-0000-4000-8000-'+String(i+10).padStart(12,'0'),slot:i+1,captain:i===0}));
const handler=createFantasyService({auth:{getUser:async token=>({data:{user:token==='owner'?{id:u,is_anonymous:false}:null}})},db});
const call=(body,token='owner')=>handler(new Request('https://fixture.invalid/api/submitLineup',{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+token},body:JSON.stringify(body)}));
const payload={roundId:round,picks,eventKey:'service-replay'};
const before=Number((await db.query('select count(*) as n from public.fantasy_tournament_lineups')).rows[0].n);
await db.exec('set role service_role');
const a=await call(payload),b=await call(payload);if(a.status!==200||b.status!==200)throw Error('SERVICE_HTTP_STATUS');
if((await a.json()).data.id!==(await b.json()).data.id)throw Error('SERVICE_REPLAY');console.log('PASS service HTTP replay');
const c=await call({...payload,picks:picks.map((p,i)=>({...p,captain:i===1}))});if(c.status!==409||(await c.json()).code!=='IDEMPOTENCY_CONFLICT')throw Error('SERVICE_CONFLICT');console.log('PASS service HTTP conflict');
if((await call({roundId:round,picks})).status!==400)throw Error('SERVICE_KEY');console.log('PASS service missing key');
if((await call(payload,'invalid')).status!==401)throw Error('SERVICE_AUTH');console.log('PASS service invalid identity');
await db.exec('reset role');
if(Number((await db.query('select count(*) as n from public.fantasy_tournament_lineups')).rows[0].n)!==before+1)throw Error('SERVICE_DUPLICATE');console.log('PASS service single revision');
const events=(await db.query("select event_type,payload from public.platform_events")).rows;
if(events.length!==1||events[0].event_type!=='fantasy.lineup.submitted'||events[0].payload.requestKey!=='service-replay')throw Error('OUTBOX_EVENT');
console.log('PASS outbox exactly one event across replay and conflict');
if(Number((await db.query("select count(*) as n from public.platform_event_deliveries where consumer='fantasy_projection' and status='pending'")).rows[0].n)!==1)throw Error('OUTBOX_DELIVERY');
console.log('PASS outbox pending delivery');
await db.exec("create function public.reject_fixture_event() returns trigger language plpgsql as $fixture$begin raise exception 'FIXTURE_OUTBOX_FAILURE';end;$fixture$;create trigger reject_fixture_event before insert on public.platform_events for each row execute function public.reject_fixture_event()");
await db.exec('set role service_role');
const failed=await call({...payload,eventKey:'outbox-failure'});if(failed.status!==500)throw Error('OUTBOX_FAILURE_STATUS');
await db.exec('reset role');
if(Number((await db.query('select count(*) as n from public.fantasy_tournament_lineups')).rows[0].n)!==before+1)throw Error('OUTBOX_ROLLBACK');
if(Number((await db.query("select count(*) as n from fantasy_private.request_receipts where request_key='outbox-failure'")).rows[0].n)!==0)throw Error('OUTBOX_RECEIPT_ROLLBACK');
console.log('PASS outbox failure rolls back lineup and receipt');
await db.exec('drop trigger reject_fixture_event on public.platform_events;drop function public.reject_fixture_event()');
}
if(!process.exitCode){
await db.exec('truncate fantasy_private.command_quota,fantasy_private.command_specific_quota');
const u='00000000-0000-4000-8000-000000000001',v='00000000-0000-4000-8000-000000000099';
await db.exec('set role service_role');
const consume=async(id,cmd)=>(await db.query('select fantasy_private.consume_command_quota($1,$2) as allowed',[id,cmd])).rows[0].allowed;
for(const [cmd,n] of [['purchase',20],['submitLineup',10],['activateCard',27]]){
for(let i=0;i<n;i++)if(!await consume(u,cmd))throw Error('QUOTA_PREMATURE '+cmd);
console.log('PASS command allowance '+cmd);
if(cmd!=='activateCard'){if(await consume(u,cmd))throw Error('COMMAND_LIMIT');console.log('PASS command limit '+cmd);}
}
if(!await consume(u,'activateCard')||await consume(u,'activateCard'))throw Error('GLOBAL_LIMIT');console.log('PASS global limit');
if(!await consume(v,'purchase'))throw Error('ISOLATION');console.log('PASS user isolation');
await db.exec('reset role');
await db.query("insert into fantasy_private.command_quota(user_id,bucket,hits) values($1,1,1)",[u]);
await db.query("insert into fantasy_private.command_specific_quota(user_id,command,bucket,hits) values($1,'purchase',1,1)",[u]);
await db.exec('set role service_role');
const prune=async n=>(await db.query('select fantasy_private.prune_command_quota_locked($1) as n',[n])).rows[0].n;
if(await prune(2)!==2||await prune(2)!==0)throw Error('RETENTION');console.log('PASS combined retention');
await db.exec('reset role');
if(Number((await db.query('select count(*) as n from fantasy_private.command_specific_quota')).rows[0].n)!==4)throw Error('ACTIVE_LOSS');console.log('PASS active quotas preserved');
await db.exec('set role service_role');
for(let i=0;i<30;i++)if(!await consume(v,'activateCard'))throw Error('CARD_QUOTA_PREMATURE');
if(await consume(v,'activateCard'))throw Error('CARD_QUOTA_EXCEEDED');console.log('PASS autonomous card quota');
try{await db.query('select fantasy_private.consume_command_quota($1)',[v]);throw Error('LEGACY_ALLOWED');}catch(e){if(e.code!=='42501')throw e;}console.log('PASS legacy quota bypass denied');
try{await db.query('update fantasy_private.command_quota set hits=1');throw Error('WRITE_ALLOWED');}catch(e){if(e.code!=='42501')throw e;}console.log('PASS direct quota mutation denied');
await db.exec('reset role');
}
if(!process.exitCode){
for(const name of ['platform_event_claim','platform_event_ack'])await db.exec(await readFile(resolve(root,'backend',name+'.sql'),'utf8'));
const claim=async()=>(await db.query("select * from fantasy_private.claim_events('fantasy_projection',1,30)")).rows;
const finish=async(e,ok)=>(await db.query("select fantasy_private.finish_event($1,'fantasy_projection',$2,$3,$4) as status",[e.event_id,e.lease_token,ok,ok?null:'FIXTURE_FAILURE'])).rows[0].status;
const check=(v,label)=>{if(!v)throw Error(label);console.log('PASS '+label)};
await db.exec('set role service_role');
const [a]=await claim();check(a?.attempts===1,'event claim');check((await claim()).length===0,'exclusive lease');
try{await finish({...a,lease_token:'00000000-0000-4000-8000-000000000099'},true);throw Error('TOKEN_ACCEPTED')}catch(e){if(e.message!=='EVENT_LEASE_LOST')throw e;}console.log('PASS wrong token denied');
check(await finish(a,false)==='failed','retry scheduled');check((await claim()).length===0,'backoff enforced');
try{await db.exec("update public.platform_event_deliveries set status='completed'");throw Error('WRITE_ALLOWED')}catch(e){if(e.code!=='42501')throw e;}console.log('PASS direct delivery write denied');
await db.exec('reset role');
await db.exec("update public.platform_event_deliveries set next_attempt_at=clock_timestamp()-interval '1 second'");
await db.exec('set role service_role');
const [b]=await claim();check(b.attempts===2&&b.lease_token!==a.lease_token,'retry rotates token');
await db.exec('reset role');
await db.exec("update public.platform_event_deliveries set lease_until=clock_timestamp()-interval '1 second'");
await db.exec('set role service_role');
try{await finish(b,true);throw Error('EXPIRED_ACCEPTED')}catch(e){if(e.message!=='EVENT_LEASE_LOST')throw e;}console.log('PASS expired lease denied');
const [c]=await claim();check(c.attempts===3,'expired lease recovered');check(await finish(c,true)==='completed','delivery completed');check((await claim()).length===0,'completed not reclaimed');
await db.exec('reset role');
await db.exec("update public.platform_event_deliveries set status='pending',attempts=4,next_attempt_at=clock_timestamp()");
await db.exec('set role service_role');
const [d]=await claim();check(d.attempts===5&&await finish(d,false)==='dead_letter','dead letter after fifth failure');check((await claim()).length===0,'dead letter not reclaimed');
await db.exec('reset role');
}
if(!process.exitCode){
await db.exec(await readFile(resolve(root,'backend','platform_event_projection.sql'),'utf8'));
await db.exec("update public.platform_event_deliveries set status='pending',attempts=0,next_attempt_at=clock_timestamp()");
const {createFantasyProjectionWorker}=await import(new URL('file:///'+resolve(root,'engine/fantasy-projection-worker.mjs').replaceAll('\\','/')));
await db.exec('set role service_role');
const worker=createFantasyProjectionWorker({db});
const result=await worker.run();if(result.completed!==1||result.unconfirmed!==0)throw Error('PROJECTION_WORKER');console.log('PASS atomic projection worker');
if((await worker.run()).completed!==0)throw Error('REPLAY');console.log('PASS completed projection not replayed');
try{await db.exec('select * from fantasy_private.fantasy_activity_projection');throw Error('DIRECT_ACCESS')}catch(e){if(e.code!=='42501')throw e;}console.log('PASS projection direct access denied');
await db.exec('reset role');
if(Number((await db.query('select count(*) as n from fantasy_private.fantasy_activity_projection')).rows[0].n)!==1)throw Error('PROJECTION_COUNT');console.log('PASS single persisted projection');
await db.exec("update public.platform_event_deliveries set status='pending',attempts=0,next_attempt_at=clock_timestamp()");
await db.exec('set role service_role');
if((await worker.run()).completed!==1)throw Error('REDELIVERY');await db.exec('reset role');
if(Number((await db.query('select count(*) as n from fantasy_private.fantasy_activity_projection')).rows[0].n)!==1)throw Error('DUPLICATE_PROJECTION');console.log('PASS redelivery deduplicated');
}
if(!process.exitCode){
await db.exec(await readFile(resolve(root,'backend','platform_event_health.sql'),'utf8'));
await db.exec('set role service_role');
const health=async()=>(await db.query('select * from fantasy_private.event_health()')).rows;
let h=await health();if(h.length!==1||h[0].delivery_status!=='completed'||Number(h[0].total)!==1)throw Error('HEALTH_COMPLETED');console.log('PASS health completed count');
await db.exec('reset role');
await db.exec("update public.platform_event_deliveries set status='pending',attempts=0,next_attempt_at=clock_timestamp()-interval '1 second'");
await db.exec('set role service_role');
h=await health();if(h[0].delivery_status!=='pending'||!h[0].oldest_due_at)throw Error('HEALTH_PENDING');console.log('PASS health pending timestamp');
await db.query("select * from fantasy_private.claim_events('fantasy_projection',1,30)");
await db.exec('reset role');
await db.exec("update public.platform_event_deliveries set lease_until=clock_timestamp()-interval '1 second'");
await db.exec('set role service_role');
h=await health();if(h[0].delivery_status!=='processing'||Number(h[0].expired_leases)!==1)throw Error('HEALTH_EXPIRED');console.log('PASS health expired lease');
await db.exec('reset role');
await db.exec('set role authenticated');
try{await health();throw Error('HEALTH_ACCESS')}catch(e){if(e.code!=='42501')throw e;}console.log('PASS health authenticated denied');
await db.exec('reset role');
}
if(!process.exitCode){
await db.exec(await readFile(resolve(root,'backend','platform_notifications.sql'),'utf8'));
await db.exec("delete from fantasy_private.fantasy_activity_projection;update public.platform_event_deliveries set status='pending',attempts=0,lease_token=null,lease_until=null,next_attempt_at=clock_timestamp()");
const {createFantasyProjectionWorker}=await import(new URL('file:///'+resolve(root,'engine/fantasy-projection-worker.mjs').replaceAll('\\','/')));
await db.exec('set role service_role');
if((await createFantasyProjectionWorker({db}).run()).completed!==1)throw Error('NOTIFICATION_PROJECTION');
await db.exec('reset role');
const n=(await db.query('select * from public.platform_notifications')).rows;
if(n.length!==1||n[0].message_code!=='LINEUP_SUBMITTED'||n[0].read_at!==null)throw Error('NOTIFICATION_CONTENT');console.log('PASS notification generated unread');
await db.exec("update public.platform_event_deliveries set status='pending',attempts=0,next_attempt_at=clock_timestamp()");
await db.exec('set role service_role');
if((await createFantasyProjectionWorker({db}).run()).completed!==1)throw Error('NOTIFICATION_REPLAY');
await db.exec('reset role');
if(Number((await db.query('select count(*) as n from public.platform_notifications')).rows[0].n)!==1)throw Error('NOTIFICATION_DUPLICATE');console.log('PASS notification deduplicated');
await db.exec("create or replace function auth.uid() returns uuid language sql stable as 'select nullif(current_setting(''request.jwt.claim.sub'',true),'''')::uuid'");
await db.exec('set role authenticated');
await db.query("select set_config('request.jwt.claim.sub',$1,false)",['00000000-0000-4000-8000-000000000099']);
if((await db.query('select * from public.platform_notifications')).rows.length!==0)throw Error('NOTIFICATION_LEAK');console.log('PASS outsider inbox isolated');
if((await db.query('select public.mark_platform_notification_read($1) as ok',[n[0].id])).rows[0].ok!==false)throw Error('OUTSIDER_MARK');console.log('PASS outsider mark denied');
await db.query("select set_config('request.jwt.claim.sub',$1,false)",[n[0].user_id]);
if((await db.query('select * from public.platform_notifications')).rows.length!==1)throw Error('OWNER_INBOX');console.log('PASS owner inbox');
if(!(await db.query('select public.mark_platform_notification_read($1) as ok',[n[0].id])).rows[0].ok)throw Error('OWNER_MARK');
const first=(await db.query('select read_at from public.platform_notifications')).rows[0].read_at;
await db.query('select public.mark_platform_notification_read($1)',[n[0].id]);
const second=(await db.query('select read_at from public.platform_notifications')).rows[0].read_at;
if(!first||String(first)!==String(second))throw Error('MARK_IDEMPOTENCY');console.log('PASS read timestamp idempotent');
try{await db.exec('update public.platform_notifications set read_at=null');throw Error('DIRECT_WRITE')}catch(e){if(e.code!=='42501')throw e;}console.log('PASS direct notification mutation denied');
await db.exec('reset role');
}
if(!process.exitCode){
await db.exec(await readFile(resolve(root,'backend','platform_notification_preferences.sql'),'utf8'));
const owner='00000000-0000-4000-8000-000000000001', outsider='00000000-0000-4000-8000-000000000099';
await db.exec('update public.platform_notifications set read_at=null');
await db.exec('set role authenticated');
const identity=async id=>db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);
const count=async()=>Number((await db.query('select public.notification_unread_count() as n')).rows[0].n);
await identity(outsider);if(await count()!==0)throw Error('COUNT_LEAK');console.log('PASS outsider unread count');
await identity(owner);if(await count()!==1)throw Error('OWNER_COUNT');console.log('PASS owner unread count');
await db.query('select public.set_notification_preferences(false,true)');
const p=(await db.query('select * from public.platform_notification_preferences')).rows;
if(p.length!==1||p[0].fantasy_enabled!==false||p[0].social_enabled!==true)throw Error('PREFERENCES');console.log('PASS preferences persisted');
await identity(outsider);if((await db.query('select * from public.platform_notification_preferences')).rows.length)throw Error('PREFERENCE_LEAK');console.log('PASS preferences isolated');
await identity(owner);
const mark=async()=>(await db.query('select public.mark_notifications_read(clock_timestamp()) as n')).rows[0].n;
if(await mark()!==1||await count()!==0||await mark()!==0)throw Error('BULK_READ');console.log('PASS bulk read idempotent');
try{await db.query("select public.mark_notifications_read(clock_timestamp()+interval '1 day')");throw Error('FUTURE_ALLOWED')}catch(e){if(e.message!=='INVALID_INPUT')throw e;}console.log('PASS future cutoff denied');
await db.exec('reset role');
await db.exec('delete from public.platform_notifications;delete from fantasy_private.fantasy_activity_projection;update public.platform_event_deliveries set status=\'pending\',attempts=0,next_attempt_at=clock_timestamp()');
const {createFantasyProjectionWorker}=await import(new URL('file:///'+resolve(root,'engine/fantasy-projection-worker.mjs').replaceAll('\\','/')));
await db.exec('set role service_role');if((await createFantasyProjectionWorker({db}).run()).completed!==1)throw Error('OPT_OUT_PROJECTION');await db.exec('reset role');
if(Number((await db.query('select count(*) as n from public.platform_notifications')).rows[0].n)!==0)throw Error('OPT_OUT');console.log('PASS fantasy opt out respected');
}
}finally{await db.close();}
