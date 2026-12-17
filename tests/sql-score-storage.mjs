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
`;
if(!source.includes(marker))throw Error('FIXTURE_MARKER');
await import('data:text/javascript;base64,'+Buffer.from(source.replace(marker,checks+marker).replace("from '@electric-sql/pglite'","from '"+import.meta.resolve('@electric-sql/pglite')+"'")).toString('base64'));
