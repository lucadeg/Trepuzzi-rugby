import test from 'node:test';
import assert from 'node:assert/strict';
import {firstRound} from './knockout-ui.mjs';
import {buildKnockout} from '../backend/fantasy-knockout.mjs';
for(let n=2;n<=64;n++)test('preview parity '+n,()=>{const teams=Array.from({length:n},(_,i)=>({id:'t'+i,name:'QA '+i,seed:i+1}));const rounds=Array.from({length:Math.ceil(Math.log2(n))},(_,i)=>({id:'r'+i,number:i+1}));assert.deepEqual(firstRound(teams),buildKnockout(teams,rounds,[]).stages[0].matches.map(m=>[m.home,m.away]))});
