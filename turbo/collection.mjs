import {CARDS} from './catalog.mjs';
import {CARD_RARITY} from './deck.mjs';
import {upgradeCard,equipSkin} from './rewards.mjs';
import {upgradeCost} from './domain.mjs';
export const SKINS=Object.freeze([
{id:'front_bronze',side:'front',rarity:'common',label:'Bronzo antico'},{id:'back_standard',side:'back',rarity:'common',label:'Treputium classico'},
{id:'front_marble',side:'front',rarity:'uncommon',label:'Marmo imperiale'},{id:'back_verdigris',side:'back',rarity:'uncommon',label:'Patina verde'},
{id:'front_obsidian',side:'front',rarity:'rare',label:'Ossidiana'},{id:'back_mosaic',side:'back',rarity:'rare',label:'Mosaico'},
{id:'front_amethyst',side:'front',rarity:'epic',label:'Ametista'},{id:'back_eclipse',side:'back',rarity:'epic',label:'Eclissi'},
{id:'front_aureus',side:'front',rarity:'legendary',label:'Aureus'},{id:'back_solar',side:'back',rarity:'legendary',label:'Sole invincibile'}].map(Object.freeze));
export function newCollection(userId){if(typeof userId!=='string'||!userId)throw Error('INVALID_USER');return {userId,shards:0,cards:Object.fromEntries(CARDS.map(c=>[c.id,{level:1,frontSkin:'front_bronze',backSkin:'back_standard'}])),skins:Object.fromEntries(SKINS.filter(s=>s.rarity==='common').map(s=>[s.id,s])),rewards:{},operations:{}}}
export function collectionView(state){return {shards:state.shards,cards:CARDS.map(d=>({definition:d,rarity:CARD_RARITY[d.id],...state.cards[d.id],nextCost:state.cards[d.id].level<10?upgradeCost(state.cards[d.id].level):null,actionMultiplier:1+(state.cards[d.id].level-1)*.025})),skins:Object.values(state.skins),rewards:Object.values(state.rewards).map(({shards,skinId,...r})=>({...r,...(r.opened?{shards,skinId}:{})}))}}
export function changeCollection(state,command){if(command.type==='upgrade'){if(typeof command.operationId!=='string'||!command.operationId||command.operationId.length>128)throw Error('INVALID_OPERATION');return upgradeCard(state,command.cardId,command.operationId);}if(command.type==='equip'){const next=equipSkin(state,command.cardId,command.side,command.skinId);return state.cards[command.cardId][command.side+'Skin']===command.skinId?state:next;}throw Error('INVALID_COLLECTION_COMMAND')}
