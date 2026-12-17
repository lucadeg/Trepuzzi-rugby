const {test,expect}=require('@playwright/test');
const fs=require('node:fs'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../fantasy/draft-room.mjs'),'utf8');
const css=fs.readFileSync(path.join(__dirname,'../fantasy/game.css'),'utf8');
for(const viewport of [{width:360,height:800},{width:768,height:1024},{width:1440,height:900}]){
 test('draft room lifecycle '+viewport.width,async({page})=>{
 await page.setViewportSize(viewport);
 let calls=0,picks=0,expired=false;
 await page.route('https://draft.test/**',async route=>{
 const url=new URL(route.request().url());
 if(url.pathname==='/draft-room.mjs')return route.fulfill({contentType:'text/javascript',body:source});
 if(url.pathname==='/game.css')return route.fulfill({contentType:'text/css',body:css});
 if(url.pathname==='/api/draft'){calls++;return route.fulfill({status:expired?401:200,json:{id:'league',name:'QA Draft',sessionScope:'qa',configured:true,complete:false,version:0,nextPick:1,currentTeamId:'a',canPick:true,serverTime:new Date().toISOString(),deadline:new Date(Date.now()+30000).toISOString(),teams:[{id:'a',name:'A',mine:true,balance:100},{id:'b',name:'B',mine:false,balance:100}],players:[{id:'p',name:'Alpha',price:10},{id:'q',name:'Beta',price:200}],history:[]}})}
 return route.fulfill({contentType:'text/html',body:'<meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/game.css"><main id="room"></main><script type="module">import {renderDraftRoom} from "/draft-room.mjs";window.picks=0;renderDraftRoom(document.querySelector("#room"),{item:{id:"league"},base:location.origin+"/api",sessionScope:"qa",actions:{pickDraft:async()=>{window.picks++}},onAuthLost:()=>{window.authLost=true}})</script>'});
 });
 await page.goto('https://draft.test/');
 const search=page.getByRole('searchbox',{name:'Cerca giocatore'});
 await expect(search).toBeVisible();
 await expect(page.getByRole('button',{name:'Seleziona'}).nth(1)).toBeDisabled();
 await search.fill('Alpha');
 await expect(page.getByRole('button',{name:'Seleziona'})).toHaveCount(1);
 await expect.poll(()=>calls,{timeout:6000}).toBeGreaterThan(1);
 await expect(search).toHaveValue('Alpha');
 await expect(search).toBeFocused();
 await page.getByRole('button',{name:'Seleziona'}).click();
 await expect.poll(()=>page.evaluate(()=>window.picks)).toBe(1);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
 expired=true;
 await expect.poll(()=>page.evaluate(()=>window.authLost),{timeout:8000}).toBe(true);
 await expect(search).toHaveCount(0);
 const stopped=calls;await page.waitForTimeout(3300);expect(calls).toBe(stopped);
 });
}
