import test from 'node:test';
import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {readFile} from 'node:fs/promises';
import {createVerifiedPublicIdentity,createPublicAuthProvider} from './treputium-public-identity.mjs';
import {createPublicAuthRoute} from './treputium-public-auth.mjs';
const a='00000000-0000-4000-8000-000000000001',b='00000000-0000-4000-8000-000000000002',origin='https://game.example.test';
const user={id:a,is_anonymous:false,email:'qa@example.test',email_confirmed_at:'2026-12-17T00:00:00Z',user_metadata:{role:'admin'}};
test('verified identity provisions fan only, never overwrites existing role, denies unverified identities',async()=>{
 const db=new PGlite();
 try{
 await db.exec('create role anon;create role authenticated;create role fantasy_api;create schema auth;create table auth.users(id uuid primary key);');
 await db.exec(await readFile(new URL('./fantasy_league_core.sql',import.meta.url),'utf8'));
 await db.exec('grant usage on schema fantasy to fantasy_api;create policy api_server on fantasy.profiles for select to fantasy_api using(true);grant select on fantasy.profiles to fantasy_api;');
 await db.exec(await readFile(new URL('./treputium_public_fan.sql',import.meta.url),'utf8'));
 await db.query('insert into auth.users values($1),($2)',[a,b]);await db.query("insert into fantasy.profiles(user_id,display_name,role) values($1,'Existing Player','player')",[b]);
 await db.exec('set role authenticated');await assert.rejects(db.query("select fantasy.provision_public_fan($1,'Attacker')",[a]),/permission denied/);await db.exec('reset role;set role fantasy_api');
 let current=user;const verify=createVerifiedPublicIdentity({getUser:async()=>current,query:(sql,args)=>db.query(sql,args)});
 for(const invalid of [{...user,email_confirmed_at:null},{...user,is_anonymous:true},{...user,id:'invalid'},null]){current=invalid;assert.equal(await verify('proof'),null)}
 assert.equal((await db.query('select count(*)::int as n from fantasy.profiles where user_id=$1',[a])).rows[0].n,0);
 current=user;assert.equal(await verify('proof'),a);assert.equal(await verify('proof'),a);
 const rows=(await db.query('select role,display_name from fantasy.profiles where user_id=$1',[a])).rows;assert.equal(rows.length,1);assert.equal(rows[0].role,'fan');assert.match(rows[0].display_name,/^Giocatore [a-f0-9]{16}$/);
 current={...user,id:b};assert.equal(await verify('proof'),b);assert.equal((await db.query('select role from fantasy.profiles where user_id=$1',[b])).rows[0].role,'player');
 }finally{await db.close()}
});
test('public auth route fails closed; origin, rate and CAPTCHA input; cookies only',async()=>{
 let registered=0,issued=0,allowed=true;
 const opts={origin,security:{authenticate:async()=>null},store:{issue:async proof=>{assert.equal(proof,'proof');issued++;return {cookie:'session=private; HttpOnly',csrfCookie:'csrf=private; HttpOnly'}}},provider:{register:async()=>{registered++},password:async()=> 'proof'},allowAttempt:async()=>allowed,handle:()=>new Response('fallback')};
 const valid={email:'qa@example.test',password:'long-password-123',captchaToken:'captcha'};
 const send=(handler,path,body=valid,headers={})=>handler(new Request(origin+'/api/fantasy/auth/'+path,{method:'POST',headers:{origin,'content-type':'application/json',...headers},body:JSON.stringify(body)}));
 assert.equal((await send(createPublicAuthRoute(opts),'register')).status,503);
 const h=createPublicAuthRoute({...opts,enabled:true});
 assert.equal((await send(h,'register',{...valid,role:'admin'})).status,400);
 assert.equal((await send(h,'register',{...valid,captchaToken:''})).status,400);
 assert.equal((await send(h,'register',valid,{origin:'https://other.invalid'})).status,403);
 allowed=false;assert.equal((await send(h,'register')).status,429);allowed=true;assert.equal(registered,0);
 const reg=await send(h,'register');assert.equal(reg.status,202);assert.deepEqual(await reg.json(),{accepted:true});assert.equal(registered,1);
 const login=await send(h,'password');assert.equal(login.status,200);assert.equal(login.headers.getSetCookie().length,2);assert.deepEqual(await login.json(),{ok:true});assert.equal(issued,1);
});
test('provider refuses auto-confirmation and never forwards role metadata',async()=>{
 let payload;const provider=createPublicAuthProvider({url:'https://qa.supabase.co',publishableKey:'sb_publishable_qa',fetcher:async(url,opts)=>{payload=JSON.parse(opts.body);return new Response(JSON.stringify({access_token:'unexpected'}),{status:200})}});
 await assert.rejects(provider.register({email:'qa@example.test',password:'password',captchaToken:'captcha',role:'admin'}),/EMAIL_CONFIRMATION_REQUIRED/);
 assert.equal(Object.hasOwn(payload,'role'),false);assert.equal(payload.gotrue_meta_security.captcha_token,'captcha');
});
