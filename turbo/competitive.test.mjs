import test from 'node:test';import assert from 'node:assert/strict';import {XV} from './positions.mjs';import {submitCompetitiveLineup,prepareCompetitiveMatch} from './competitive.mjs';
const a=XV.map((_,i)=>'a'+i),b=XV.map((_,i)=>'b'+i),profiles=Object.fromEntries([...a,...b].map((id,i)=>[id,{roles:[XV[i%15]]}]));
const s={phase:'lineup',ownerId:'a',participants:{a:{id:'a',credits:500,players:a},b:{id:'b',credits:600,players:b}}};
const lineup=active=>({active,bench:[],captainId:active[0]});
const ready=()=>submitCompetitiveLineup(submitCompetitiveLineup(s,'a',lineup(a),profiles),'b',lineup(b),profiles);
const config={matchId:'m',start:0,end:4800000,random:()=>0};
test('full competitive XV versus XV admission',()=>{const {match}=prepareCompetitiveMatch(ready(),'a',config,profiles);assert.equal(match.rosters.a.active.length,15);assert.equal(match.rosters.b.active.length,15);assert.equal(match.targets[match.rosters.a.active[0]].frontRow,true);assert.equal(match.targets[match.rosters.a.active[14]].frontRow,false);assert.equal(match.credits.a,500)});
test('reject incorrect position and incomplete profile',()=>{const wrong=[...a];[wrong[0],wrong[1]]=[wrong[1],wrong[0]];assert.throws(()=>submitCompetitiveLineup(s,'a',lineup(wrong),profiles));assert.throws(()=>prepareCompetitiveMatch(ready(),'a',config,{}))});
test('reject legacy incomplete lineup at match gate',()=>{const r=ready();r.participants.a.lineup=lineup(a.slice(0,1));assert.throws(()=>prepareCompetitiveMatch(r,'a',config,profiles))});
