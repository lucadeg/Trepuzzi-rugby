import test from 'node:test';
import assert from 'node:assert/strict';
import {createAuthHandler} from './fantasy-auth.mjs';
import {createHash} from 'node:crypto';
const origin='https://example.test',token='a'.repeat(43),csrf='b'.repeat(43),userId='12345678-1234-1234-1234-123456789abc';
function setup({allowed=true}={}){
 let active=false,issued=0,revoked=0;
 const security={authenticate:async req=>active&&req.headers.get('cookie')==='__Host-fantasy='+token?{userId}:null,verifyCsrf:(_,v)=>v===csrf};
 const store={issue:async proof=>{if(proof!=='valid')throw Error('Identity rejected');issued++;active=true;return {cookie:'__Host-fantasy='+token+'; Secure; HttpOnly; Path=/; SameSite=Strict',csrfCookie:'__Host-fantasy-csrf='+csrf+'; Secure; HttpOnly; Path=/; SameSite=Strict'}},revoke:async(h,u)=>{assert.equal(h,createHash('sha256').update(token).digest('hex'));assert.equal(u,userId);active=false;revoked++;return '__Host-fantasy=; Max-Age=0'},clearCsrfCookie:()=> '__Host-fantasy-csrf=; Max-Age=0'};
 const handle=createAuthHandler({origin,security,store,allowLogin:async()=>allowed,handle:async()=>new Response('delegated')});
 const send=(route,body={proof:'valid'},headers={},method='POST')=>handle(new Request(origin+'/api/fantasy/'+route,{method,headers:{origin,'content-type':'application/json',...headers},...(method==='GET'?{}:{body:JSON.stringify(body)})}));
 return {send,counts:()=>({issued,revoked})};
}
test('login emits two cookies and no proof or token in body',async()=>{const {send}=setup();const r=await send('auth/login');assert.equal(r.status,200);assert.equal(r.headers.getSetCookie().length,2);assert.deepEqual(await r.json(),{ok:true})});
test('foreign origin denied',async()=>{const {send,counts}=setup();assert.equal((await send('auth/login',undefined,{origin:'https://other.test'})).status,403);assert.equal(counts().issued,0)});
test('cross site denied',async()=>{const {send}=setup();assert.equal((await send('auth/login',undefined,{'sec-fetch-site':'cross-site'})).status,403)});
test('login admission denied',async()=>{const {send,counts}=setup({allowed:false});assert.equal((await send('auth/login')).status,429);assert.equal(counts().issued,0)});
test('invalid proof rejected',async()=>{const {send}=setup();assert.equal((await send('auth/login',{proof:'invalid'})).status,401);assert.equal((await send('auth/login',{proof:'valid',userId})).status,400)});
test('oversize body rejected',async()=>{const {send}=setup();assert.equal((await send('auth/login',{proof:'x'.repeat(17000)})).status,400)});
test('active session not replaced',async()=>{const {send,counts}=setup();await send('auth/login');assert.equal((await send('auth/login',undefined,{cookie:'__Host-fantasy='+token})).status,409);assert.equal(counts().issued,1)});
test('logout requires CSRF and revokes session',async()=>{const {send,counts}=setup();await send('auth/login');const cookie='__Host-fantasy='+token;assert.equal((await send('auth/logout',{}, {cookie})).status,403);assert.equal(counts().revoked,0);const r=await send('auth/logout',{}, {cookie,'x-csrf-token':csrf});assert.equal(r.status,200);assert.equal(r.headers.getSetCookie().length,2);assert.equal(counts().revoked,1);assert.equal((await send('auth/logout',{}, {cookie,'x-csrf-token':csrf})).status,401)});
test('unsupported method rejected and other routes delegated',async()=>{const {send}=setup();assert.equal((await send('auth/login',undefined,{},'GET')).status,405);assert.equal(await (await send('teams',undefined,{},'GET')).text(),'delegated')});
