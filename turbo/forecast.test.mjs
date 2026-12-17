import test from 'node:test';
import assert from 'node:assert/strict';
import {forecast,backtest} from './forecast.mjs';
const rows=Array.from({length:7},(_,i)=>({id:String(i),timestamp:i*86400000,status:'final',complete:true,points:20,minutes:40,preMatchExpectedMinutes:40}));
test('constant rate scales with expected minutes',()=>{const r=forecast(rows,{asOf:8*86400000,expectedMinutes:80});assert.ok(Math.abs(r.prediction-40)<1e-10);assert.ok(r.volatility<1e-10)});
test('future and incomplete observations excluded',()=>{const r=forecast([...rows,{id:'x',timestamp:1,status:'final',complete:false,points:999,minutes:80}],{asOf:5*86400000,expectedMinutes:40});assert.equal(r.sample,5);assert.ok(Math.abs(r.prediction-20)<1e-10)});
test('insufficient sample returns null',()=>assert.equal(forecast(rows,{asOf:2*86400000,expectedMinutes:40}).prediction,null));
test('chronological backtest',()=>{const r=backtest(rows,{});assert.equal(r.predictions.length,2);assert.ok(r.mae<1e-10)});
test('invalid input and duplicate IDs rejected',()=>{assert.throws(()=>forecast(rows,{asOf:1,expectedMinutes:-1}));assert.throws(()=>forecast([...rows,rows[0]],{asOf:1,expectedMinutes:40}))});
