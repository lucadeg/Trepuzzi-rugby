import {CARDS} from './catalog.mjs';
export const RARITIES=Object.freeze({common:50,uncommon:27,rare:15,epic:6,legendary:2});
const rank=['common','uncommon','rare','epic','legendary'];
export const CARD_RARITY=Object.freeze(Object.fromEntries(CARDS.map(c=>[c.id,c.family==='action'?rank[c.points>=12?4:c.points>=8?3:c.points>=6?2:c.points>=5?1:0]:c.family==='strategy'?(['double_action','extension'].includes(c.id)?'epic':'uncommon'):c.family==='defence'?'rare':c.kind==='special'?'epic':'common'])));
function sample(random){const x=random();if(!Number.isFinite(x)||x<0||x>=1)throw Error('INVALID_RANDOM');return x;}
export function generateDeck({ownerId,deckId,size=80,random}){
 if(typeof ownerId!=='string'||!ownerId||typeof deckId!=='string'||!deckId||!Number.isSafeInteger(size)||size<1||size>1000||typeof random!=='function')throw Error('INVALID_DECK');
 const pools=Object.fromEntries(rank.map(r=>[r,CARDS.filter(c=>CARD_RARITY[c.id]===r)]));
 return Array.from({length:size},(_,i)=>{let x=sample(random)*100;const rarity=rank.find(r=>(x-=RARITIES[r])<0);const pool=pools[rarity];const def=pool[Math.floor(sample(random)*pool.length)];return {id:JSON.stringify([ownerId,deckId,i]),ownerId,definitionId:def.id,rarity,status:'deck'};});
}
