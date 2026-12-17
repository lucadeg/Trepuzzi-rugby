import test from 'node:test';import assert from 'node:assert/strict';import {submitLineup,prepareTournamentMatch} from './lineup.mjs';
const initial=()=>({phase:'lineup',ownerId:'a',participants:{a:{id:'a',credits:800,players:['p','q']},b:{id:'b',credits:900,players:['r','s']}}});
const ready=()=>submitLineup(submitLineup(initial(),'a',{active:['p'],bench:['q'],captainId:'p'},1),'b',{active:['r'],bench:['s'],captainId:'r'},1);
const config={matchId:'m',start:0,end:4800000,random:()=>0};
test('reject foreign duplicate and bench captain',()=>{for(const l of [{active:['r'],bench:[],captainId:'r'},{active:['p'],bench:['p'],captainId:'p'},{active:['p'],bench:['q'],captainId:'q'}])assert.throws(()=>submitLineup(initial(),'a',l,1))});
test('match bridge preserves credits and scoped roster',()=>{const {tournament,match}=prepareTournamentMatch(ready(),'a',config);assert.equal(tournament.phase,'match');assert.deepEqual(match.credits,{a:800,b:900});const id=match.rosters.a.active[0];assert.equal(match.targets[id].providerPlayerId,'p');assert.equal(match.rosters.a.captainId,id);assert.equal(match.rosters.a.bench.length,1);assert.equal(Object.keys(match.cards).length,160)});
test('reject incomplete lineup and unauthorized start',()=>{assert.throws(()=>prepareTournamentMatch(initial(),'a',config));assert.throws(()=>prepareTournamentMatch(ready(),'b',config))});
