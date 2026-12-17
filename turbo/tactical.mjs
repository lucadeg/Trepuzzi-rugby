// Defensive and special actions. Pure state transitions; trusted server clock required.
import {activeEffects} from './effects.mjs';
const shields={individual_shield:60000,team_shield:30000,captain_immunity:60000,resistance:60000,barrier:60000};
const removals=new Set(['counter','mental_recovery','restore']);
const specials={captain_neutral:60000,interference:10000,freeze:15000,forbidden_zone:30000,sabotage:0};
export function playTactical(state,{instanceId,actorId,targetId,now,effectId}){
 if(!Number.isSafeInteger(now)||!Object.hasOwn(state.cards,instanceId)||!Object.hasOwn(state.targets,targetId))throw Error('INVALID_ACTION');
 const card=state.cards[instanceId],target=state.targets[targetId],id=card.definitionId;
 if(card.ownerId!==actorId||card.status!=='held')throw Error('CARD_NOT_HELD');
 const defensive=Object.hasOwn(shields,id)||removals.has(id);
 if(!defensive&&!Object.hasOwn(specials,id))throw Error('UNSUPPORTED_CARD');
 if(defensive!==(target.ownerId===actorId))throw Error('INVALID_TARGET');
 if(id==='team_shield'&&target.kind!=='team'||['individual_shield','captain_immunity','mental_recovery','restore','forbidden_zone'].includes(id)&&target.kind!=='player')throw Error('INVALID_TARGET_KIND');
 let effects=[...state.effects];
 const live=activeEffects(effects,now),onTarget=live.filter(e=>e.targetId===targetId);
 const hostile=e=>['malus','negative','special'].includes(e.kind);
 if(removals.has(id)||id==='sabotage'){
 const candidates=onTarget.filter(e=>id==='sabotage'?e.kind==='buff':hostile(e)&&(id!=='mental_recovery'||e.definitionId==='fatigue'));
 if(id==='sabotage'&&onTarget.some(e=>e.definitionId==='barrier'))throw Error('PROTECTED_TARGET');
 const chosen=id==='restore'?candidates:candidates.filter(e=>e.id===effectId);
 if(!chosen.length)throw Error('NO_ELIGIBLE_EFFECT');
 const ids=new Set(chosen.map(e=>e.id));effects=effects.map(e=>ids.has(e.id)?{...e,expiresAt:now}:e);
 }else{
 if(onTarget.some(e=>e.definitionId===id))throw Error('ALREADY_ACTIVE');
 effects.push({id:instanceId,definitionId:id,actorId,targetId,targetOwnerId:target.ownerId,kind:defensive?'defence':'special',startsAt:now,expiresAt:now+(defensive?shields[id]:specials[id])});
 }
 return {...state,effects,cards:{...state.cards,[instanceId]:{...card,status:'consumed'}}};
}
export function tacticalStatus(effects,targetIds,now){
 const ids=new Set(targetIds),live=activeEffects(effects,now).filter(e=>ids.has(e.targetId)),has=id=>live.some(e=>e.definitionId===id);
 return {shielded:has('individual_shield')||has('team_shield'),captainImmune:has('captain_immunity'),resistance:has('resistance')?.5:1,activationBlocked:has('freeze'),activationDelayMs:has('interference')?10000:0,buffBlocked:has('forbidden_zone'),captainNeutral:has('captain_neutral')&&!has('captain_immunity'),sabotageProtected:has('barrier')};
}
