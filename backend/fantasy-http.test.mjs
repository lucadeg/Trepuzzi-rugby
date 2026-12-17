import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createFantasyServer} from './fantasy-http.mjs';
test('native HTTP routing and static security',async()=>{
 const root=await mkdtemp(join(tmpdir(),'fantasy-http-'));let server;
 try{
 await mkdir(join(root,'fantasy'));await mkdir(join(root,'area-riservata','academy'),{recursive:true});await writeFile(join(root,'area-riservata','academy','index.html'),'<html><head></head><body>Academy</body></html>');await writeFile(join(root,'fantasy','academy-bank.mjs'),'answers');await writeFile(join(root,'fantasy','academy-metadata.mjs'),'metadata');await mkdir(join(root,'backend'));await mkdir(join(root,'fantasy','server'));await writeFile(join(root,'fantasy','server','private.mjs'),'server-only');await writeFile(join(root,'fantasy','index.html'),'<html><head></head><body><h1>Fantasy</h1></body></html>');await writeFile(join(root,'fantasy','hidden.test.mjs'),'secret');await writeFile(join(root,'backend','secret.mjs'),'secret');
 // Reserve an ephemeral loopback port before configuring the exact allowed origin.
 const {createServer}=await import('node:net');const probe=createServer();await new Promise(r=>probe.listen(0,'127.0.0.1',r));const port=probe.address().port;await new Promise(r=>probe.close(r));const origin='http://127.0.0.1:'+port;
 server=createFantasyServer({origin,root,handle:async req=>{const h=new Headers({'content-type':'application/json'});h.append('set-cookie','a=1; Path=/');h.append('set-cookie','b=2; Path=/');return new Response(JSON.stringify({method:req.method,body:await req.text()}),{headers:h})}});
 await new Promise((r,j)=>{server.once('error',j);server.listen(port,'127.0.0.1',r)});
 const page=await fetch(origin+'/fantasy/');assert.equal(page.status,200);assert.equal(await page.text(),'<html><head><meta name="fantasy-api" content="/api/fantasy"></head><body><h1>Fantasy</h1></body></html>');assert.ok(page.headers.get('content-security-policy'));assert.equal(page.headers.get('x-frame-options'),'DENY');
 assert.equal((await fetch(origin+'/backend/secret.mjs')).status,404);assert.equal((await fetch(origin+'/fantasy/academy-bank.mjs')).status,404);assert.equal((await fetch(origin+'/fantasy/academy%2Dbank.mjs')).status,404);assert.equal((await fetch(origin+'/fantasy/academy-metadata.mjs')).status,200);const academy=await fetch(origin+'/area-riservata/academy/');assert.equal(academy.status,200);assert.match(await academy.text(),/name="fantasy-api"/);
 assert.equal((await fetch(origin+'/fantasy/server/private.mjs')).status,404);
 assert.equal((await fetch(origin+'/fantasy/server%2Fprivate.mjs')).status,404);
 assert.equal((await fetch(origin+'/fantasy/hidden.test.mjs')).status,404);
 assert.equal((await fetch(origin+'/fantasy/',{method:'POST'})).status,405);
 const api=await fetch(origin+'/api/fantasy/test',{method:'POST',body:'hello'});assert.deepEqual(await api.json(),{method:'POST',body:'hello'});assert.equal(api.headers.getSetCookie().length,2);
 const head=await fetch(origin+'/fantasy/',{method:'HEAD'});assert.equal(head.status,200);assert.equal(await head.text(),'');
 }finally{if(server?.listening)await new Promise(r=>server.close(r));await rm(root,{recursive:true,force:true})}
});
