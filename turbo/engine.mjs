import {CARDS,SCORING} from './catalog.mjs';
import {armCard,resolveAction} from './domain.mjs';
import {activateModifier,scoreWithEffects} from './effects.mjs';
import {playTactical,tacticalStatus} from './tactical.mjs';
import {playAdvanced} from './strategy.mjs';
const defs=new Map(CARDS.map(c=>[c.id,c]));
export function activate(state,command){
 const {instanceId,actorId,targetId,now}=command;
 if(!Number.isSafeInteger(now)||!Object.hasOwn(state.cards,instanceId))throw Error('INVALID_COMMAND');
 const card=state.cards[instanceId],def=defs.get(card.definitionId);
 if(!def||card.ownerId!==actorId||card.status!=='held')throw Error('CARD_NOT_HELD');
 const own=tacticalStatus(state.effects,[actorId,...Object.keys(state.targets).filter(id=>state.targets[id].ownerId===actorId&&state.targets[id].kind==='team')],now);
 if(own.activationBlocked)throw Error('ACTIVATION_FROZEN');
 if(own.activationDelayMs)throw Error('DELAYED_ACTIVATION_REQUIRES_SCHEDULER');
 const target=Object.hasOwn(state.targets,targetId)?state.targets[targetId]:null;
 const status=tacticalStatus(state.effects,[targetId,target?.teamId].filter(Boolean),now);
 if(def.family==='action'){
 if(!target||target.ownerId!==actorId||target.kind!=='player')throw Error('INVALID_TARGET');
 return {...state,cards:{...state.cards,[instanceId]:armCard({...card,eventType:def.eventType,points:def.points},now,targetId)}};
 }
 if(def.family==='buff'&&status.buffBlocked)throw Error('BUFF_BLOCKED');
 if(def.family==='malus'&&status.shielded)throw Error('TARGET_SHIELDED');
 if(['buff','malus','negative'].includes(def.kind)){
 const next=activateModifier(state,command);
 return {...next,effects:next.effects.map(e=>e.id===instanceId?{...e,definitionId:def.id,factor:def.kind==='malus'?1+(e.factor-1)*status.resistance:e.factor}:e)};
 }
 if(def.family==='defence'||def.kind==='special')return playTactical(state,command);
 if(def.family==='strategy'&&['double_action','extension','reserve','quick_sub','change_captain'].includes(def.id))return playAdvanced(state,command);
 throw Error('HAND_STRATEGY_REQUIRES_ADAPTER');
}
export function applyEvent(state,event){
 if(!event.id||!Number.isSafeInteger(event.timestamp)||!Object.hasOwn(SCORING,event.type)||!Number.isFinite(event.quantity)||event.quantity<0)throw Error('INVALID_EVENT');
 if(state.eventIds.includes(event.id))return state;
 const cards={...state.cards};let bonus=0;
 for(const [id,card] of Object.entries(cards)){const r=resolveAction(card,event);cards[id]=r.card;bonus+=r.points;}
 const base=scoreWithEffects(SCORING[event.type]*event.quantity,{...event,metric:event.type},state.effects);
 return {...state,cards,eventIds:[...state.eventIds,event.id],ledger:[...state.ledger,{eventId:event.id,playerId:event.playerId,base,bonus,total:base+bonus}]};
}
