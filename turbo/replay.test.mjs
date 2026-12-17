import test from 'node:test';import assert from 'node:assert/strict';import {canonicalEvents,replayEvents} from './replay.mjs';
const e=(id,timestamp)=>({id,timestamp,playerId:'p',type:'turnover',quantity:1});
const baseline=()=>({cards:{c:{ownerId:'a',status:'armed',targetId:'x',eventType:'turnover',points:8,armedAt:0,expiresAt:60000}},targets:{x:{ownerId:'a',kind:'player',providerPlayerId:'p',teamId:'t'},t:{ownerId:'a',kind:'team'}},rosters:{a:{active:['x']}},effects:[],eventIds:[],ledger:[]});
test('canonical sort and duplicate collapse',()=>assert.deepEqual(canonicalEvents([e('b',2),e('c',1),e('a',1),e('b',2)]).map(x=>x.id),['a','c','b']));
test('conflicting duplicate rejected',()=>assert.throws(()=>canonicalEvents([e('a',1),e('a',2)]),/EVENT_ID_CONFLICT/));
test('late arrival replay awards earliest eligible event',()=>{const a=replayEvents(baseline(),[e('late',20),e('early',10)]),b=replayEvents(baseline(),[e('early',10),e('late',20)]);assert.deepEqual(a,b);assert.equal(a.cards.c.eventId,'early');assert.equal(a.ledger[0].bonus,8);assert.equal(a.ledger[1].bonus,0)});
test('nonempty baseline rejected',()=>assert.throws(()=>replayEvents(replayEvents(baseline(),[e('a',1)]),[]),/BASELINE_NOT_EMPTY/));
