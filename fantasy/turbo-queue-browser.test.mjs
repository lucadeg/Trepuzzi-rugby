import test from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
const fixture='00000000-0000-4000-8000-000000000003',match='a'.repeat(48);
test('browser restores pending queue after reload without another join',async()=>{
let joins=0,checks=0,request,paired=false;
const server=createServer(async(req,res)=>{
const path=new URL(req.url,'http://localhost').pathname;
try{
if(path.startsWith('/api/fantasy/turbo/')){
let body='';for await(const chunk of req)body+=chunk;
const input=body?JSON.parse(body):{};
let data;
if(path.endsWith('/session'))data={csrf:'test-csrf',sessionScope:'browser-test',challengesEnabled:false,matchmakingEnabled:true};
else if(path.endsWith('/options'))data={fixtures:[{id:fixture,home:'Casa',away:'Trasferta',kickoff:Date.now()+3600000}],opponents:[]};
else if(path.endsWith('/join')){joins++;request=input.requestId;data={state:'waiting',expires:Date.now()+300000,matchId:null}}
else if(path.endsWith('/status')){checks++;data={state:paired?'paired':'waiting',expires:Date.now()+300000,matchId:paired?match:null}}
else throw Error('unexpected route');
res.setHeader('content-type','application/json');res.end(JSON.stringify(data));return;
}
if(!['/turbo.html','/turbo-ui.mjs','/turbo-client.mjs','/game.css'].includes(path))throw Error('not found');
let content=await readFile('fantasy'+path,'utf8');
if(path.endsWith('.html'))content=content.replace('<head>','<head><meta name="fantasy-api" content="/api/fantasy">');
res.setHeader('content-type',path.endsWith('.html')?'text/html':path.endsWith('.css')?'text/css':'text/javascript');res.end(content);
}catch{res.statusCode=404;res.end()}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
try{browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHANNEL});const page=await browser.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('http://127.0.0.1:'+server.address().port+'/turbo.html');await page.locator('#queue-start').click();await page.getByText('Ricerca in corso.',{exact:true}).waitFor();assert.equal(joins,1);assert.ok(request);await page.reload();await page.getByText('Ricerca in corso.',{exact:true}).waitFor();assert.equal(joins,1);assert.ok(checks>=1);paired=true;await page.getByText('Avversario trovato. Premi Entra nella partita.').waitFor({timeout:10000});assert.equal(await page.locator('#match-id').inputValue(),match);assert.deepEqual(errors,[]);assert.equal(await page.evaluate(()=>sessionStorage.length),0)}finally{await browser?.close();await new Promise(r=>server.close(r))}
});
