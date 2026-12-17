import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {raceTransactions} from './fantasy-native-concurrency.mjs';
const hash='a'.repeat(64);
export async function verifySocialMarketRace({connect,prepare,kind}){
 if(!['social-block','market-lineup'].includes(kind))throw Error('invalid race kind');
 const f=await prepare(kind);
 const call=async(c,sql,args)=>(await c.query(sql,args)).rows[0].receipt;
 if(kind==='social-block'){
 // Fresh profiles, no blocks, reciprocal follows, known versions.
 const block=(c,u,v,version)=>call(c,'select fantasy.social_mutate($1,$2,$3,$4,$5,$6,$7) as receipt',[u,v,'block',null,version,randomUUID(),hash]);
 return raceTransactions({connect,first:c=>block(c,f.a,f.b,f.versionA),second:c=>block(c,f.b,f.a,f.versionB),verify:async(c,results)=>{
 assert.equal(results.filter(x=>x.committed).length,1);
 assert.match(results.find(x=>!x.committed).message,/version conflict/);
 const args=[f.a,f.b];
 const predicate=' where (actor_id=$1 and target_id=$2) or (actor_id=$2 and target_id=$1)';
 const blocks=(await c.query('select actor_id,target_id from fantasy.blocks'+predicate,args)).rows;
 assert.deepEqual(blocks,[results[0].committed?{actor_id:f.a,target_id:f.b}:{actor_id:f.b,target_id:f.a}]);
 assert.equal((await c.query('select actor_id from fantasy.follows'+predicate,args)).rows.length,0);
 const profiles=(await c.query('select user_id,social_version from fantasy.profiles where user_id in ($1,$2)',args)).rows;
 assert.equal(profiles.length,2);
 for(const p of profiles)assert.equal(BigInt(p.social_version),BigInt(p.user_id===f.a?f.versionA:f.versionB)+1n);
 }});
 }
 // Open round, owned unassigned player, valid lineup including that player.
 assert.ok(f.starters.includes(f.player)||f.reserves.includes(f.player));
 return raceTransactions({connect,
 first:c=>call(c,'select fantasy.market_mutate($1,$2,$3,$4,$5,$6,$7) as receipt',[f.user,f.team,f.player,'sell',f.version,randomUUID(),hash]),
 second:c=>call(c,'select fantasy.save_lineup($1,$2,$3,$4::uuid[],$5::uuid[],$6,$7,$8,$9) as receipt',[f.user,f.team,f.round,f.starters,f.reserves,f.captain,f.version,randomUUID(),hash]),
 verify:async(c,[sale,lineup])=>{
 assert.equal(Number(sale.committed)+Number(lineup.committed),1);
 assert.match((sale.committed?lineup:sale).message,/version conflict/);
 const team=(await c.query('select balance,version from fantasy.teams where id=$1',[f.team])).rows[0];
 assert.equal(BigInt(team.version),BigInt(f.version)+1n);
 assert.equal(BigInt(team.balance),BigInt(f.balance)+(sale.committed?BigInt(f.price):0n));
 const roster=(await c.query('select player_id from fantasy.roster where team_id=$1 and player_id=$2',[f.team,f.player])).rows;
 assert.equal(roster.length,sale.committed?0:1);
 const members=(await c.query('select m.player_id from fantasy.lineup_members m join fantasy.lineups l on l.id=m.lineup_id where l.team_id=$1 and l.round_id=$2',[f.team,f.round])).rows.map(x=>x.player_id).sort();
 assert.deepEqual(members,lineup.committed?[...f.starters,...f.reserves].sort():[]);
 const ledger=(await c.query('select l.budget,coalesce(sum(r.purchase_price),0) as spent from fantasy.teams t join fantasy.leagues l on l.id=t.league_id left join fantasy.roster r on r.team_id=t.id where t.id=$1 group by l.budget',[f.team])).rows[0];
 assert.equal(BigInt(team.balance)+BigInt(ledger.spent),BigInt(ledger.budget));
 }});
}
