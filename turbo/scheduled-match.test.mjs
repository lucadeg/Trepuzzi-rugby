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
