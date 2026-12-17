import test from 'node:test';import assert from 'node:assert/strict';import {createTournament,joinTournament,beginAuction,bid,settle} from './tournament.mjs';
const initial=()=>joinTournament(joinTournament(createTournament('t','a'),'a'),'b');
const live=()=>beginAuction(initial(),'a',['p1','p2'],100);
test('registration and owner gate',()=>{assert.throws(()=>joinTournament(initial(),'a'));assert.throws(()=>beginAuction(initial(),'b',['p'],0));assert.throws(()=>beginAuction(initial(),'a',['p','p'],0))});
test('auction deadline and budget',()=>{const s=live();assert.throws(()=>bid(s,'a',1001,100));assert.throws(()=>bid(s,'a',1,99));assert.throws(()=>bid(s,'a',1,10100));assert.throws(()=>settle(s,10099,'p1'))});
test('winning bid charged once and next auction opens',()=>{let s=bid(bid(live(),'a',100,101),'b',200,102);s=settle(s,10100,'p1');assert.equal(s.participants.a.credits,1000);assert.equal(s.participants.b.credits,800);assert.deepEqual(s.participants.b.players,['p1']);assert.equal(s.auction.closesAt,20100);assert.throws(()=>settle(s,20100,'p1'))});
test('unsold player and final lineup transition',()=>{const s=settle(settle(live(),10100,'p1'),20100,'p2');assert.equal(s.phase,'lineup');assert.equal(s.auction,null);assert.equal(s.results.length,2);assert.ok(s.results.every(r=>r.winnerId===null))});
