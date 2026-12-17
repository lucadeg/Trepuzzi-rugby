// Run only with an isolated, in-memory QA database. No production credentials.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createServer} from 'node:net';
import {randomBytes,randomUUID} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {PGlite} from '@electric-sql/pglite';
import {createFantasyApplication} from './fantasy-app.mjs';
const migrations=['league_core','gameplay','market','lineups','league_join','competitions','invites','reconciliation','scoring','social','sessions','api_role','invite_transactions'];
test('HTTP session lifecycle with isolated database and restricted server role',async t=>{
 const db=new PGlite();let app;
 try{
 await db.exec('create role anon; create role authenticated; create schema auth; create table auth.users(id uuid primary key);');
 for(const name of migrations)await db.exec(await readFile(new URL('./fantasy_'+name+'.sql',import.meta.url),'utf8'));
 const user=randomUUID(),champ=randomUUID(),league=randomUUID(),team=randomUUID();
 const weights={try:5,conversion:2,penalty:3,dropGoal:3,yellowCard:-2,redCard:-5,tackle:1,assist:1};
 await db.query('insert into auth.users(id) values($1)',[user]);
 await db.query("insert into fantasy.profiles(user_id,display_name,role) values($1,'QA User','fan')",[user]);
 await db.query("insert into fantasy.championships(id,name,season,source_url) values($1,'QA Championship','2026','https://example.test')",[champ]);
 await db.query("insert into fantasy.leagues(id,owner_id,name,mode,budget,max_roster,lineup_size,max_teams,weights) values($1,$2,'QA League','classic',100,20,1,10,$3::jsonb)",[league,user,JSON.stringify(weights)]);
 await db.query("insert into fantasy.teams(id,league_id,owner_id,name,balance) values($1,$2,$3,'QA Team',100)",[team,league,user]);
 await db.exec('set role fantasy_api');
 assert.equal((await db.query('select current_user as role')).rows[0].role,'fantasy_api');
 const probe=createServer();await new Promise(r=>probe.listen(0,'127.0.0.1',r));const port=probe.address().port;await new Promise(r=>probe.close(r));
 const origin='http://127.0.0.1:'+port,identity=randomBytes(32).toString('base64url');
 app=createFantasyApplication({origin,root:fileURLToPath(new URL('..',import.meta.url)),query:(sql,args)=>db.query(sql,args),verifyIdentity:async p=>p===identity?user:null,resolveTeam:async u=>u===user?team:null,sessionSecret:randomBytes(32),allowLogin:async()=>true});
 await new Promise((resolve,reject)=>{app.server.once('error',reject);app.server.listen(port,'127.0.0.1',resolve)});
 const post=(path,payload,headers={})=>fetch(origin+'/api/fantasy/'+path,{method:'POST',headers:{origin,'content-type':'application/json',...headers},body:JSON.stringify(payload)});
 const login=await post('auth/login',{proof:identity});
 assert.equal(login.status,200);
 const cookies=login.headers.getSetCookie();
 assert.equal(cookies.length,2);
 assert.ok(cookies.every(c=>c.includes('Secure')&&c.includes('HttpOnly')&&c.includes('SameSite=Strict')));
 // Explicit QA cookie forwarding over loopback; browser Secure-cookie behavior requires separate HTTPS E2E.
 const cookie=cookies.map(c=>c.split(';')[0]).join('; ');
 const get=()=>fetch(origin+'/api/fantasy/players',{headers:{cookie}});
 const initial=await get();assert.equal(initial.status,200);
 const data=await initial.json();assert.equal(data.team.id,team);assert.ok(data.csrf&&data.sessionScope);
 const headers={cookie,'x-csrf-token':data.csrf,'idempotency-key':randomUUID(),'if-match':'"0"'};
 const payload={name:'QA HTTP Competition',mode:'classic',championships:[champ],rules:{budget:100,maxRoster:20,lineupSize:1},maxTeams:10,weights};
 const created=await post('leagues/create',payload,headers);assert.equal(created.status,200);
 const receipt=await created.json();assert.equal((await db.query('select count(*)::int as n from fantasy.leagues where id=$1',[receipt.leagueId])).rows[0].n,1);
 const replay=await post('leagues/create',payload,headers);assert.equal(replay.status,200);assert.deepEqual(await replay.json(),receipt);
 const rejected=await post('auth/logout',{}, {cookie});assert.equal(rejected.status,403);assert.equal((await get()).status,200);
 const logout=await post('auth/logout',{},headers);assert.equal(logout.status,200);assert.equal(logout.headers.getSetCookie().length,2);assert.ok(logout.headers.getSetCookie().every(c=>c.includes('Max-Age=0')));
 assert.equal((await get()).status,401);assert.equal((await post('leagues/create',payload,headers)).status,401);
 assert.equal((await db.query('select count(*)::int as n from fantasy.sessions where user_id=$1 and revoked_at is not null',[user])).rows[0].n,1);
 }finally{if(app?.server.listening)await new Promise(r=>app.server.close(r));await db.close()}
});
