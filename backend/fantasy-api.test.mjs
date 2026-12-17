import test from 'node:test';
import assert from 'node:assert/strict';
import {validPayload} from './fantasy-validation.mjs';
import {createFantasyHandler} from './fantasy-api.mjs';
const id='12345678-1234-1234-1234-123456789abc',origin='https://example.test';
test('valid purchase',()=>assert.equal(validPayload('buy',{teamId:id,playerId:id}),true));
test('reject injected identity',()=>assert.equal(validPayload('buy',{teamId:id,playerId:id,userId:id}),false));
test('reject duplicate lineup',()=>assert.equal(validPayload('lineup.save',{teamId:id,roundId:id,starters:[id],reserves:[id],captain:id}),false));
test('reject invalid report',()=>assert.equal(validPayload('community.report',{profileId:id,reason:'other'}),false));
const handler=(overrides={})=>createFantasyHandler({origin,authenticate:async()=>({userId:id}),verifyCsrf:async()=>true,rateLimit:async()=>true,execute:async()=>({ok:true,version:1}),read:async()=>({items:[]}),sessionContext:async()=>({csrf:'test',sessionScope:'test'}),...overrides});
const post=(payload,headers={})=>new Request(origin+'/api/fantasy/market/buy',{method:'POST',headers:{origin,'content-type':'application/json','idempotency-key':id,'if-match':'"0"',...headers},body:JSON.stringify(payload)});
test('GET authenticated',async()=>assert.equal((await handler()(new Request(origin+'/api/fantasy/teams'))).status,200));
test('GET unauthorized',async()=>assert.equal((await handler({authenticate:async()=>null})(new Request(origin+'/api/fantasy/teams'))).status,401));
test('POST valid',async()=>assert.equal((await handler()(post({teamId:id,playerId:id}))).status,200));
test('POST invalid payload never dispatches',async()=>assert.equal((await handler({execute:async()=>{assert.fail('dispatch')}})(post({playerId:'bad'}))).status,400));
test('POST foreign origin',async()=>assert.equal((await handler()(post({teamId:id,playerId:id},{origin:'https://other.test'}))).status,403));
test('POST CSRF failure',async()=>assert.equal((await handler({verifyCsrf:async()=>false})(post({teamId:id,playerId:id}))).status,403));
test('rate limit',async()=>assert.equal((await handler({rateLimit:async()=>false})(post({teamId:id,playerId:id}))).status,429));
test('missing session context fails closed',async()=>assert.equal((await handler({sessionContext:async()=>null})(new Request(origin+'/api/fantasy/teams'))).status,503));

test('missing team rejected',()=>assert.equal(validPayload('buy',{playerId:id}),false));
test('target changes request digest',async()=>{const hashes=[];const h=handler({execute:async x=>{hashes.push(x.hash);return {ok:true,version:1}}});await h(post({teamId:id,playerId:id}));await h(post({teamId:'22345678-1234-1234-1234-123456789abc',playerId:id}));assert.equal(hashes.length,2);assert.notEqual(...hashes)});

test('reject invalid and duplicate selection parameters',async()=>{const h=handler({read:async()=>assert.fail('invalid selection dispatched')});for(const suffix of ['players?teamId=bad','players?teamId='+id+'&teamId='+id,'players?roundId='+id,'teams?teamId='+id])assert.equal((await h(new Request(origin+'/api/fantasy/'+suffix))).status,400)});
test('forward authorized selection context',async()=>{const h=handler({read:async(path,user,selection)=>{assert.equal(path,'lineups');assert.equal(user,id);assert.deepEqual(selection,{teamId:id,roundId:id});return {items:[]}}});assert.equal((await h(new Request(origin+'/api/fantasy/lineups?teamId='+id+'&roundId='+id))).status,200)});
test('foreign resource is mapped to generic not found',async()=>{const h=handler({read:async()=>{throw Error('Round unavailable')}});assert.equal((await h(new Request(origin+'/api/fantasy/lineups?roundId='+id))).status,404)});
