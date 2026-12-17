import {readFile} from 'node:fs/promises';
const source=await readFile(new URL('./sql-live-snapshot.mjs',import.meta.url),'utf8');
const marker="console.log('TOTAL '+n+'/'+n);";
const checks=`
await db.exec('reset role');await apply('fantasy_score_storage');pass('score storage migration');
const rule="insert into fantasy_private.scoring_rule_versions values ($1,$2::jsonb,now(),$3)";
const digest='a'.repeat(64);
const insert="insert into fantasy_private.round_score_snapshots(round_id,revision,rules_version,source_digest,results) values ($1,$2,$3,$4,$5::jsonb)";
await assert.rejects(()=>db.query(insert,[r,1,'unapproved',digest,'[]']),e=>e.code==='23503');pass('unapproved version denied');
await db.query(rule,['fixture-approved','[{"id":"try","points":5}]',u]);
await db.query(insert,[r,1,'fixture-approved',digest,'[]']);pass('approved fixture snapshot stored');
await assert.rejects(()=>db.query(insert,[r,2,'fixture-approved',digest,'[]']),e=>e.code==='23505');pass('duplicate source digest denied');
await assert.rejects(()=>db.query(insert,[r,0,'fixture-approved','b'.repeat(64),'[]']),e=>e.code==='23514');pass('invalid revision denied');
await assert.rejects(()=>db.query(insert,[r,2,'fixture-approved','bad','[]']),e=>e.code==='23514');pass('invalid digest denied');
await assert.rejects(()=>db.query(insert,[r,2,'fixture-approved','b'.repeat(64),'{}']),e=>e.code==='23514');pass('invalid result shape denied');
for(const role of ['anon','authenticated','service_role']){await db.exec('set role '+role);for(const table of ['scoring_rule_versions','round_score_snapshots']){await assert.rejects(()=>db.query('select * from fantasy_private.'+table),e=>e.code==='42501');await assert.rejects(()=>db.query('delete from fantasy_private.'+table),e=>e.code==='42501');}await db.exec('reset role');pass(role+' direct access denied');}
await apply('fantasy_score_input');pass('projection input migration');
const input=round=>db.query('select fantasy_private.round_projection_input($1) as data',[round]);
await db.exec('set role service_role');await assert.rejects(()=>input(r),/RULES_NOT_APPROVED/);await assert.rejects(()=>input(r2),/ROUND_NOT_ELIGIBLE/);pass('unapproved and unlocked rounds denied');
await db.exec('reset role');await db.query(rule,['test','[{"id":"tackle","points":0.5}]',u]);
await db.exec('set role service_role');const data=(await input(r)).rows[0].data;assert.equal(data.roundId,r);assert.equal(data.rulesVersion,'test');assert.equal(data.lineups.length,1);assert.equal(data.lineups[0].id,lineup);assert.equal(data.lineups[0].picks[0].playerId,p);assert.ok(data.events.length>50);assert.ok(data.events.every(e=>!('source_uri' in e)));pass('complete input and latest lineup');
await db.exec('reset role');for(const role of ['anon','authenticated']){await db.exec('set role '+role);await assert.rejects(()=>input(r),e=>e.code==='42501');await db.exec('reset role');pass(role+' projection input denied');}
await apply('fantasy_score_publish');pass('publish migration');
const publish=(i,digest,results)=>db.query('select fantasy_private.store_round_projection($1,$2::jsonb,$3,$4::jsonb)::text as revision',[r,JSON.stringify(i),digest,JSON.stringify(results)]);
const results=[{userId:u,lineupId:lineup,total:5,players:[]}];
await db.exec('set role service_role');
const first=(await publish(data,'c'.repeat(64),results)).rows[0].revision;assert.equal(first,'2');pass('snapshot revision increment');
assert.equal((await publish(data,'c'.repeat(64),results)).rows[0].revision,first);pass('idempotent replay');
await assert.rejects(()=>publish(data,'c'.repeat(64),[{...results[0],total:6}]),/PROJECTION_CONFLICT/);pass('conflicting replay denied');
await assert.rejects(()=>publish(data,'d'.repeat(64),[]),/INVALID_RESULTS/);pass('missing lineup denied');
await assert.rejects(()=>publish({...data,events:[]},'d'.repeat(64),results),/STALE_PROJECTION/);pass('stale input denied');
await db.exec('reset role');for(const role of ['anon','authenticated']){await db.exec('set role '+role);await assert.rejects(()=>publish(data,'d'.repeat(64),results),e=>e.code==='42501');await db.exec('reset role');pass(role+' publish denied');}

await apply('fantasy_score_dirty');pass('dirty queue migration');
const dirty=()=>db.query('select generation::text as generation from fantasy_private.score_dirty_rounds where round_id=$1',[r]);
const action="insert into public.sport_match_actions(match_id,player_id,source_event_key,revision,action_code,game_second,quantity,status,source_uri) values ($1,$2,'dirty-test',$3,'tackle',60,1,$4,'https://example.invalid')";
await db.query(action,[match,p,1,'verified']);assert.equal((await dirty()).rows[0].generation,'1');pass('new action marks round');
await db.query(action,[match,p,2,'void']);assert.equal((await dirty()).rows[0].generation,'2');pass('void revision increments generation');
await db.exec('begin');await db.query(action,[match,p,3,'verified']);await db.exec('rollback');assert.equal((await dirty()).rows[0].generation,'2');pass('rollback preserves generation');
for(const role of ['anon','authenticated','service_role']){await db.exec('set role '+role);await assert.rejects(()=>dirty(),e=>e.code==='42501');await db.exec('reset role');pass(role+' dirty queue direct access denied');}

await apply('fantasy_score_worker');pass('worker migration');
const pending=()=>db.query('select * from fantasy_private.pending_score_rounds(10)');
const ack=(g,d)=>db.query('select fantasy_private.ack_score_round($1,$2,$3) as ok',[r,g,d]);
await db.exec('set role service_role');assert.equal((await pending()).rows[0].generation,'2');pass('pending generation visible');
assert.equal((await ack(1,'c'.repeat(64))).rows[0].ok,false);pass('obsolete acknowledgement denied');
assert.equal((await ack(2,'f'.repeat(64))).rows[0].ok,false);pass('unknown snapshot denied');
await db.exec('reset role');const current=(await input(r)).rows[0].data;await db.exec('set role service_role');await publish(current,'e'.repeat(64),results);
assert.equal((await ack(2,'e'.repeat(64))).rows[0].ok,true);assert.equal((await pending()).rows.length,0);pass('current generation acknowledged');
await db.exec('reset role');await db.query(action,[match,p,3,'verified']);await db.exec('set role service_role');assert.equal((await pending()).rows[0].generation,'3');pass('new event reopens acknowledged round');
await db.exec('reset role');await db.exec('set role authenticated');await assert.rejects(()=>pending(),e=>e.code==='42501');await assert.rejects(()=>ack(3,'e'.repeat(64)),e=>e.code==='42501');await db.exec('reset role');pass('client worker access denied');

await apply('fantasy_score_leases');await apply('fantasy_score_lease_fence');pass('lease migrations');
const claim=()=>db.query('select * from fantasy_private.claim_score_rounds(1,60)');
const store=(c,i,d)=>db.query('select fantasy_private.store_claimed_projection($1,$2,$3,$4::jsonb,$5,$6::jsonb)::text as revision',[c.round_id,c.generation,c.token,JSON.stringify(i),d,JSON.stringify(results)]);
const finish=(c,d)=>db.query('select fantasy_private.finish_score_claim($1,$2,$3,$4) as ok',[c.round_id,c.generation,c.token,d]);
const latest=(await input(r)).rows[0].data;
await db.exec('set role service_role');const c=(await claim()).rows[0];assert.equal(c.round_id,r);assert.equal((await claim()).rows.length,0);pass('exclusive claim');
await assert.rejects(()=>store({...c,token:'00000000-0000-4000-8000-000000000099'},latest,'f'.repeat(64)),/INVALID_SCORE_LEASE/);pass('wrong token denied');
await assert.rejects(()=>publish(latest,'f'.repeat(64),results),e=>e.code==='42501');pass('unfenced write denied');
await db.exec('reset role');await db.query("update fantasy_private.score_dirty_rounds set lease_until=clock_timestamp()-interval '1 second' where round_id=$1",[r]);
await db.exec('set role service_role');await assert.rejects(()=>store(c,latest,'f'.repeat(64)),/INVALID_SCORE_LEASE/);pass('expired lease denied');
const c2=(await claim()).rows[0];assert.notEqual(c2.token,c.token);assert.equal((await finish(c,null)).rows[0].ok,false);pass('reclaimed lease fenced');
await store(c2,latest,'f'.repeat(64));assert.equal((await finish(c2,'f'.repeat(64))).rows[0].ok,true);pass('leased publication acknowledged');
await db.exec('reset role');

await apply('fantasy_round_ranking');await apply('fantasy_tournament_ranking');pass('ranking migrations');
const ranking=()=>db.query('select public.fantasy_round_ranking($1,0) as data',[r]);
const tournamentRanking=()=>db.query('select public.fantasy_tournament_ranking($1,0) as data',[t]);
await db.exec('set role authenticated');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[u]);
const rr=(await ranking()).rows[0].data;assert.equal(rr.status,'provisional');assert.equal(rr.rows[0].points,5);assert.equal(rr.rows[0].is_self,true);assert.equal(rr.rows[0].rank,1);pass('member round ranking');
const tr=(await tournamentRanking()).rows[0].data;assert.equal(tr.rows[0].points,5);assert.equal(tr.rows[0].is_self,true);assert.equal(tr.rounds_scored,1);pass('member cumulative ranking');
assert.equal((await db.query('select public.fantasy_round_ranking($1,25) as data',[r])).rows[0].data.rows.length,0);pass('ranking pagination');
await assert.rejects(()=>db.query('select public.fantasy_round_ranking($1,-1)',[r]),e=>e.code==='22023');pass('invalid offset denied');
await db.query("select set_config('request.jwt.claim.sub',$1,false)",['00000000-0000-4000-8000-000000000099']);await assert.rejects(()=>ranking(),e=>e.code==='42501');await assert.rejects(()=>tournamentRanking(),e=>e.code==='42501');pass('foreign ranking denied');
await db.exec('reset role');await db.exec('set role anon');await assert.rejects(()=>ranking(),e=>e.code==='42501');await db.exec('reset role');pass('anonymous ranking denied');
await db.query(action,[match,p,4,'verified']);await db.exec('set role authenticated');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[u]);assert.equal((await ranking()).rows[0].data.status,'stale');assert.equal((await tournamentRanking()).rows[0].data.status,'unavailable');await db.exec('reset role');pass('dirty snapshot excluded from cumulative ranking');

await apply('fantasy_score_history');pass('history migration');
const history=(offset=0)=>db.query('select public.fantasy_score_history($1,$2) as data',[r,offset]);
await db.exec('set role authenticated');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[u]);
const hist=(await history()).rows[0].data;assert.equal(hist.round_id,r);assert.ok(hist.rows.length>=3);assert.ok(BigInt(hist.rows[0].revision)>BigInt(hist.rows[1].revision));pass('own revisions descending');
assert.equal(hist.rows[0].points,5);assert.equal(hist.rows[0].lineup_id,lineup);assert.equal(hist.rows[0].rules_version,'test');assert.ok(hist.rows[0].calculated_at);assert.ok(!('userId' in hist.rows[0]));pass('history metadata and privacy');
assert.equal((await history(1)).rows[0].data.rows[0].revision,hist.rows[1].revision);pass('history pagination');
await assert.rejects(()=>history(-1),e=>e.code==='22023');pass('invalid history offset denied');
await db.query("select set_config('request.jwt.claim.sub',$1,false)",['00000000-0000-4000-8000-000000000099']);await assert.rejects(()=>history(),e=>e.code==='42501');pass('foreign history denied');
await db.exec('reset role');await db.exec('set role anon');await assert.rejects(()=>history(),e=>e.code==='42501');await db.exec('reset role');pass('anonymous history denied');

`;
if(!source.includes(marker))throw Error('FIXTURE_MARKER');
await import('data:text/javascript;base64,'+Buffer.from(source.replace(marker,checks+marker).replace("from '@electric-sql/pglite'","from '"+import.meta.resolve('@electric-sql/pglite')+"'")).toString('base64'));
