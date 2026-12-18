import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawn} from 'node:child_process';
import {MatchStore} from './store.mjs';
import {MatchmakingQueue} from './matchmaking-queue.mjs';
import {ScheduledMatchService} from './scheduled-match.mjs';
import {PublicMatchmakingService} from './public-matchmaking.mjs';
import {fileURLToPath} from 'node:url';
const uuid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const actor=uuid(1),opponent=uuid(2),fixtureId=uuid(3),requestId=uuid(4);
const fixture=()=>({id:fixtureId,status:'scheduled',kickoff:100000,sourceUri:'https://fixture.example.test/match',home:{clubId:uuid(10),players:Array.from({length:23},(_,i)=>({id:uuid(100+i),number:i+1,starter:i<15,verified:true,eligible:true}))},away:{clubId:uuid(11),players:Array.from({length:23},(_,i)=>({id:uuid(200+i),number:i+1,starter:i<15,verified:true,eligible:true}))}});
if(process.argv[2]==='worker'){
 const store=new MatchStore(process.argv[3]);
 try{
 const queue=new MatchmakingQueue(store.db,{clock:()=>1000});
 const scheduled=new ScheduledMatchService(store,{loadFixture:async()=>fixture(),eligibleOpponent:async()=>false,clock:()=>1000});
 const service=new PublicMatchmakingService({queue,scheduled,eligiblePublicOpponent:async()=>true});
 await service.join(process.argv[4],fixtureId,process.argv[5]);
 }finally{store.close()}
}else test('four independent processes initialize legacy schema and pair once',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'turbo-race-')),path=join(dir,'match.sqlite');
 try{
 const legacy=new MatchStore(path);
 legacy.db.exec("CREATE TABLE matchmaking(actor TEXT NOT NULL,fixture TEXT NOT NULL,request TEXT NOT NULL,expires INTEGER NOT NULL,state TEXT NOT NULL,peer TEXT,PRIMARY KEY(actor,fixture),UNIQUE(actor,request))");legacy.close();
 const run=(a,r)=>new Promise((resolve,reject)=>{const p=spawn(process.execPath,[fileURLToPath(import.meta.url),'worker',path,a,r],{stdio:['ignore','pipe','pipe']});let err='';p.stderr.on('data',d=>err+=d);p.on('error',reject);p.on('close',code=>code===0?resolve():reject(Error('worker '+code+' '+err)))});
 await Promise.all([run(actor,requestId),run(opponent,uuid(5)),run(actor,requestId),run(opponent,uuid(5))]);
 const store=new MatchStore(path);try{const q=new MatchmakingQueue(store.db,{clock:()=>1000}),a=q.status(actor,fixtureId),b=q.status(opponent,fixtureId);assert.equal(a.state,'paired');assert.equal(b.state,'paired');assert.equal(a.match_id,b.match_id);assert.equal(store.db.prepare('select count(*) as n from matches').get().n,1);assert.equal(store.db.prepare('select count(*) as n from challenges').get().n,1);assert.ok(store.load(a.match_id));}finally{store.close()}
 }finally{await rm(dir,{recursive:true,force:true})}
});
