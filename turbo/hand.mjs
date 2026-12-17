// Pure hand operations; caller must authenticate, supply server RNG and persist atomically.
export function drawCards(state, count, random, limit=15){
 if(!Number.isSafeInteger(count)||count<0||count>15||!Number.isSafeInteger(limit)||limit<1||limit>15)throw Error('INVALID_DRAW');
 const hand=[...state.hand],deck=[...state.deck],discard=[...state.discard];
 if(new Set([...hand,...deck,...discard].map(c=>c.id)).size!==hand.length+deck.length+discard.length)throw Error('DUPLICATE_CARD');
 for(let i=0;i<count&&deck.length;i++){
 const r=random();if(!Number.isFinite(r)||r<0||r>=1)throw Error('INVALID_RANDOM');
 const [card]=deck.splice(Math.floor(r*deck.length),1);
 if(hand.length<limit)hand.push(card);else discard.push(card);
 }
 return {...state,hand,deck,discard};
}
export function playStrategy(state,instanceId,selectedIds,random){
 const card=state.hand.find(c=>c.id===instanceId);
 if(!card||!['extra_draw','reshuffle','recycle'].includes(card.definitionId))throw Error('UNSUPPORTED_STRATEGY');
 if(!Array.isArray(selectedIds)||new Set(selectedIds).size!==selectedIds.length||selectedIds.includes(instanceId))throw Error('INVALID_SELECTION');
 const n=selectedIds.length;
 if(card.definitionId==='extra_draw'&&n!==0||card.definitionId==='recycle'&&n!==1||card.definitionId==='reshuffle'&&(n<1||n>3))throw Error('INVALID_SELECTION_COUNT');
 if(selectedIds.some(id=>!state.hand.some(c=>c.id===id)))throw Error('CARD_NOT_HELD');
 const removed=new Set([instanceId,...selectedIds]);
 return drawCards({...state,hand:state.hand.filter(c=>!removed.has(c.id)),discard:[...state.discard,...state.hand.filter(c=>removed.has(c.id))]},card.definitionId==='extra_draw'?2:n,random);
}
export function expireArmedCards(cards,now){
 if(!Number.isSafeInteger(now))throw Error('INVALID_CLOCK');
 return cards.map(c=>c.status==='armed'&&now>=c.expiresAt?{...c,status:'expired'}:c);
}
