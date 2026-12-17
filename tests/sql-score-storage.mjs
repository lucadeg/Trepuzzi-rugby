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
`;
if(!source.includes(marker))throw Error('FIXTURE_MARKER');
await import('data:text/javascript;base64,'+Buffer.from(source.replace(marker,checks+marker).replace("from '@electric-sql/pglite'","from '"+import.meta.resolve('@electric-sql/pglite')+"'")).toString('base64'));
