import test from 'node:test';
import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {readFile} from 'node:fs/promises';
import {MatchStore} from '../turbo/store.mjs';
import {MatchService} from '../turbo/service.mjs';
import {createSnapshot} from '../turbo/snapshot.mjs';
import {createTurboBridge} from './treputium-turbo-bridge.mjs';
import {createTurboAdmissionAdapter} from './treputium-turbo-admission.mjs';
const a='00000000-0000-4000-8000-000000000001',b='00000000-0000-4000-8000-000000000002',origin='http://127.0.0.1:8080',base=origin+'/api/fantasy/turbo/';
test('real Turbo engine and isolated quota DB, identity/CSRF/replay/activation',async()=>{
 const db=new PGlite(),store=new MatchStore(':memory:');
 try{
 await db.exec("create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select null::uuid$$;");
 for(const file of ['community_memberships','treputium_access','treputium_turbo_admission'])await db.exec(await readFile(new URL('./'+file+'.sql',import.meta.url),'utf8'));
 await db.query('insert into auth.users values($1),($2)',[a,b]);await db.exec('set role service_role');
 const adapters=createTurboAdmissionAdapter({query:(sql,args)=>db.query(sql,args)});
 const service=new MatchService(store,{clock:()=>100});
 for(let i=0;i<11;i++)store.create('m'+i,createSnapshot({cards:{c:{id:'c',ownerId:a,status:'held',definitionId:'action_turnover'}},targets:{x:{ownerId:a,kind:'player',providerPlayerId:'p',teamId:'t'},t:{ownerId:a,kind:'team'}},rosters:{[a]:{active:['x']}},effects:[],eventIds:[],ledger:[],matchClock:{start:0,end:1000}}));
 const auth=async r=>r.headers.get('authorization')==='qa-a'?{userId:a}:r.headers.get('authorization')==='qa-b'?{userId:b}:null;
 const options={origin,authenticate:auth,verifyCsrf:(_,t)=>t==='qa-csrf',rateLimit:()=>true,sessionContext:()=>({csrf:'qa-csrf',sessionScope:'qa-scope'}),service,...adapters,handle:()=>new Response('fallback')};
 const route=createTurboBridge({...options,enabled:true});
 const request=(path,{actor='qa-a',body,csrf='qa-csrf',site=origin}={})=>route(new Request(base+path,{method:body===undefined?'GET':'POST',headers:{authorization:actor,origin:site,'x-csrf-token':csrf,'content-type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})}));
 assert.equal((await createTurboBridge(options)(new Request(base+'session'))).status,503);
 assert.equal((await request('session',{actor:'none'})).status,401);
 assert.equal((await request('session')).status,200);
 assert.equal((await request('matches/m0')).status,403);
 assert.equal((await request('matches/m0/join',{body:{},actor:'qa-b'})).status,403);
 assert.equal((await request('matches/m0/join',{body:{},csrf:'wrong'})).status,403);
 assert.equal((await request('matches/m0/join',{body:{actorId:b}})).status,400);
 assert.equal((await request('matches/m0/join',{body:{},site:'https://other.invalid'})).status,403);
 for(let i=0;i<10;i++){const r=await request('matches/m'+i+'/join',{body:{}});assert.equal(r.status,200);assert.equal((await r.json()).remaining,9-i)}
 assert.equal((await request('matches/m0/join',{body:{}})).status,200);
 assert.equal((await request('matches/m10/join',{body:{}})).status,402);
 const view=await request('matches/m0');assert.equal(view.status,200);assert.equal((await view.json()).hand.length,1);
 const act=await request('matches/m0/activate',{body:{revision:0,requestId:a,instanceId:'c',targetId:'x'}});assert.equal(act.status,200);assert.equal((await act.json()).revision,1);
 assert.equal(store.load('m0').revision,1);
 assert.equal((await request('matches/m0',{actor:'qa-b'})).status,403);
 }finally{store.close();await db.close()}
});

import {MatchmakingQueue} from '../turbo/matchmaking-queue.mjs';
import {ScheduledMatchService} from '../turbo/scheduled-match.mjs';
import {PublicMatchmakingService} from '../turbo/public-matchmaking.mjs';
test('two independent identities share one match and consume quota only on admission',async()=>{
 const db=new PGlite(),store=new MatchStore(':memory:');
 try{
 await db.exec("create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select null::uuid$$;");
 for(const file of ['community_memberships','treputium_access','treputium_turbo_admission'])await db.exec(await readFile(new URL('./'+file+'.sql',import.meta.url),'utf8'));
 await db.query('insert into auth.users values($1),($2)',[a,b]);await db.exec('set role service_role');
 const uid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),f=uid(3);
 const roster=n=>({clubId:uid(n),players:Array.from({length:23},(_,i)=>({id:uid(n*100+i),number:i+1,starter:i<15,verified:true,eligible:true}))});
 const scheduled=new ScheduledMatchService(store,{loadFixture:async()=>({id:f,status:'scheduled',kickoff:100000,sourceUri:'https://fixture.example.test/match',home:roster(10),away:roster(11)}),eligibleOpponent:async()=>true,clock:()=>1000});
 const matchmaking=new PublicMatchmakingService({queue:new MatchmakingQueue(store.db,{clock:()=>1000}),scheduled,eligiblePublicOpponent:async()=>true});
 const adapters=createTurboAdmissionAdapter({query:(sql,args)=>db.query(sql,args)});
 const route=createTurboBridge({origin,enabled:true,authenticate:async r=>[a,b].includes(r.headers.get('authorization'))?{userId:r.headers.get('authorization')}:null,verifyCsrf:(s,t)=>t===s.userId,rateLimit:()=>true,sessionContext:s=>({csrf:s.userId,sessionScope:s.userId}),service:new MatchService(store,{clock:()=>1000}),...adapters,matchmaking,handle:()=>new Response(null,{status:404})});
 const send=async(actor,path,body)=>{const r=await route(new Request(base+path,{method:body===undefined?'GET':'POST',headers:{authorization:actor,origin,'x-csrf-token':actor,'content-type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})}));assert.equal(r.status,200);return r.json()};
 assert.equal((await send(a,'matchmaking/join',{fixtureId:f,requestId:uid(4)})).state,'waiting');
 const pair=await send(b,'matchmaking/join',{fixtureId:f,requestId:uid(5)});
 assert.equal(pair.state,'paired');assert.equal((await send(a,'matchmaking/status',{fixtureId:f})).matchId,pair.matchId);
 assert.equal(await adapters.hasAdmission(a,'turbo',pair.matchId),false);
 const path='matches/'+pair.matchId;
 for(const actor of [a,b]){assert.equal((await send(actor,path+'/join',{})).remaining,9);assert.equal((await send(actor,path+'/join',{})).remaining,9)}
 const av=await send(a,path),bv=await send(b,path);assert.equal(av.sessionScope,a);assert.equal(bv.sessionScope,b);assert.equal(av.hand.length,0);assert.equal(bv.hand.length,0);for(const actor of [a,b]){const snapshot=store.load(pair.matchId);store.append(pair.matchId,snapshot.revision,{id:'draw-'+actor,kind:'draw',timestamp:100000,seed:'qa-draw-'+actor,payload:{actorId:actor}})}const liveA=await send(a,path),liveB=await send(b,path);assert.ok(liveA.hand.length&&liveB.hand.length);assert.ok(liveA.hand.every(c=>c.ownerId===a));assert.ok(liveB.hand.every(c=>c.ownerId===b));assert.equal(liveA.hand.some(x=>liveB.hand.some(y=>x.id===y.id)),false);
 assert.equal(store.db.prepare('select count(*) as n from matches').get().n,1);
 }finally{store.close();await db.close()}
});
