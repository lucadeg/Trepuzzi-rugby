import test from 'node:test';
import assert from 'node:assert/strict';
import {initializeMatch,startMatch,secureRandom} from './match.mjs';
const config={matchId:'m',participants:['a','b'],start:1000,end:4801000,random:()=>0};
test('match initialization isolates decks and credits',()=>{const s=initializeMatch(config);assert.equal(Object.keys(s.cards).length,160);assert.deepEqual(s.credits,{a:1000,b:1000});assert.equal(s.hands.a.deck.length,80);assert.equal(s.hands.b.deck.length,80)});
test('initial draw for every participant is idempotent',()=>{const s=startMatch(initializeMatch(config),1000,()=>0);assert.equal(s.hands.a.hand.length,5);assert.equal(s.hands.b.hand.length,5);assert.equal(startMatch(s,1000,()=>0),s)});
test('invalid participants and clock rejected',()=>{for(const participants of [['a','a'],['a','__proto__'],['a']])assert.throws(()=>initializeMatch({...config,participants}));assert.throws(()=>startMatch(initializeMatch(config),999));assert.throws(()=>startMatch(initializeMatch(config),config.end))});
test('secure random bounded',()=>{for(let i=0;i<100;i++){const x=secureRandom();assert.ok(x>=0&&x<1)}});
