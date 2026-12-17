import {test} from 'node:test';
import assert from 'node:assert/strict';
import {plans,entitlement,FREE_MATCHES} from '../assets/treputium-plans.mjs';
test('exact commercial catalogue',()=>{assert.equal(plans.length,10);assert.equal(new Set(plans.map(p=>p.slug)).size,10);for(const p of plans){assert.equal(p.priceCents,p.category==='all-access'?(p.interval==='year'?28790:2999):(p.interval==='year'?9590:999));assert.equal(p.currency,'EUR')}assert.equal(FREE_MATCHES,10)});
const now=Date.parse('2026-12-17T00:00:00Z');
const sub=(slug,status='active',periodEnd='2027-01-17T00:00:00Z')=>({slug,status,periodEnd});
test('single category isolation',()=>{assert.equal(entitlement('turbo',[sub('treputium-turbo-month')],now),true);assert.equal(entitlement('fantasy',[sub('treputium-turbo-month')],now),false)});
test('all access',()=>{for(const category of ['fantasy','turbo','academy','community'])assert.equal(entitlement(category,[sub('treputium-all-access-year')],now),true)});
test('fail closed',()=>{for(const s of [sub('treputium-turbo-month','past_due'),sub('treputium-turbo-month','active','2026-12-17T00:00:00Z'),sub('unknown'),sub('treputium-turbo-month','active','invalid')])assert.equal(entitlement('turbo',[s],now),false);assert.equal(entitlement('unknown',[],now),false);assert.equal(entitlement('turbo',null,now),false)});
