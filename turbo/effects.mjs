import {CARDS,applyFactors} from './catalog.mjs';
const definitions=new Map(CARDS.map(c=>[c.id,c]));
const categories={defence:['tackle','dominant_tackle','assisted_tackle','turnover_tackle','try_save','counterruck','charge_down'],kicks:['conversion','penalty_goal','drop_goal','kick_5022','tactical_kick','touch_retained','kick_recovered'],aerial:['high_ball','pressure_catch'],attack:['try','try_assist','carry','metres','defender_beaten','line_break'],distribution:['pass_completed','key_pass','offload'],scrum:['scrum_won','dominant_scrum','scrum_steal','scrum_penalty'],discipline:['penalty_conceded','technical_penalty','yellow','red','penalty_try_conceded']};
export function activeEffects(effects,now){if(!Number.isSafeInteger(now))throw Error('INVALID_CLOCK');return effects.filter(e=>e.startsAt<=now&&now<e.expiresAt);}
export function activateModifier(state,{instanceId,actorId,targetId,now}){
 if(!Number.isSafeInteger(now)||!Object.hasOwn(state.cards,instanceId)||!Object.hasOwn(state.targets,targetId))throw Error('INVALID_ACTIVATION');
 const card=state.cards[instanceId],def=definitions.get(card.definitionId),target=state.targets[targetId];
 if(card.ownerId!==actorId||card.status!=='held'||!def||!['buff','malus','negative'].includes(def.kind))throw Error('UNSUPPORTED_OR_UNOWNED_CARD');
 if((def.kind==='buff')!==(target.ownerId===actorId))throw Error('INVALID_TARGET_OWNER');
 if((def.scope==='team')!==(target.kind==='team'))throw Error('INVALID_TARGET_KIND');
 const effects=activeEffects(state.effects,now),same=effects.filter(e=>e.targetId===targetId);
 if(same.length>=3||def.kind!=='buff'&&same.filter(e=>e.kind!=='buff').length>=2)throw Error('EFFECT_LIMIT');
 if(def.kind!=='buff'&&state.effects.some(e=>e.actorId===actorId&&e.targetOwnerId===target.ownerId&&e.kind!=='buff'&&now-e.startsAt<15000))throw Error('ATTACK_COOLDOWN');
 return {...state,cards:{...state.cards,[instanceId]:{...card,status:'consumed'}},effects:[...state.effects,{id:instanceId,actorId,targetId,targetOwnerId:target.ownerId,kind:def.kind,scope:def.scope,factor:def.factor,startsAt:now,expiresAt:now+def.durationMs}]};
}
export function scoreWithEffects(points,event,effects){
 if(!Number.isFinite(points)||!Number.isSafeInteger(event.timestamp))throw Error('INVALID_EVENT');
 const matching=activeEffects(effects,event.timestamp).filter(e=>e.targetId===event.playerId||e.targetId===event.teamId).filter(e=>['player','team'].includes(e.scope)||e.scope===event.metric||categories[e.scope]?.includes(event.metric)||e.scope==='front_row'&&event.frontRow===true||e.scope==='substitute'&&event.substitute===true||e.scope==='unit'&&event.unitEligible===true);
 if(points<0)return Math.round(points*Math.min(2.5,matching.filter(e=>e.kind==='negative').reduce((a,e)=>a*e.factor,1))*100)/100;
 return applyFactors(points,matching.filter(e=>e.kind!=='negative').map(e=>e.factor));
}
