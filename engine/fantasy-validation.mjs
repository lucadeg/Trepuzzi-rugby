function reject(code){throw Object.assign(new Error(code),{code});}
export function validateTransfer({balance,cost,rosterSize,maxRosterSize,owned,marketOpen}){
 for(const n of [balance,cost,rosterSize,maxRosterSize])if(!Number.isSafeInteger(n)||n<0)reject('INVALID_INTEGER');
 if(cost===0||maxRosterSize===0)reject('INVALID_LIMIT');
 if(marketOpen!==true)reject('MARKET_CLOSED');
 if(owned!==false)reject('PLAYER_ALREADY_OWNED_OR_UNKNOWN');
 if(rosterSize>=maxRosterSize)reject('ROSTER_FULL');
 if(balance<cost)reject('INSUFFICIENT_CREDITS');
 return {debit:-cost,remaining:balance-cost};
}
export function validateLineup({picks,ownedIds,now,locksAt,size=15}){
 if(!Array.isArray(picks)||!Array.isArray(ownedIds)||!Number.isSafeInteger(now)||!Number.isSafeInteger(locksAt)||!Number.isSafeInteger(size)||size<1||size>30)reject('INVALID_INPUT');
 if(now>=locksAt)reject('LINEUP_LOCKED');
 if(picks.length!==size)reject('INVALID_LINEUP_SIZE');
 const ids=new Set(),slots=new Set(),owned=new Set(ownedIds);let captains=0;
 for(const p of picks){if(!p||typeof p.playerId!=='string'||!Number.isInteger(p.slot)||p.slot<1||p.slot>size||typeof p.captain!=='boolean')reject('INVALID_PICK');if(ids.has(p.playerId)||slots.has(p.slot))reject('DUPLICATE_PICK');if(!owned.has(p.playerId))reject('PLAYER_NOT_OWNED');ids.add(p.playerId);slots.add(p.slot);if(p.captain)captains++;}
 if(captains!==1)reject('INVALID_CAPTAIN_COUNT');
 return {valid:true,players:ids.size};
}
