import test from 'node:test';
import assert from 'node:assert/strict';
import {createMaintenanceScheduler} from '../engine/maintenance-scheduler.mjs';
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const base={run:async()=>1,onResult:()=>{},onError:()=>{},intervalMs:1000};
test('invalid config',()=>assert.throws(()=>createMaintenanceScheduler({...base,intervalMs:0}),/INVALID_SCHEDULER_CONFIG/));
test('start and stop',async()=>{const s=createMaintenanceScheduler(base);assert.equal(s.start(),true);assert.equal(s.start(),false);assert.equal(s.running,true);await s.stop();assert.equal(s.running,false);});
test('stop waits for inflight',async()=>{let release,started;const ready=new Promise(r=>started=r);const s=createMaintenanceScheduler({...base,run:()=>{started();return new Promise(r=>release=r)}});s.start();try{await ready;let done=false;const stopped=s.stop().then(()=>done=true);await delay(20);assert.equal(done,false);release(1);await stopped;assert.equal(done,true);}finally{release?.(1);await s.stop();}});
test('error recovery',async()=>{let calls=0,errors=0;let finish;const done=new Promise(r=>finish=r);const s=createMaintenanceScheduler({...base,run:async()=>{if(++calls===1)throw Error('offline');return 2},onError:()=>{errors++},onResult:n=>finish(n)});s.start();try{assert.equal(await done,2);assert.equal(errors,1);}finally{await s.stop();}});
