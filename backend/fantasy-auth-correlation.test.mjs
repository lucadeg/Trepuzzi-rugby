import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID,createHash} from 'node:crypto';
import {createAuthHandler} from './fantasy-auth.mjs';
import {createSessionStore} from './fantasy-session-store.mjs';
import {createSessionSecurity} from './fantasy-session.mjs';
import {createSessionContext} from './fantasy-session-context.mjs';
const origin='https://fantasy.test',user=randomUUID();
function fixture(){
 const rows=new Map();let verified=0;
 const store=createSessionStore({verifyIdentity:async proof=>{verified++;return proof==='valid'?user:null},query:async(sql,args)=>{
 if(sql.startsWith('insert into fantasy.sessions')){assert.match(sql,/login_attempt_id/);const [token,userId,csrfHash,ttl,loginAttemptId]=args;if(loginAttemptId&&[...rows.values()].some(r=>r.loginAttemptId===loginAttemptId))throw Error('duplicate');rows.set(token,{userId,csrfHash,loginAttemptId,expiresAt:Date.now()+ttl*1000,revoked:false});return {rows:[]}}
 if(sql.startsWith('select user_id'))return {rows:rows.has(args[0])?[rows.get(args[0])]:[]};
 throw Error('Unexpected query');
 }});
 const security=createSessionSecurity({lookupSession:store.lookupSession});
 const context=createSessionContext({secret:Buffer.alloc(32,7),verifyCsrf:security.verifyCsrf});
 const handler=createAuthHandler({origin,store,security,allowLogin:async()=>true,handle:async()=>new Response(null,{status:404})});
 const login=body=>handler(new Request(origin+'/api/fantasy/auth/login',{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify(body)}));
 return {store,security,context,login,rows,verified:()=>verified};
}
test('verified identity binds attempt to authenticated context',async()=>{
 const f=fixture(),id=randomUUID(),issued=await f.store.issue('valid',id);
 const req=new Request(origin+'/api/fantasy/teams',{headers:{cookie:issued.cookie.split(';')[0]+'; '+issued.csrfCookie.split(';')[0]}});
 const session=await f.security.authenticate(req);assert.equal(session.userId,user);assert.equal(session.loginAttemptId,id);assert.equal((await f.context(session,req)).loginAttemptId,id);
});
test('legacy login remains supported without correlation',async()=>{const f=fixture();assert.equal((await f.login({proof:'valid'})).status,200);assert.equal([...f.rows.values()][0].loginAttemptId,null)});
test('API persists supplied UUIDv4',async()=>{const f=fixture(),id=randomUUID();assert.equal((await f.login({proof:'valid',loginAttemptId:id})).status,200);assert.equal([...f.rows.values()][0].loginAttemptId,id)});
for(const id of [null,123,'bad','00000000-0000-1000-8000-000000000000'])test('reject invalid attempt '+String(id),async()=>{const f=fixture();assert.equal((await f.login({proof:'valid',loginAttemptId:id})).status,400);assert.equal(f.verified(),0);assert.equal(f.rows.size,0)});
test('reject unknown payload properties',async()=>{const f=fixture();assert.equal((await f.login({proof:'valid',userId:user})).status,400);assert.equal(f.rows.size,0)});
test('rejected identity never persists correlation',async()=>{const f=fixture();assert.equal((await f.login({proof:'invalid',loginAttemptId:randomUUID()})).status,401);assert.equal(f.rows.size,0)});
test('duplicate attempt fails closed at query boundary',async()=>{const f=fixture(),id=randomUUID();assert.equal((await f.login({proof:'valid',loginAttemptId:id})).status,200);assert.equal((await f.login({proof:'valid',loginAttemptId:id})).status,503);assert.equal(f.rows.size,1)});
test('attempt alone cannot authenticate',async()=>{const f=fixture(),id=randomUUID();await f.store.issue('valid',id);assert.equal(await f.security.authenticate(new Request(origin+'/api/fantasy/teams',{headers:{'x-login-attempt-id':id}})),null)});
