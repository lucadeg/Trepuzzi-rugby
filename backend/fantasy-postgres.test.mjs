import test from 'node:test';
import assert from 'node:assert/strict';
import {createPostgresExecutor} from './fantasy-postgres.mjs';
const id=n=>'12345678-1234-1234-1234-'+String(n).padStart(12,'0');
const base={userId:id(1),key:id(2),version:0,hash:'a'.repeat(64)};
const weights={try:5,conversion:2,penalty:3,dropGoal:3,yellowCard:-2,redCard:-5,tackle:1,assist:1};
const cases=[
 ['buy',{teamId:id(3),playerId:id(5)},'market_mutate',[id(1),id(3),id(5),'buy',0,id(2),base.hash]],
 ['sell',{teamId:id(3),playerId:id(5)},'market_mutate',[id(1),id(3),id(5),'sell',0,id(2),base.hash]],
 ['lineup.save',{teamId:id(3),roundId:id(4),starters:[id(5)],reserves:[],captain:id(5)},'save_lineup',[id(1),id(3),id(4),[id(5)],[],id(5),0,id(2),base.hash]],
 ['league.create',{name:'League',mode:'classic',championships:[id(5)],rules:{budget:100,maxRoster:20,lineupSize:15},maxTeams:10,weights},'create_league',[id(1),'League','classic',[id(5)],100,20,15,10,JSON.stringify(weights),id(2),base.hash]],
 ['league.join',{leagueId:id(5),name:'Team'},'join_league',[id(1),id(5),'Team',0,id(2),base.hash]],
 ...['follow','unfollow','block','unblock','report'].map(a=>['community.'+a,{profileId:id(5),...(a==='report'?{reason:'spam'}:{})},'social_mutate',[id(1),id(5),a,a==='report'?'spam':null,0,id(2),base.hash]]),
 ['reconcile',{},'reconcile_transaction',[id(1),id(2)]]
];
for(const [operation,payload,fn,args] of cases)test(operation,async()=>{const receipt={ok:true,version:1};const execute=createPostgresExecutor({resolveTeam:async()=>assert.fail('mutable team resolver'),resolveRound:async()=>assert.fail('mutable round resolver'),query:async(sql,actual)=>{assert.ok(sql.startsWith('select fantasy.'+fn+'('));assert.deepEqual(actual,args);return {rows:[{receipt}]}}});assert.deepEqual(await execute({...base,operation,payload}),receipt)});
test('invalid player never dispatches',async()=>{const e=createPostgresExecutor({resolveTeam:async()=>id(3),resolveRound:async()=>id(4),query:async()=>assert.fail('dispatch')});await assert.rejects(e({...base,operation:'buy',payload:{teamId:id(3),playerId:'bad'}}),/INVALID_ID/)});
test('missing receipt fails closed',async()=>{const e=createPostgresExecutor({resolveTeam:async()=>id(3),resolveRound:async()=>id(4),query:async()=>({rows:[]})});await assert.rejects(e({...base,operation:'reconcile',payload:{}}),/INVALID_DATABASE_RECEIPT/)});
