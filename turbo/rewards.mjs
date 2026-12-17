import {upgradeCost} from './domain.mjs';
export const CHESTS=Object.freeze({bronze:[10,25],silver:[25,60],gold:[60,120],legendary:[150,300]});
export function grantReward(state,{matchId,userId,tier,random}){
 if(!matchId||!userId||state.userId!==userId||!Object.hasOwn(CHESTS,tier))throw Error('INVALID_REWARD');
 const id=JSON.stringify([matchId,userId]);
 if(Object.hasOwn(state.rewards,id))return state;
 if(!Number.isFinite(random)||random<0||random>=1)throw Error('INVALID_RANDOM');
 const [min,max]=CHESTS[tier];
 return {...state,rewards:{...state.rewards,[id]:{id,tier,shards:min+Math.floor(random*(max-min+1)),opened:false}}};
}
export function openReward(state,id){
 if(!Object.hasOwn(state.rewards,id))throw Error('UNKNOWN_REWARD');
 const reward=state.rewards[id];if(reward.opened)return state;
 return {...state,shards:state.shards+reward.shards,rewards:{...state.rewards,[id]:{...reward,opened:true}}};
}
export function upgradeCard(state,cardId,operationId){
 if(!operationId)throw Error('INVALID_OPERATION');
 if(Object.hasOwn(state.operations,operationId)){if(state.operations[operationId].cardId!==cardId)throw Error('OPERATION_CONFLICT');return state;}
 if(!Object.hasOwn(state.cards,cardId))throw Error('CARD_NOT_OWNED');
 const card=state.cards[cardId],cost=upgradeCost(card.level);
 if(!Number.isSafeInteger(state.shards)||state.shards<cost)throw Error('INSUFFICIENT_SHARDS');
 return {...state,shards:state.shards-cost,cards:{...state.cards,[cardId]:{...card,level:card.level+1}},operations:{...state.operations,[operationId]:{cardId,cost}}};
}
export function equipSkin(state,cardId,side,skinId){
 if(!['front','back'].includes(side)||!Object.hasOwn(state.cards,cardId)||!Object.hasOwn(state.skins,skinId))throw Error('INVALID_SKIN');
 const skin=state.skins[skinId];if(skin.side!==side||(skin.cardId&&skin.cardId!==cardId))throw Error('INCOMPATIBLE_SKIN');
 return {...state,cards:{...state.cards,[cardId]:{...state.cards[cardId],[side+'Skin']:skinId}}};
}
