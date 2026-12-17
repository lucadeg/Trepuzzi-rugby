import test from 'node:test';import assert from 'node:assert/strict';import {replayJournal,digestState} from './journal.mjs';
const baseline=()=>({cards:{c:{ownerId:'a',status:'held',definitionId:'action_turnover'}},targets:{x:{ownerId:'a',kind:'player',providerPlayerId:'p',teamId:'t'},t:{ownerId:'a',kind:'team'}},rosters:{a:{active:['x']}},effects:[],eventIds:[],ledger:[]});
const activation={id:'a',kind:'activate',timestamp:100,seed:'server-seed',payload:{actorId:'a',instanceId:'c',targetId:'x'}};
const event={id:'e',kind:'event',timestamp:100,payload:{playerId:'p',type:'turnover',quantity:1}};
test('activation precedes simultaneous event and replay is stable',()=>{const a=replayJournal(baseline(),[event,activation]),b=replayJournal(baseline(),[activation,event,activation]);assert.equal(a.ledger[0].bonus,8);assert.equal(digestState(a),digestState(b));assert.deepEqual(a,b)});
test('conflicting entry rejected',()=>assert.throws(()=>replayJournal(baseline(),[activation,{...activation,timestamp:101}]),/JOURNAL_CONFLICT/));
test('missing seed and nonserializable payload rejected',()=>{assert.throws(()=>replayJournal(baseline(),[{...activation,seed:''}]),/MISSING_SEED/);assert.throws(()=>digestState({f:()=>0}),/NON_SERIALIZABLE/)});
test('digest ignores object key insertion order',()=>assert.equal(digestState({a:1,b:2}),digestState({b:2,a:1})));
