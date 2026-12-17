import test from 'node:test';
import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';
import {createConnectivityManager} from './connectivity.mjs';
test('offline hint skips probe',async()=>{
 let calls=0;
 const m=createConnectivityManager({target:null,isOnline:()=>false,probe:async()=>{calls++;return true}});
 assert.equal(await m.verify(),false);
 assert.equal(m.snapshot().phase,'offline');assert.equal(calls,0);m.dispose();
});
test('online hint requires explicit successful probe',async()=>{
 const m=createConnectivityManager({target:null,isOnline:()=>true,probe:async()=>false});
 assert.equal(await m.verify(),false);assert.equal(m.snapshot().phase,'unavailable');m.dispose();
});
test('successful verification publishes immutable state transitions',async()=>{
 const m=createConnectivityManager({target:null,probe:async()=>true});
 const phases=[];m.subscribe(s=>phases.push(s.phase));
 assert.equal(await m.verify(),true);assert.deepEqual(phases,['checking','reachable']);assert.ok(Object.isFrozen(m.snapshot()));m.dispose();
});
test('new verification fences stale response',async()=>{
 let release,calls=0;
 const m=createConnectivityManager({target:null,probe:()=>++calls===1?new Promise(r=>release=r):Promise.resolve(false)});
 const first=m.verify();await Promise.resolve();const second=m.verify();
 assert.equal(await first,false);assert.equal(await second,false);release(true);
 await Promise.resolve();assert.equal(m.snapshot().phase,'unavailable');m.dispose();
});
test('offline event aborts in-flight verification',async()=>{
 const target=new EventTarget();let release,online=true;
 const m=createConnectivityManager({target,isOnline:()=>online,probe:()=>new Promise(r=>release=r)});
 const pending=m.verify();await Promise.resolve();online=false;target.dispatchEvent(new Event('offline'));
 assert.equal(await pending,false);release(true);assert.equal(m.snapshot().phase,'offline');m.dispose();
});
test('timeout fences probe that ignores abort',async()=>{
 const m=createConnectivityManager({target:null,timeoutMs:100,probe:async()=>{await delay(200);return true}});
 assert.equal(await m.verify(),false);assert.equal(m.snapshot().phase,'unavailable');await delay(150);assert.equal(m.snapshot().phase,'unavailable');m.dispose();
});
test('dispose removes event listeners and aborts active probe',async()=>{
 const target=new EventTarget();let calls=0;
 const m=createConnectivityManager({target,probe:async()=>{calls++;await delay(20);return true}});
 const pending=m.verify();await Promise.resolve();m.dispose();
 assert.equal(await pending,false);target.dispatchEvent(new Event('online'));
 assert.equal(await m.verify(),false);assert.equal(calls,1);
});
test('subscriber failure does not prevent verification',async()=>{
 const errors=[],phases=[];
 const m=createConnectivityManager({target:null,probe:async()=>true,onError:e=>errors.push(e)});
 m.subscribe(()=>{throw Error('subscriber')});m.subscribe(s=>phases.push(s.phase));
 assert.equal(await m.verify(),true);assert.equal(errors.length,2);assert.deepEqual(phases,['checking','reachable']);m.dispose();
});
