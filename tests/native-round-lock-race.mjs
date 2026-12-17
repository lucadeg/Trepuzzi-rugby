import EmbeddedPostgres from 'embedded-postgres';
import {randomUUID} from 'node:crypto';
import net from 'node:net';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
const root=process.argv[2];if(!root)throw Error('REPO_REQUIRED');
const port=await new Promise((ok,fail)=>{const s=net.createServer();s.on('error',fail);s.listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>ok(p))})});
const pg=new EmbeddedPostgres({databaseDir:'./native-card-'+randomUUID(),user:'postgres',password:randomUUID(),port,persistent:false,autoRehydrateSymlinks:true,initdbFlags:['--encoding=UTF8'],postgresFlags:['-h','127.0.0.1'],authMethod:'scram-sha-256'});
await pg.initialise();await pg.start();
const db=pg.getPgClient(),other=pg.getPgClient();
db.exec=s=>db.query(s);
const files=['platform_events','platform_multiclub','platform_social','fantasy_tournaments','fantasy_live_cards','platform_match_registry','fantasy_market_atomic','fantasy_tournament_lineups','fantasy_lineup_atomic','fantasy_card_atomic','fantasy_authoritative_clock','fantasy_clock_ingestion','fantasy_card_consumption_fence','fantasy_clock_lock_order','fantasy_card_round_lock_order'];
try{
await Promise.all([db.connect(),other.connect()]);
await Promise.all([db.query("set statement_timeout='10s'"),other.query("set statement_timeout='10s'")]);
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
const u='00000000-0000-4000-8000-000000000001',t='00000000-0000-4000-8000-000000000002',player='10000000-0000-4000-8000-000000000011';
const l=(await db.query('select id from public.fantasy_tournament_lineups order by revision desc limit 1')).rows[0].id;
const card=(await db.query("insert into public.fantasy_card_inventory(tournament_id,user_id,card_id) values($1,$2,'fixture-card') returning id",[t,u])).rows[0].id;
const activate=(c,k)=>c.query('select fantasy_private.activate_tournament_card($1,$2,$3,$4,61,$5)',[card,l,player,u,k]);
const results=await Promise.allSettled([activate(db,'race-card-a'),activate(other,'race-card-b')]);
if(results.filter(x=>x.status==='fulfilled').length!==1||!results.some(x=>x.status==='rejected'&&x.reason.message.includes('CARD_ALREADY_USED')))throw Error('CARD_RACE_FAIL');
const count=await db.query('select (select count(*) from public.fantasy_card_consumptions where inventory_id=$1) as consumed,(select count(*) from public.fantasy_tournament_card_activations where inventory_id=$1) as activated',[card]);
if(Number(count.rows[0].consumed)!==1||Number(count.rows[0].activated)!==1)throw Error('CARD_READBACK_FAIL');
console.log('PASS concurrent card consumption and activation readback');
const round='10000000-0000-4000-8000-000000000006';
await db.query("update public.fantasy_tournament_rounds set locks_at=now()+interval '1 hour' where id=$1",[round]);
const picks=Array.from({length:15},(_,i)=>({player_id:'10000000-0000-4000-8000-'+String(i+10).padStart(12,'0'),slot:i+1,captain:i===0}));
const submit=(c,p)=>c.query('select fantasy_private.submit_lineup($1,$2,$3::jsonb) as id',[round,u,JSON.stringify(p)]);
const revisions=await Promise.all([submit(db,picks),submit(other,picks.map((p,i)=>({...p,captain:i===1})))]);
if(revisions[0].rows[0].id===revisions[1].rows[0].id)throw Error('LINEUP_ID_COLLISION');
const persisted=await db.query('select revision from public.fantasy_tournament_lineups where round_id=$1 and user_id=$2 order by revision',[round,u]);
if(persisted.rows.map(x=>x.revision).join(',')!=='1,2,3,4')throw Error('LINEUP_REVISION_RACE');
console.log('PASS concurrent lineup revisions 1,2,3,4');
const match='10000000-0000-4000-8000-000000000005';
await db.query("update public.fantasy_tournament_rounds set locks_at=now()-interval '1 second' where id=$1",[round]);
const latest=(await db.query('select id from public.fantasy_tournament_lineups order by revision desc limit 1')).rows[0].id;
const fresh=(await db.query("insert into public.fantasy_card_inventory(tournament_id,user_id,card_id) values($1,$2,'fixture-card') returning id",[t,u])).rows[0].id;
await db.query('begin');
await db.query("select fantasy_private.ingest_match_clock($1,62,3,'race-clock',clock_timestamp(),true)",[match]);
const pending=other.query("select fantasy_private.activate_card_from_clock($1,$2,$3,$4,'race-clock-card')",[fresh,latest,player,u]).then(x=>({ok:true,x}),e=>({ok:false,e}));
await new Promise(r=>setTimeout(r,200));
await db.query('commit');
const outcome=await pending;if(!outcome.ok)throw outcome.e;
const actual=await db.query('select starts_game_second from public.fantasy_tournament_card_activations where inventory_id=$1',[fresh]);
if(actual.rows.length!==1||actual.rows[0].starts_game_second!==62)throw Error('CLOCK_RACE_READBACK_FAIL');
console.log('PASS concurrent clock update and activation uses committed second 62');
const staleCard=(await db.query("insert into public.fantasy_card_inventory(tournament_id,user_id,card_id) values($1,$2,'fixture-card') returning id",[t,u])).rows[0].id;
const player2='10000000-0000-4000-8000-000000000012';
await db.query("select fantasy_private.ingest_match_clock($1,63,4,'stale-race-clock',clock_timestamp(),true)",[match]);
await db.query('begin');
await db.query('select 1 from public.fantasy_tournament_members where tournament_id=$1 and user_id=$2 for update',[t,u]);
const delayed=other.query("select fantasy_private.activate_card_from_clock($1,$2,$3,$4,'stale-race-card')",[staleCard,latest,player2,u]).then(x=>({ok:true,x}),e=>({ok:false,e}));
await new Promise(r=>setTimeout(r,5500));
await db.query('commit');
const rejected=await delayed;if(rejected.ok||!rejected.e.message.includes('CLOCK_STALE'))throw Error('STALE_RACE_FAIL');
const rollback=await db.query('select (select count(*) from public.fantasy_card_consumptions where inventory_id=$1) as consumed,(select count(*) from public.fantasy_tournament_card_activations where inventory_id=$1) as activated',[staleCard]);
if(Number(rollback.rows[0].consumed)!==0||Number(rollback.rows[0].activated)!==0)throw Error('STALE_ROLLBACK_FAIL');
console.log('PASS stale clock after lock wait rolls back activation and consumption');
const legacyMatch=(await db.query("insert into public.matches(opponent,report_date,category,season,source) values('Fixture',current_date,'Senior','fixture','fixture-cross') returning id")).rows[0].id;
const legacyRound=(await db.query("insert into public.fantasy_rounds(match_id,locks_at) values($1,now()) returning id",[legacyMatch])).rows[0].id;
const athlete=(await db.query("insert into public.athletes(display_name) values('Fixture athlete') returning id")).rows[0].id;
const lp=(await db.query("insert into public.fantasy_eligible_players(athlete_id,display_name,credit_cost) values($1,'Fixture athlete',1) returning id",[athlete])).rows[0].id;
const entry=(await db.query("insert into public.fantasy_entries(round_id,user_id) values($1,$2) returning id",[legacyRound,u])).rows[0].id;
await db.query("insert into public.fantasy_picks(entry_id,player_id,slot) values($1,$2,1)",[entry,lp]);
const cross=(await db.query("insert into public.fantasy_card_inventory(tournament_id,user_id,card_id) values($1,$2,'fixture-card') returning id",[t,u])).rows[0].id;
const legacy=(c,k)=>c.query("insert into public.fantasy_card_activations(inventory_id,entry_id,player_id,starts_game_second,ends_game_second,event_key) values($1,$2,$3,63,963,$4)",[cross,entry,lp,k]);
const modern=(c,k)=>c.query("select fantasy_private.activate_tournament_card($1,$2,$3,$4,63,$5)",[cross,latest,player2,u,k]);
const race=await Promise.allSettled([legacy(db,'cross-legacy'),modern(other,'cross-modern')]);
if(race.filter(x=>x.status==='fulfilled').length!==1||!race.some(x=>x.status==='rejected'&&x.reason.message.includes('CARD_ALREADY_USED')))throw Error('CROSS_MODEL_RACE_FAIL '+JSON.stringify(race));
const crossRead=(await db.query('select (select count(*) from public.fantasy_card_consumptions where inventory_id=$1) as consumed,(select count(*) from public.fantasy_card_activations where inventory_id=$1)+(select count(*) from public.fantasy_tournament_card_activations where inventory_id=$1) as activated',[cross])).rows[0];
if(Number(crossRead.consumed)!==1||Number(crossRead.activated)!==1)throw Error('CROSS_MODEL_READBACK_FAIL');
console.log('PASS concurrent legacy and tournament card consumption fence');
const stressCard=(await db.query("insert into public.fantasy_card_inventory(tournament_id,user_id,card_id) values($1,$2,'fixture-card') returning id",[t,u])).rows[0].id;
await db.query('begin');
await db.query('select 1 from public.fantasy_tournament_rounds where id=$1 for update',[round]);
const waiting=other.query("select fantasy_private.activate_tournament_card($1,$2,$3,$4,64,'round-lock-race')",[stressCard,latest,'10000000-0000-4000-8000-000000000013',u]).then(x=>({ok:true,x}),e=>({ok:false,e}));
await new Promise(r=>setTimeout(r,200));
await db.query('select 1 from public.fantasy_tournament_members where tournament_id=$1 and user_id=$2 for update',[t,u]);
await db.query('commit');
const settled=await waiting;if(!settled.ok)throw settled.e;
const check=await db.query('select count(*) as n from public.fantasy_card_consumptions where inventory_id=$1',[stressCard]);
if(Number(check.rows[0].n)!==1)throw Error('ROUND_LOCK_READBACK_FAIL');
console.log('PASS round-before-member lock contention');
}
}finally{await Promise.allSettled([db.end(),other.end()]);await pg.stop();}
