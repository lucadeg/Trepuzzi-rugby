import test from 'node:test';
import assert from 'node:assert/strict';
import {MatchStore} from './store.mjs';
import {ScheduledMatchService} from './scheduled-match.mjs';
import {restoreSnapshot} from './snapshot.mjs';
import {MatchService} from './service.mjs';
const uuid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const actor=uuid(1),opponent=uuid(2),fixtureId=uuid(3),requestId=uuid(4);
const input={fixtureId,opponentId:opponent,side:'home',requestId};
const fixture=()=>({id:fixtureId,status:'scheduled',kickoff:100000,sourceUri:'https://fixture.example.test/match',home:{clubId:uuid(10),players:Array.from({length:23},(_,i)=>({id:uuid(100+i),number:i+1,starter:i<15,verified:true,eligible:true}))},away:{clubId:uuid(11),players:Array.from({length:23},(_,i)=>({id:uuid(200+i),number:i+1,starter:i<15,verified:true,eligible:true}))}});
test('scheduled challenge persists two verified XVs, private hand and idempotent request',async()=>{
 const store=new MatchStore(':memory:');
 try{
 const service=new ScheduledMatchService(store,{loadFixture:async()=>fixture(),eligibleOpponent:async()=>true,clock:()=>1000,entropy:()=> 'a'.repeat(48)});
 const r=await service.create(actor,input);assert.equal(r.replayed,false);
 const state=restoreSnapshot(store.load(r.matchId));assert.equal(state.fixtureId,fixtureId);assert.equal(state.rosters[actor].active.length,15);assert.equal(state.rosters[opponent].bench.length,8);assert.equal(state.targets[state.rosters[actor].active[0]].providerPlayerId,uuid(100));assert.equal(state.targets[state.rosters[opponent].active[0]].providerPlayerId,uuid(200));
 assert.equal((await service.create(actor,input)).replayed,true);
 await assert.rejects(service.create(actor,{...input,side:'away'}),/REQUEST_CONFLICT/);
 await assert.rejects(service.create(actor,{...input,requestId:uuid(5)}),/CHALLENGE_EXISTS/);
 await assert.rejects(service.create(opponent,{...input,opponentId:actor,requestId:uuid(6)}),/CHALLENGE_EXISTS/);
 const match=new MatchService(store,{clock:()=>1000});assert.equal(match.assertJoinable(r.matchId,actor),true);assert.throws(()=>match.view(r.matchId,uuid(99)),/FORBIDDEN/);
 assert.equal(store.db.prepare('select count(*) as n from matches').get().n,1);
 }finally{store.close()}
});
test('rejects unknown opponents, self challenges, missing or unverified source lineups, expired fixtures',async()=>{
 const store=new MatchStore(':memory:');
 try{
 let f=fixture(),allowed=false;
 const service=new ScheduledMatchService(store,{loadFixture:async()=>f,eligibleOpponent:async()=>allowed,clock:()=>1000});
 await assert.rejects(service.create(actor,input),/FORBIDDEN/);
 await assert.rejects(service.create(actor,{...input,opponentId:actor}),/INVALID_REQUEST/);
 allowed=true;f.home.players[0].verified=false;
 await assert.rejects(service.create(actor,input),/ROSTER_UNAVAILABLE/);
 f=fixture();f.home.players.pop();f.home.players=f.home.players.filter(p=>p.number!==4);
 await assert.rejects(service.create(actor,input),/ROSTER_UNAVAILABLE/);
 f=fixture();f.kickoff=1000;
 await assert.rejects(service.create(actor,input),/FIXTURE_UNAVAILABLE/);
 f=null;await assert.rejects(service.create(actor,input),/FIXTURE_UNAVAILABLE/);
 assert.equal(store.db.prepare('select count(*) as n from matches').get().n,0);
 }finally{store.close()}
});
import {MatchmakingQueue} from './matchmaking-queue.mjs';
import {PublicMatchmakingService} from './public-matchmaking.mjs';
test('public matchmaking persists actual engine snapshot and shared receipt without friendship',async()=>{
 const store=new MatchStore(':memory:');try{
 const scheduled=new ScheduledMatchService(store,{loadFixture:async()=>fixture(),eligibleOpponent:async()=>false,clock:()=>1000,entropy:()=> 'b'.repeat(48)});
 const queue=new MatchmakingQueue(store.db,{clock:()=>1000});
 let allowed=false;const service=new PublicMatchmakingService({queue,scheduled,eligiblePublicOpponent:async()=>allowed});
 assert.equal((await service.join(actor,fixtureId,requestId)).state,'waiting');
 assert.equal((await service.join(opponent,fixtureId,uuid(5))).state,'waiting');
 allowed=true;const r=await service.join(opponent,fixtureId,uuid(5));
 assert.equal(r.state,'paired');assert.equal(r.match_id,'b'.repeat(48));assert.equal(service.status(actor,fixtureId).match_id,r.match_id);
 const state=restoreSnapshot(store.load(r.match_id));assert.equal(state.rosters[actor].active.length,15);assert.equal(state.rosters[opponent].active.length,15);
 assert.equal((await service.join(actor,fixtureId,requestId)).match_id,r.match_id);
 assert.equal(store.db.prepare('select count(*) as n from matches').get().n,1);
 }finally{store.close()}
});

test('concurrent joins produce exactly one persisted match for two actors',async()=>{
 const store=new MatchStore(':memory:');try{
 let n=0;
 const scheduled=new ScheduledMatchService(store,{loadFixture:async()=>fixture(),eligibleOpponent:async()=>false,clock:()=>1000,entropy:()=> (++n).toString(16).padStart(48,'0')});
 const queue=new MatchmakingQueue(store.db,{clock:()=>1000});
 const service=new PublicMatchmakingService({queue,scheduled,eligiblePublicOpponent:async()=>true});
 await Promise.all([service.join(actor,fixtureId,requestId),service.join(opponent,fixtureId,uuid(5)),service.join(actor,fixtureId,requestId),service.join(opponent,fixtureId,uuid(5))]);
 const a=service.status(actor,fixtureId),b=service.status(opponent,fixtureId);
 assert.equal(a.state,'paired');assert.equal(b.state,'paired');assert.equal(a.match_id,b.match_id);
 assert.equal(store.db.prepare('select count(*) as n from matches').get().n,1);
 assert.equal(store.db.prepare('select count(*) as n from challenges').get().n,1);
 assert.ok(store.load(a.match_id));
 }finally{store.close()}
});
