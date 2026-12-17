import test from 'node:test';
import assert from 'node:assert/strict';
import {QUESTIONS} from './academy-catalog.mjs';
import {PATCHES,buildEditorialCandidate} from './academy-editorial-v14.mjs';
const candidate=buildEditorialCandidate(QUESTIONS);
test('preserves all 500 identities and level assignments',()=>{assert.equal(candidate.length,500);assert.deepEqual(candidate.map(q=>[q.id,q.level]),QUESTIONS.map(q=>[q.id,q.level]));assert.equal(new Set(candidate.map(q=>q.id)).size,500)});
test('each level contains 100 questions',()=>{for(let l=1;l<=5;l++)assert.equal(candidate.filter(q=>q.level===l).length,100)});
test('all patches have four distinct options and valid correct index',()=>{for(const p of Object.values(PATCHES)){assert.equal(p.options.length,4);assert.equal(new Set(p.options).size,4);assert.ok(Number.isInteger(p.correct)&&p.correct>=0&&p.correct<4);assert.ok(p.clause);assert.ok(p.source.startsWith('https://passport.world.rugby/'))}});
test('all four correct answer positions represented in rewritten questions',()=>{assert.equal(new Set(Object.values(PATCHES).map(p=>p.correct)).size,4)});
test('candidate is frozen and leaves source unchanged',()=>{const before=JSON.stringify(QUESTIONS);const next=buildEditorialCandidate(QUESTIONS);assert.equal(JSON.stringify(QUESTIONS),before);assert.ok(Object.isFrozen(next));for(const q of next){assert.ok(Object.isFrozen(q));assert.ok(Object.isFrozen(q.options))}});
test('rejects duplicate IDs and missing patch targets',()=>{assert.throws(()=>buildEditorialCandidate([...QUESTIONS,QUESTIONS[0]]),/duplicate/);assert.throws(()=>buildEditorialCandidate([]),/missing patch target/)});
test('editorial status never implies normative approval',()=>{assert.equal(candidate.filter(q=>q.editorialStatus==='draft-rewritten').length,Object.keys(PATCHES).length);assert.ok(candidate.every(q=>['pending','draft-rewritten'].includes(q.editorialStatus)))});

test('patch records and options are frozen',()=>{assert.ok(Object.isFrozen(PATCHES));for(const p of Object.values(PATCHES)){assert.ok(Object.isFrozen(p));assert.ok(Object.isFrozen(p.options))}});
test('patch mutation throws',()=>{assert.throws(()=>{PATCHES['WR2-04'].options[0]='x'},TypeError);assert.throws(()=>{PATCHES['WR2-04'].correct=3},TypeError)});
test('inherited property names are not patches',()=>{const extra=['constructor','toString','__proto__'].map(id=>({id,options:['a']}));const result=buildEditorialCandidate([...QUESTIONS,...extra]);assert.ok(result.slice(-3).every(q=>q.editorialStatus==='pending'))});
