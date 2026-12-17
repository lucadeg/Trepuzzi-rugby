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
