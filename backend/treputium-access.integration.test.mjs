import test from 'node:test';
import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {readFile} from 'node:fs/promises';
const migration=async(db,name)=>db.exec(await readFile(new URL('./'+name+'.sql',import.meta.url),'utf8'));
test('isolated DB: inactive catalogue, quota, replay, paid isolation and privileges',async()=>{
 const db=new PGlite();
 try{
 await db.exec("create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select null::uuid$$;");
 await migration(db,'community_memberships');await migration(db,'treputium_access');
 const u='00000000-0000-4000-8000-000000000001',v='00000000-0000-4000-8000-000000000002';
 await db.query('insert into auth.users values($1),($2)',[u,v]);
 const catalogue=(await db.query("select price_cents,active from public.membership_plans where slug like 'treputium-%' order by price_cents")).rows;
 assert.equal(catalogue.length,10);assert.ok(catalogue.every(p=>!p.active));assert.deepEqual(catalogue.map(p=>p.price_cents),[999,999,999,999,2999,9590,9590,9590,9590,28790]);
 await db.exec('set role authenticated');
 await assert.rejects(db.query("select treputium.admit_match($1,'turbo','forbidden')",[u]),/permission denied/);
 await db.exec('reset role;set role service_role');
 const admit=async(user,category,id)=>(await db.query('select treputium.admit_match($1,$2,$3) as result',[user,category,id])).rows[0].result;
 for(let i=0;i<10;i++){const r=await admit(u,i%2?'turbo':'fantasy','match-'+i);assert.equal(r.allowed,true);assert.equal(r.remaining,9-i)}
 assert.equal((await admit(u,'fantasy','match-0')).replayed,true);
 assert.equal((await admit(u,'turbo','eleventh')).allowed,false);
 assert.equal((await admit(v,'turbo','first')).remaining,9);
 await db.exec('reset role');
 await db.query("insert into public.memberships(user_id,plan_id,status,provider_subscription_id,period_end) select $1,id,'active','qa-turbo',now()+interval '1 month' from public.membership_plans where slug='treputium-turbo-month'",[u]);
 await db.exec('set role service_role');
 assert.equal((await admit(u,'turbo','paid')).paid,true);assert.equal((await admit(u,'fantasy','blocked')).allowed,false);
 await db.exec('reset role');
 await db.query("insert into public.memberships(user_id,plan_id,status,provider_subscription_id,period_end) select $1,id,'active','qa-all',now()+interval '1 month' from public.membership_plans where slug='treputium-all-access-year'",[u]);
 await db.exec('set role service_role');assert.equal((await admit(u,'fantasy','all')).paid,true);
 }finally{await db.close()}
});
