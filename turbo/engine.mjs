import {CARDS,SCORING} from './catalog.mjs';
import {armCard,resolveAction,drawDue} from './domain.mjs';
import {activateModifier,scoreWithEffects} from './effects.mjs';
import {playTactical,tacticalStatus} from './tactical.mjs';
import {playAdvanced} from './strategy.mjs';
import {playStrategy,drawCards} from './hand.mjs';
const defs=new Map(CARDS.map(c=>[c.id,c]));
function activateInternal(state,command){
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
 return {...state,cards:{...state.cards,[instanceId]:armCard({...card,eventType:def.eventType,points:Math.round(def.points*(1000+25*((card.level??1)-1))/10)/100},now,targetId)}};
 }
 if(def.family==='buff'&&status.buffBlocked)throw Error('BUFF_BLOCKED');
 if(def.family==='malus'&&status.shielded)throw Error('TARGET_SHIELDED');
 if(['buff','malus','negative'].includes(def.kind)){
 const next=activateModifier(state,command);
 return {...next,effects:next.effects.map(e=>e.id===instanceId?{...e,definitionId:def.id,factor:def.kind==='malus'?1+(e.factor-1)*status.resistance:e.factor}:e)};
 }
 if(def.family==='defence'||def.kind==='special')return playTactical(state,command);
 if(def.family==='strategy'&&['double_action','extension','reserve','quick_sub','change_captain'].includes(def.id))return playAdvanced(state,command);
 if(def.family==='strategy'&&['extra_draw','reshuffle','recycle'].includes(def.id)){
 const zones=state.hands?.[actorId];
 if(!zones||typeof command.random!=='function')throw Error('HAND_ADAPTER_REQUIRED');
 const hydrate=(ids,status)=>ids.map(id=>{const c=state.cards[id];if(!Object.hasOwn(state.cards,id)||c.ownerId!==actorId||c.status!==status)throw Error('INVALID_HAND_ZONE');return {...c,id};});
 const hand=hydrate(zones.hand,'held'),deck=hydrate(zones.deck,'deck'),discard=hydrate(zones.discard,'discarded');
 const next=playStrategy({hand,deck,discard},instanceId,command.selectedIds??[],command.random);
 const cards={...state.cards};
 for(const [zone,status] of [['hand','held'],['deck','deck'],['discard','discarded']])for(const c of next[zone])cards[c.id]={...cards[c.id],status};
 return {...state,cards,hands:{...state.hands,[actorId]:{...zones,...Object.fromEntries(['hand','deck','discard'].map(z=>[z,next[z].map(c=>c.id)]))}}};
 }
 throw Error('UNSUPPORTED_CARD');
}
// Roster entries reference participant-scoped target IDs, never raw provider IDs.
export function applyEvent(state,event){
 if(!event.id||!event.playerId||!Number.isSafeInteger(event.timestamp)||!Object.hasOwn(SCORING,event.type)||!Number.isFinite(event.quantity)||event.quantity<=0)throw Error('INVALID_EVENT');
 if(state.eventIds.includes(event.id))return state;
 const cards={...state.cards},entries=[];
 for(const [ownerId,roster] of Object.entries(state.rosters)){
 const targets=roster.active.filter(id=>state.targets[id]?.providerPlayerId===event.playerId);
 if(targets.length>1)throw Error('DUPLICATE_ROSTER_PLAYER');
 if(!targets.length)continue;
 const playerId=targets[0],target=state.targets[playerId];
 if(target.ownerId!==ownerId||target.kind!=='player'||state.targets[target.teamId]?.ownerId!==ownerId||state.targets[target.teamId]?.kind!=='team')throw Error('INVALID_ROSTER_TARGET');
 const scoped={id:event.id,type:event.type,timestamp:event.timestamp,playerId,teamId:target.teamId,metric:event.type,frontRow:target.frontRow===true,substitute:target.substitute===true,unitEligible:target.unitEligible===true};
 let bonus=0;
 for(const [id,card] of Object.entries(cards)){if(card.ownerId!==ownerId)continue;const result=resolveAction(card,scoped);cards[id]=result.card;bonus+=result.points;}
 const effects=state.effects.filter(e=>e.targetOwnerId===ownerId&&['buff','malus','negative'].includes(e.kind));
 const base=scoreWithEffects(SCORING[event.type]*event.quantity,scoped,effects);
 entries.push({eventId:event.id,participantId:ownerId,playerId,providerPlayerId:event.playerId,base,bonus,total:base+bonus});
 }
 return {...state,cards,eventIds:[...state.eventIds,event.id],ledger:[...state.ledger,...entries]};
}

export function activate(state,command){
 const next=activateInternal(state,command);
 const zones=next.hands?.[command.actorId];
 if(!zones)return next;
 const hand=zones.hand.filter(id=>next.cards[id]?.status==='held');
 return {...next,hands:{...next.hands,[command.actorId]:{...zones,hand}}};
}
export function tickDraw(state,{actorId,now,random}){
 const zones=state.hands?.[actorId],clock=state.matchClock;
 if(!zones||!clock||typeof random!=='function'||!Number.isSafeInteger(clock.end)||clock.end<=clock.start)throw Error('INVALID_DRAW_CONTEXT');
 const due=drawDue(clock.start,now,zones.processed??0,clock.end);
 if(!due)return state;
 const hydrate=(ids,status)=>ids.map(id=>{const c=state.cards[id];if(!Object.hasOwn(state.cards,id)||c.ownerId!==actorId||c.status!==status)throw Error('INVALID_HAND_ZONE');return {...c,id};});
 let next={hand:hydrate(zones.hand,'held'),deck:hydrate(zones.deck,'deck'),discard:hydrate(zones.discard,'discarded')};
 for(let i=0;i<due&&next.deck.length;i++)next=drawCards(next,5,random);
 const cards={...state.cards};
 for(const [zone,status] of [['hand','held'],['deck','deck'],['discard','discarded']])for(const c of next[zone])cards[c.id]={...cards[c.id],status};
 return {...state,cards,hands:{...state.hands,[actorId]:{...zones,processed:(zones.processed??0)+due,...Object.fromEntries(['hand','deck','discard'].map(z=>[z,next[z].map(c=>c.id)]))}}};
}

 // Expiry is explicit and idempotent; historical effects remain available for event scoring.
export function tickExpiry(state,now){
 if(!Number.isSafeInteger(now))throw Error('INVALID_CLOCK');
 let changed=false;const cards={...state.cards};
 for(const [id,c] of Object.entries(cards))if(c.status==='armed'&&now>=c.expiresAt){cards[id]={...c,status:'expired'};changed=true;}
 return changed?{...state,cards}:state;
}
