import test from 'node:test';
import assert from 'node:assert/strict';
import {createIdempotentCommands} from '../engine/idempotent-commands.mjs';
const userId='00000000-0000-4000-8000-000000000099';
const input={userId,command:'purchase',eventKey:'recovery-1',payload:{tournamentId:'t',playerId:'p',expectedPrice:30}};
for(const [name,rows,expected] of [
 ['committed',[{matches:true,response:{balance:70,private:'omit'}}],{status:'COMMITTED',data:{balance:70}}],
 ['absent',[],{status:'NOT_FOUND'}],
 ['mismatch',[{matches:false,response:{balance:70}}],{status:'PAYLOAD_MISMATCH'}],
 ['pending',[{matches:true,response:null}],{status:'UNAVAILABLE'}]
])test(name,async()=>{let calls=0;const svc=createIdempotentCommands({query:async(sql,args)=>{calls++;assert.match(sql,/^select /i);assert.match(sql,/where user_id=\$1::uuid and command=\$2::text and request_key=\$3::text/);assert.deepEqual(args,[userId,input.command,input.eventKey,JSON.stringify(input.payload)]);return {rows};}});assert.deepEqual(await svc.receipt(input),expected);assert.equal(calls,1);});
test('invalid inputs never query',async()=>{const svc=createIdempotentCommands({query:async()=>assert.fail('unexpected SQL')});for(const patch of [{userId:'bad'},{command:'delete'},{eventKey:'bad key'},{payload:null},{payload:[]}])await assert.rejects(svc.receipt({...input,...patch}),/INVALID_INPUT/);});
test('invalid database results fail closed',async()=>{for(const rows of [[{matches:true,response:{balance:-1}}],[{matches:'true',response:{balance:70}}],[{},{}],null]){const svc=createIdempotentCommands({query:async()=>({rows})});await assert.rejects(svc.receipt(input),/INVALID_DATABASE_RESULT/);}});
test('lineup receipt returns only revision identifier',async()=>{const id='00000000-0000-4000-8000-000000000001';const svc=createIdempotentCommands({query:async()=>({rows:[{matches:true,response:{id,private:'omit'}}]})});assert.deepEqual(await svc.receipt({...input,command:'submitLineup'}),{status:'COMMITTED',data:{id}});});
test('database failure propagates without fabricated receipt',async()=>{const svc=createIdempotentCommands({query:async()=>{throw Error('offline');}});await assert.rejects(svc.receipt(input),/offline/);});