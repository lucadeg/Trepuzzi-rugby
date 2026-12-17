import test from 'node:test';
import assert from 'node:assert/strict';
import {generateDeck,CARD_RARITY,RARITIES} from './deck.mjs';
import {CARDS} from './catalog.mjs';
test('all definitions assigned to populated rarity pools',()=>{assert.equal(Object.keys(CARD_RARITY).length,68);for(const r of Object.keys(RARITIES))assert.ok(Object.values(CARD_RARITY).includes(r));assert.equal(CARDS.length,68)});
test('rarity boundary selection',()=>{for(const [x,r] of [[0,'common'],[.5,'uncommon'],[.77,'rare'],[.92,'epic'],[.98,'legendary']])assert.equal(generateDeck({ownerId:'a',deckId:'m',size:1,random:()=>x})[0].rarity,r)});
test('unique instances and participant isolation',()=>{const a=generateDeck({ownerId:'a',deckId:'m',random:()=>0}),b=generateDeck({ownerId:'b',deckId:'m',random:()=>0});assert.equal(a.length,80);assert.equal(new Set([...a,...b].map(c=>c.id)).size,160);assert.ok(a.every(c=>c.ownerId==='a'&&c.status==='deck'))});
test('invalid randomness and size rejected',()=>{assert.throws(()=>generateDeck({ownerId:'a',deckId:'m',random:()=>1}));assert.throws(()=>generateDeck({ownerId:'a',deckId:'m',size:0,random:()=>0}))});
