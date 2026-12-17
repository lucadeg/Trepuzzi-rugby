import test from 'node:test';
import assert from 'node:assert/strict';
import {createFantasyApplication} from './fantasy-app.mjs';
import {createServer as probeServer} from 'node:net';
import {tmpdir} from 'node:os';
const cfg={origin:'http://127.0.0.1:8080',root:tmpdir(),query:async()=>({rows:[]}),verifyIdentity:async()=>null,resolveTeam:async()=>null,sessionSecret:Buffer.alloc(32,7)};
test('requires explicit adapters',()=>{for(const key of ['query','verifyIdentity','resolveTeam'])assert.throws(()=>createFantasyApplication({...cfg,[key]:null}),/Missing application adapters/)});
test('rejects short secret',()=>assert.throws(()=>createFantasyApplication({...cfg,sessionSecret:Buffer.alloc(8)}),/Invalid session context/));
test('application exposes real runtime and denies unauthenticated requests',async()=>{const p=probeServer();await new Promise(r=>p.listen(0,'127.0.0.1',r));const port=p.address().port;await new Promise(r=>p.close(r));const origin='http://127.0.0.1:'+port;let calls=0;const app=createFantasyApplication({...cfg,origin,query:async()=>{calls++;return {rows:[]}}});try{await new Promise((r,j)=>{app.server.once('error',j);app.server.listen(port,'127.0.0.1',r)});const result=await fetch(origin+'/api/fantasy/teams');assert.equal(result.status,401);assert.equal(calls,0);assert.equal(result.headers.get('cache-control'),'no-store');assert.equal(typeof app.store.issue,'function');assert.equal(typeof app.security.authenticate,'function');}finally{if(app.server.listening)await new Promise(r=>app.server.close(r))}});
