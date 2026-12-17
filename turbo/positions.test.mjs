import test from 'node:test';import assert from 'node:assert/strict';import {XV,validatePositions,substituteXV} from './positions.mjs';
const active=XV.map((_,i)=>'p'+i),profiles=Object.fromEntries(active.map((id,i)=>[id,{roles:[XV[i]]}]));profiles.reserve={roles:['loosehead']};profiles.wing={roles:['wing']};
test('complete XV accepted',()=>assert.equal(validatePositions(active,profiles),true));
test('wrong role and missing profile rejected',()=>{const a=[...active];[a[0],a[1]]=[a[1],a[0]];assert.throws(()=>validatePositions(a,profiles));assert.throws(()=>validatePositions(active,{}));assert.throws(()=>validatePositions(active.slice(1),profiles))});
test('compatible substitute replaces player',()=>{const l={active,bench:['reserve','wing'],captainId:'p7'};const n=substituteXV(l,'p0','reserve',profiles);assert.equal(n.active[0],'reserve');assert.deepEqual(n.bench,['wing']);assert.deepEqual(n.substituted,['p0']);assert.equal(l.active[0],'p0')});
test('incompatible and captain substitutions rejected',()=>{const l={active,bench:['reserve','wing'],captainId:'p7'};assert.throws(()=>substituteXV(l,'p0','wing',profiles));assert.throws(()=>substituteXV(l,'p7','reserve',profiles))});
