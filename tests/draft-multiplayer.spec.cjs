const {test,expect}=require('@playwright/test');
const fs=require('node:fs'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../fantasy/draft-room.mjs'),'utf8');
test('two isolated browser sessions synchronize draft picks',async({browser})=>{
 const contexts=await Promise.all([browser.newContext(),browser.newContext()]);
 let turn=0;const picks=[];const players=[{id:'p',name:'Alpha',price:10},{id:'q',name:'Beta',price:20}];
 try{
 const pages=await Promise.all(contexts.map(c=>c.newPage()));
 for(let i=0;i<2;i++){
 await pages[i].route('https://draft.test/**',async route=>{
 const url=new URL(route.request().url());
 if(url.pathname==='/room.mjs')return route.fulfill({contentType:'text/javascript',body:source});
 if(url.pathname==='/api/draft')return route.fulfill({json:{id:'league',name:'QA Draft',sessionScope:'scope'+i,configured:true,complete:turn===2,version:turn,nextPick:turn+1,currentTeamId:['a','b'][turn],canPick:turn===i,serverTime:new Date().toISOString(),deadline:new Date(Date.now()+30000).toISOString(),teams:['a','b'].map((id,j)=>({id,name:id,mine:i===j,balance:100-(picks[j]?.price??0)})),players:players.filter(p=>!picks.some(x=>x.id===p.id)),history:picks.map((p,j)=>({...p,teamId:['a','b'][j]}))}});
 if(url.pathname==='/pick'){const p=route.request().postDataJSON();if(turn!==i||p.version!==turn||picks.some(x=>x.id===p.playerId))return route.fulfill({status:409});const player=players.find(x=>x.id===p.playerId);if(!player)return route.fulfill({status:400});picks.push(player);turn++;return route.fulfill({json:{ok:true,version:turn}})}
 return route.fulfill({contentType:'text/html',body:'<main id="room"></main><script type="module">import {renderDraftRoom} from "/room.mjs";renderDraftRoom(document.querySelector("#room"),{item:{id:"league"},base:location.origin+"/api",sessionScope:"scope'+i+'",actions:{pickDraft:async(leagueId,teamId,playerId,version)=>{const r=await fetch("/pick",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({leagueId,teamId,playerId,version})});if(!r.ok)throw Error("Conflict");return r.json()}}})</script>'});
 });await pages[i].goto('https://draft.test/');
 }
 const [a,b]=pages;await expect(a.getByRole('button',{name:'Seleziona'}).first()).toBeEnabled();await expect(b.getByRole('button',{name:'Seleziona'}).first()).toBeDisabled();
 await a.getByRole('article').filter({hasText:'Alpha'}).getByRole('button').click();
 await expect(b.getByRole('article').filter({hasText:'Alpha'})).toHaveCount(0,{timeout:7000});
 await expect(b.getByRole('article').filter({hasText:'Beta'}).getByRole('button')).toBeEnabled();
 await b.getByRole('article').filter({hasText:'Beta'}).getByRole('button').click();
 await expect(a.getByText('Draft concluso',{exact:true})).toBeVisible({timeout:7000});
 await expect(b.getByText('Draft concluso',{exact:true})).toBeVisible();
 expect(picks.map(p=>p.id)).toEqual(['p','q']);
 }finally{await Promise.all(contexts.map(c=>c.close()))}
});
