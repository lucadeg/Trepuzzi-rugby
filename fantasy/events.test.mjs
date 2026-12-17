import test from 'node:test';import assert from 'node:assert/strict';import {createEventBus,validateNotifications} from './events.mjs';
test('dispatch and unsubscribe',()=>{const b=createEventBus();let count=0;const off=b.subscribe('team.changed',()=>count++);b.emit('team.changed',1);off();b.emit('team.changed',2);assert.equal(count,1)});
test('listener exception isolated',()=>{let errors=0,calls=0;const b=createEventBus(()=>errors++);b.subscribe('market.changed',()=>{throw Error('fixture')});b.subscribe('market.changed',()=>calls++);b.emit('market.changed',1);assert.equal(errors,1);assert.equal(calls,1)});
test('reject unknown event',()=>assert.throws(()=>createEventBus().emit('unknown',1)));
test('reject negative version',()=>assert.throws(()=>createEventBus().emit('team.changed',-1)));
const n={id:'fixture',message:'fixture',read:false,createdAt:'2026-01-01T00:00:00Z'};
test('reject duplicate notification',()=>assert.throws(()=>validateNotifications([n,n])));
test('reject invalid date',()=>assert.throws(()=>validateNotifications([{...n,createdAt:'invalid'}])));
test('sort without mutating input',()=>{const a=[n,{...n,id:'new',createdAt:'2026-02-01T00:00:00Z'}];assert.equal(validateNotifications(a)[0].id,'new');assert.equal(a[0].id,'fixture')});
