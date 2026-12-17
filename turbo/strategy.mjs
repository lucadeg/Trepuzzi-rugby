// Advanced strategy transitions. Roster eligibility is supplied by the authoritative match service.
export function playAdvanced(state,{instanceId,actorId,now,targetId,replacementId}){
 if(!Number.isSafeInteger(now)||!Object.hasOwn(state.cards,instanceId)||!Object.hasOwn(state.rosters,actorId))throw Error('INVALID_ACTION');
 const card=state.cards[instanceId],roster=state.rosters[actorId];
 if(card.ownerId!==actorId||card.status!=='held')throw Error('CARD_NOT_HELD');
 let next={...state},r={...roster};
 switch(card.definitionId){
 case 'double_action':case 'extension':{
 const target=state.cards[targetId];
 if(!Object.hasOwn(state.cards,targetId)||target.ownerId!==actorId||target.status!=='armed'||now>=target.expiresAt||now<target.armedAt)throw Error('INVALID_ARMED_CARD');
 const key=card.definitionId==='extension'?'extended':'doubled';
 if(target[key])throw Error('ALREADY_MODIFIED');
 if(!Number.isFinite(target.points))throw Error('INVALID_POINTS');
 next.cards={...state.cards,[targetId]:{...target,[key]:true,...(key==='extended'?{expiresAt:target.expiresAt+30000}:{points:target.points*2})}};break;
 }
 case 'reserve':{
 const target=state.cards[targetId];
 if(targetId===instanceId||!Object.hasOwn(state.cards,targetId)||target.ownerId!==actorId||target.status!=='held'||r.reserveCardId)throw Error('INVALID_RESERVE');
 r.reserveCardId=targetId;next.cards={...state.cards,[targetId]:{...target,status:'reserved'}};break;
 }
 case 'quick_sub':{
 if(!r.active.includes(targetId)||!r.bench.includes(replacementId)||!r.eligible.includes(replacementId)||targetId===r.captainId)throw Error('INVALID_SUBSTITUTION');
 r.active=r.active.map(id=>id===targetId?replacementId:id);r.bench=r.bench.map(id=>id===replacementId?targetId:id);break;
 }
 case 'change_captain':
 if(!r.active.includes(targetId)||!r.eligible.includes(targetId)||r.captainId===targetId)throw Error('INVALID_CAPTAIN');
 r.captainId=targetId;break;
 default:throw Error('UNSUPPORTED_STRATEGY');
 }
 return {...next,rosters:{...state.rosters,[actorId]:r},cards:{...next.cards,[instanceId]:{...card,status:'consumed'}}};
}
export function releaseReserve(state,actorId){
 if(!Object.hasOwn(state.rosters,actorId))throw Error('UNKNOWN_ROSTER');
 const r=state.rosters[actorId],id=r.reserveCardId;
 if(!id||!Object.hasOwn(state.cards,id)||state.cards[id].ownerId!==actorId||state.cards[id].status!=='reserved')throw Error('INVALID_RESERVE');
 return {...state,rosters:{...state.rosters,[actorId]:{...r,reserveCardId:null}},cards:{...state.cards,[id]:{...state.cards[id],status:'held'}}};
}
