import test from 'node:test';import assert from 'node:assert/strict';import {reconcileSportsEvents} from './event-bridge.mjs';
const baseline={matchClock:{start:0,end:1000},eventIds:[],ledger:[],cards:{},effects:[],rosters:{a:{active:['x']}},targets:{x:{ownerId:'a',kind:'player',providerPlayerId:'p1',teamId:'t'},t:{ownerId:'a',kind:'team'}}};
const e={id:'e',playerId:'p1',kind:'tackle',timestamp:100,quantity:1};
const run=(rows,commands=[])=>reconcileSportsEvents({baseline,commands,repository:{events:()=>rows},provider:'p',matchId:'m',asOf:500});
test('canonical corrections replace points and retractions remove points',()=>{const a=run([e]),b=run([{...e,quantity:2}]),c=run([]);assert.equal(b.state.ledger[0].total,2*a.state.ledger[0].total);assert.equal(c.state.ledger.length,0);assert.equal(run([e]).digest,a.digest);assert.equal(b.state.eventIds.length,1);assert.equal(baseline.ledger.length,0)});
test('rejects events outside match and untrusted event commands',()=>{assert.throws(()=>run([{...e,timestamp:1000}]),/EVENT_OUTSIDE_MATCH/);assert.throws(()=>run([],[{kind:'event',timestamp:100}]),/INVALID_BRIDGE_CONTEXT/)});
