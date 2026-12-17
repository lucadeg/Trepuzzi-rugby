import test from 'node:test';
import assert from 'node:assert/strict';
import {cardSynergy,rankActionCards} from './synergy.mjs';
const rows=Array.from({length:3},(_,i)=>({id:String(i),status:'final',minutes:80,metrics:{turnover:2,tackle:12}}));
test('historical rate and probability',()=>{const r=cardSynergy('action_turnover',rows);assert.equal(r.eventsPer80,2);assert.ok(Math.abs(r.probability-(1-Math.exp(-.025)))<1e-12);assert.equal(r.expectedBonus,r.probability*8)});
test('insufficient sample and missing metric',()=>{assert.equal(cardSynergy('action_turnover',rows.slice(0,1)).probability,null);assert.equal(cardSynergy('action_try',rows).probability,null)});
test('duplicate and impossible observations rejected',()=>{assert.throws(()=>cardSynergy('action_turnover',[...rows,rows[0]]));assert.throws(()=>cardSynergy('action_turnover',[{id:'z',status:'final',minutes:0,metrics:{turnover:1}}]))});
test('ranking includes all action cards',()=>{const r=rankActionCards(rows);assert.equal(r.length,24);assert.equal(r[0].cardId,'action_turnover')});
test('non-action cards rejected',()=>assert.throws(()=>cardSynergy('fury',rows)));
