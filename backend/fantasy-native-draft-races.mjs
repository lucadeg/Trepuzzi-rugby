import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {raceTransactions} from './fantasy-native-concurrency.mjs';

// Each invocation requires a fresh, configured two-team draft fixture.
// prepare must return league, team, user, player, version, nextPick, balance.
// For timeout race, deadline must already be expired.
export async function verifyDraftRace({connect,prepare,kind}){
 if(!['double-pick','pick-timeout'].includes(kind))throw Error('invalid race kind');
 const f=await prepare(kind);
 const pick=async c=>{
 const r=await c.query('select fantasy.draft_pick($1,$2,$3,$4,$5,$6,$7) as receipt',[f.user,f.league,f.team,f.player,f.version,randomUUID(),'a'.repeat(64)]);
 return r.rows[0].receipt;
 };
 const timeout=async c=>(await c.query('select fantasy.resolve_draft_timeout($1,$2) as receipt',[f.league,f.version])).rows[0].receipt;
 return raceTransactions({connect,first:pick,second:kind==='double-pick'?pick:timeout,verify:async(c,results)=>{
 assert.equal(results.filter(x=>x.committed).length,1);
 for(const x of results.filter(x=>!x.committed))assert.match(x.message,/version conflict|turn.*expired|deadline/i);
 const d=(await c.query('select version,next_pick from fantasy.draft_config where league_id=$1',[f.league])).rows[0];
 assert.equal(Number(d.version),Number(f.version)+1);
 assert.equal(Number(d.next_pick),Number(f.nextPick)+1);
 const picks=(await c.query('select team_id,player_id,price from fantasy.draft_picks where league_id=$1 and pick_number=$2',[f.league,f.nextPick])).rows;
 const skips=(await c.query('select team_id from fantasy.draft_skips where league_id=$1 and pick_number=$2',[f.league,f.nextPick])).rows;
 assert.equal(picks.length+skips.length,1);
 assert.equal((picks[0]??skips[0]).team_id,f.team);
 const ledger=(await c.query('select t.balance,l.budget,coalesce(sum(r.purchase_price),0) as spent from fantasy.teams t join fantasy.leagues l on l.id=t.league_id left join fantasy.roster r on r.team_id=t.id where t.id=$1 group by t.id,l.budget',[f.team])).rows[0];
 assert.equal(BigInt(ledger.balance)+BigInt(ledger.spent),BigInt(ledger.budget));
 assert.equal(BigInt(ledger.balance),BigInt(f.balance)-BigInt(picks[0]?.price??0));
 if(kind==='double-pick'){assert.equal(picks.length,1);assert.equal(picks[0].player_id,f.player);}
 }});
}
