import test from 'node:test';
import assert from 'node:assert/strict';
import {activate,applyEvent,tickDraw,tickExpiry} from './engine.mjs';
const initial=()=>({cards:{c:{ownerId:'a',definitionId:'action_turnover',status:'held'}},targets:{pa:{ownerId:'a',kind:'player',providerPlayerId:'real',teamId:'ta'},pb:{ownerId:'b',kind:'player',providerPlayerId:'real',teamId:'tb'},ta:{ownerId:'a',kind:'team'},tb:{ownerId:'b',kind:'team'}},rosters:{a:{active:['pa']},b:{active:['pb']}},effects:[],eventIds:[],ledger:[]});
const event={id:'e',playerId:'real',type:'turnover',quantity:1,timestamp:1000};
test('card bonus isolated by participant',()=>{const s=activate(initial(),{instanceId:'c',actorId:'a',targetId:'pa',now:0});const n=applyEvent(s,event);assert.deepEqual(n.ledger.map(x=>[x.participantId,x.total]),[['a',13],['b',5]]);assert.equal(n.cards.c.status,'consumed');assert.equal(applyEvent(n,event),n)});
test('opponent target rejected',()=>assert.throws(()=>activate(initial(),{instanceId:'c',actorId:'a',targetId:'pb',now:0})));
test('bench excluded',()=>{const s=initial();s.rosters.b.active=[];assert.equal(applyEvent(s,event).ledger.length,1)});
test('invalid roster ownership rejected',()=>{const s=initial();s.targets.pa.ownerId='b';assert.throws(()=>applyEvent(s,event))});
test('malus isolated',()=>{const s=initial();s.effects=[{targetId:'pa',targetOwnerId:'a',kind:'malus',scope:'player',factor:.5,startsAt:0,expiresAt:2000}];assert.deepEqual(applyEvent(s,event).ledger.map(x=>x.total),[2.5,5])});
test('zero quantity cannot trigger card',()=>assert.throws(()=>applyEvent(initial(),{...event,quantity:0})));

const handState=()=>({...initial(),cards:{s:{ownerId:'a',definitionId:'extra_draw',status:'held'},d:{ownerId:'a',definitionId:'fury',status:'deck'},e:{ownerId:'a',definitionId:'wall',status:'deck'}},hands:{a:{hand:['s'],deck:['d','e'],discard:[]}}});
test('extra draw synchronizes inventory',()=>{const n=activate(handState(),{instanceId:'s',actorId:'a',now:0,random:()=>0});assert.deepEqual(n.hands.a.hand,['d','e']);assert.equal(n.cards.s.status,'discarded');assert.equal(n.cards.d.status,'held')});
test('foreign deck rejected',()=>{const s=handState();s.cards.d.ownerId='b';assert.throws(()=>activate(s,{instanceId:'s',actorId:'a',now:0,random:()=>0}))});
test('recycle synchronizes selected card',()=>{const s=handState();s.cards.s.definitionId='recycle';s.cards.h={ownerId:'a',definitionId:'fury',status:'held'};s.hands.a.hand.push('h');const n=activate(s,{instanceId:'s',actorId:'a',now:0,selectedIds:['h'],random:()=>0});assert.deepEqual(n.hands.a.hand,['d']);assert.equal(n.cards.h.status,'discarded')});

const drawState=()=>{const s=initial();s.cards={};const deck=[];for(let i=0;i<80;i++){const id='d'+i;deck.push(id);s.cards[id]={ownerId:'a',definitionId:'fury',status:'deck'}}return {...s,matchClock:{start:0,end:4800000},hands:{a:{hand:[],deck,discard:[],processed:0}}}};
test('initial draw and replay',()=>{const n=tickDraw(drawState(),{actorId:'a',now:0,random:()=>0});assert.equal(n.hands.a.hand.length,5);assert.equal(tickDraw(n,{actorId:'a',now:0,random:()=>0}),n)});
test('catchup and final whistle',()=>{const n=tickDraw(drawState(),{actorId:'a',now:4800000,random:()=>0});assert.equal(n.hands.a.processed,16);assert.equal(n.hands.a.hand.length,15);assert.equal(n.hands.a.discard.length,65);assert.equal(n.hands.a.deck.length,0)});
test('activation removes card from hand',()=>{const s=initial();s.hands={a:{hand:['c'],deck:[],discard:[]}};const n=activate(s,{instanceId:'c',actorId:'a',targetId:'pa',now:0});assert.equal(n.hands.a.hand.length,0);assert.equal(n.cards.c.status,'armed')});

test('central expiry boundary and replay',()=>{const s=activate(initial(),{instanceId:'c',actorId:'a',targetId:'pa',now:0});assert.equal(tickExpiry(s,59999),s);const n=tickExpiry(s,60000);assert.equal(n.cards.c.status,'expired');assert.equal(tickExpiry(n,60001),n);assert.equal(applyEvent(n,{...event,timestamp:60000}).ledger[0].bonus,0)});
test('reshuffle integrated and conserves inventory',()=>{const s=handState();s.cards.s.definitionId='reshuffle';for(const id of ['h','i']){s.cards[id]={ownerId:'a',definitionId:'fury',status:'held'};s.hands.a.hand.push(id)}const n=activate(s,{instanceId:'s',actorId:'a',now:0,selectedIds:['h','i'],random:()=>0});assert.deepEqual(n.hands.a.hand,['d','e']);assert.equal(n.hands.a.discard.length,3);assert.equal(Object.keys(n.cards).length,5)});

test('late event inside activation window reconciles expired card once',()=>{const s=activate(initial(),{instanceId:'c',actorId:'a',targetId:'pa',now:0});const expired=tickExpiry(s,61000);const n=applyEvent(expired,{...event,timestamp:59999});assert.equal(n.ledger[0].bonus,8);assert.equal(n.cards.c.status,'consumed');assert.equal(applyEvent(n,{...event,timestamp:59999}),n);assert.equal(applyEvent(n,{...event,id:'e2',timestamp:59000}).ledger[2].bonus,0)});
test('late event before activation cannot reconcile',()=>{const s=activate(initial(),{instanceId:'c',actorId:'a',targetId:'pa',now:1000});const n=applyEvent(tickExpiry(s,62000),{...event,timestamp:999});assert.equal(n.ledger[0].bonus,0)});
