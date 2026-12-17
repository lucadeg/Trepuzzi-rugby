import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {raceTransactions} from './fantasy-native-concurrency.mjs';
const hash='a'.repeat(64);
// Fresh disposable fixtures supplied by prepare; connections must have privileges
// for the operations under test. Closed-round fixture includes expected scores.
export async function verifyLeagueRace({connect,prepare,kind}){
 if(!['lineup-scoring','join-configure'].includes(kind))throw Error('invalid race kind');
 const f=await prepare(kind);
 const query=async(c,sql,args)=>(await c.query(sql,args)).rows[0].receipt;
 if(kind==='lineup-scoring'){
 return raceTransactions({connect,
 first:c=>query(c,'select fantasy.save_lineup($1,$2,$3,$4::uuid[],$5::uuid[],$6,$7,$8,$9) as receipt',[f.user,f.team,f.round,f.starters,f.reserves,f.captain,f.version,randomUUID(),hash]),
 second:c=>query(c,'select fantasy.recalculate_round($1) as receipt',[f.round]),
 verify:async(c,[lineup,scoring])=>{
 assert.equal(lineup.committed,false);assert.match(lineup.message,/round unavailable or locked/);
 assert.equal(scoring.committed,true);
 const team=(await c.query('select version from fantasy.teams where id=$1',[f.team])).rows[0];
 assert.equal(BigInt(team.version),BigInt(f.version));
 const rows=(await c.query('select team_id,points::text from fantasy.team_scores where round_id=$1 order by team_id',[f.round])).rows;
 assert.deepEqual(rows,f.expectedScores);
 }});
 }
 // Draft configuration races enrollment at the same league version.
 return raceTransactions({connect,
 first:c=>query(c,'select fantasy.join_league($1,$2,$3,$4,$5,$6) as receipt',[f.joiner,f.league,'QA Late Team',f.version,randomUUID(),hash]),
 second:c=>query(c,'select fantasy.configure_draft($1,$2,$3::uuid[],$4,$5,$6,$7,$8) as receipt',[f.owner,f.league,f.teams,f.rounds,60,f.version,randomUUID(),hash]),
 verify:async(c,[join,config])=>{
 assert.equal(Number(join.committed)+Number(config.committed),1);
 const rejected=join.committed?config:join;
 assert.match(rejected.message,/version conflict|registration closed|already configured/i);
 const teams=(await c.query('select id from fantasy.teams where league_id=$1 order by id',[f.league])).rows.map(x=>x.id);
 const seeds=(await c.query('select team_id from fantasy.draft_teams where league_id=$1 order by team_id',[f.league])).rows.map(x=>x.team_id);
 const league=(await c.query('select version from fantasy.leagues where id=$1',[f.league])).rows[0];
 assert.equal(BigInt(league.version),BigInt(f.version)+1n);
 if(config.committed){assert.deepEqual(teams,[...f.teams].sort());assert.deepEqual(seeds,teams);}
 else{assert.equal(teams.length,f.teams.length+1);assert.equal(seeds.length,0);assert.ok(f.teams.every(id=>teams.includes(id)));}
 }});
}
