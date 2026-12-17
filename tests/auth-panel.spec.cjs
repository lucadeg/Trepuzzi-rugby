const {test,expect}=require('@playwright/test');
const fs=require('node:fs');
const path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../fantasy/auth-panel.mjs'),'utf8');
async function setup(page,scenario){
 await page.route('https://auth.test/**',async route=>{
 if(new URL(route.request().url()).pathname==='/auth-panel.mjs')return route.fulfill({contentType:'text/javascript',body:source});
 return route.fulfill({contentType:'text/html',body:'<main id="root"></main>'});
 });
 await page.goto('https://auth.test/');
 await page.evaluate(async scenario=>{
 const {renderAuthPanel}=await import('/auth-panel.mjs');
 const controller=new AbortController();window.controller=controller;
 window.calls={status:0,proof:0,login:0,confirmed:0};
 const session={csrf:'fixture',sessionScope:'fixture'};let attempt;
 const client={status:async()=>{window.calls.status++;return scenario==='existing'?session:window.calls.status>1&&['recover','matched','success','mismatch'].includes(scenario)?{...session,loginAttemptId:['matched','success'].includes(scenario)?attempt:'00000000-0000-4000-8000-000000000000'}:null},login:async(proof,id)=>{window.calls.login++;attempt=id;if(!['success','mismatch'].includes(scenario))throw Error('network')}};
 const acquireProof=scenario==='disabled'?undefined:async()=>{window.calls.proof++;if(scenario==='cancel')return new Promise(resolve=>{window.finishProof=resolve});return 'fixture'};
 renderAuthPanel(document.querySelector('#root'),{client,acquireProof,signal:controller.signal,onAuthenticated:()=>{window.calls.confirmed++}});
 },scenario);
}
test('missing provider disables login',async({page})=>{await setup(page,'disabled');await expect(page.getByRole('button')).toBeDisabled()});
test('existing session avoids provider and login',async({page})=>{await setup(page,'existing');await page.getByRole('button').click();await expect(page.getByRole('status')).toHaveText('Sessione già attiva.');expect(await page.evaluate(()=>window.calls)).toEqual({status:1,proof:0,login:0,confirmed:1})});
test('uncertain login does not accept ambiguous identity',async({page})=>{await setup(page,'recover');await page.getByRole('button').click();await expect(page.getByRole('status')).toContainText('identità del nuovo accesso non confermata');expect(await page.evaluate(()=>window.calls)).toEqual({status:2,proof:1,login:1,confirmed:0})});
test('failed login does not authenticate',async({page})=>{await setup(page,'failure');await page.getByRole('button').click();await expect(page.getByRole('status')).toContainText('Accesso non confermato');expect(await page.evaluate(()=>window.calls.confirmed)).toBe(0)});
test('late proof after cancellation cannot trigger login',async({page})=>{await setup(page,'cancel');await page.getByRole('button').click();await expect.poll(()=>page.evaluate(()=>typeof window.finishProof)).toBe('function');await page.evaluate(()=>{window.controller.abort();window.finishProof('fixture')});await expect(page.getByRole('button')).toBeDisabled();expect(await page.evaluate(()=>window.calls.login)).toBe(0)});

test('missing Web Locks disables authentication',async({page})=>{await setup(page,'disabled');await page.evaluate(async()=>{const {renderAuthPanel}=await import('/auth-panel.mjs');const root=document.querySelector('#root');root.replaceChildren();renderAuthPanel(root,{client:{},acquireProof:async()=> 'fixture',locks:null,onAuthenticated:()=>{throw Error('unexpected authentication')}})});await expect(page.getByRole('button')).toBeDisabled()});
test('occupied authentication lock prevents provider calls',async({page})=>{await setup(page,'existing');await page.evaluate(async()=>{const {renderAuthPanel}=await import('/auth-panel.mjs');const root=document.querySelector('#root');root.replaceChildren();renderAuthPanel(root,{client:{status:async()=>{window.calls.status++}},acquireProof:async()=>{window.calls.proof++;return 'fixture'},locks:{request:async(name,options,callback)=>callback(null)},onAuthenticated:()=>{window.calls.confirmed++}})});await page.getByRole('button').click();await expect(page.getByRole('status')).toContainText('Accesso non confermato');expect(await page.evaluate(()=>window.calls)).toEqual({status:0,proof:0,login:0,confirmed:0})});

test('uncertain login recovers only matching attempt',async({page})=>{await setup(page,'matched');await page.getByRole('button').click();await expect(page.getByRole('status')).toHaveText('Accesso recuperato e verificato.');expect(await page.evaluate(()=>window.calls.confirmed)).toBe(1)});
test('successful login confirms matching attempt',async({page})=>{await setup(page,'success');await page.getByRole('button').click();await expect(page.getByRole('status')).toHaveText('Accesso confermato.');expect(await page.evaluate(()=>window.calls.confirmed)).toBe(1)});
test('successful login rejects mismatched attempt',async({page})=>{await setup(page,'mismatch');await page.getByRole('button').click();await expect(page.getByRole('status')).toContainText('Accesso non confermato');expect(await page.evaluate(()=>window.calls.confirmed)).toBe(0)});

test('real Web Locks serialize login between two tabs',async({context,page})=>{
 await setup(page,'cancel');const second=await context.newPage();await setup(second,'existing');
 await page.getByRole('button').click();
 await expect.poll(()=>page.evaluate(()=>typeof window.finishProof)).toBe('function');
 await second.getByRole('button').click();
 await expect(second.getByRole('status')).toContainText('Accesso non confermato');
 expect(await second.evaluate(()=>window.calls)).toEqual({status:0,proof:0,login:0,confirmed:0});
 await page.evaluate(()=>{window.controller.abort();window.finishProof('fixture')});
 await expect.poll(()=>page.evaluate(async()=>{const state=await navigator.locks.query();return state.held.some(lock=>lock.name==='trepuzzi-fantasy-auth-v1')})).toBe(false);
 await second.getByRole('button').click();
 await expect(second.getByRole('status')).toHaveText('Sessione già attiva.');
 expect(await second.evaluate(()=>window.calls)).toEqual({status:1,proof:0,login:0,confirmed:1});
 expect(await page.evaluate(()=>window.calls.login)).toBe(0);
});
