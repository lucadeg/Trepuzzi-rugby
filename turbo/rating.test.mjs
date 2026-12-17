import test from 'node:test';
import assert from 'node:assert/strict';
import {ATTRIBUTES,playerRating,aggregateRate,valuePerCredit} from './rating.mjs';
const metrics=v=>Object.fromEntries(Object.values(ATTRIBUTES).flat().map(k=>[k,v]));
const peers=Array.from({length:5},(_,i)=>({id:String(i),role:'prop',metrics:metrics(i)}));
test('complete cohort rating',()=>{const r=playerRating({id:'p',role:'prop',metrics:metrics(5)},peers);assert.equal(r.overall,100);assert.equal(r.coverage,1);assert.equal(Object.keys(r.attributes).length,16)});
test('missing tracking and small cohorts remain unknown',()=>{const r=playerRating({id:'p',role:'prop',metrics:{}},peers);assert.equal(r.overall,null);assert.equal(r.attributes.speed,null);assert.equal(playerRating({id:'p',role:'prop',metrics:metrics(5)},peers.slice(0,2)).overall,null)});
test('weighted aggregate rates not mean of ratios',()=>{const r=aggregateRate([{metrics:{s:1,a:1}},{metrics:{s:1,a:9}},{metrics:{}}],'s','a');assert.equal(r.rate,.2);assert.equal(r.covered,2);assert.throws(()=>aggregateRate([{metrics:{s:2,a:1}}],'s','a'))});
test('credit denominator',()=>{assert.equal(valuePerCredit(30,100),.3);assert.equal(valuePerCredit(30,0),null)});
