// Turbo Rugby domain primitives. Server callers must supply trusted timestamps and persist atomically.
export const RULES = Object.freeze({budget:1000,auctionMs:10000,initialCards:5,drawMs:300000,drawCount:5,cardMs:60000});
export function createAuction(playerId, now, minimum=1) {
 if (!playerId || !Number.isSafeInteger(now) || !Number.isSafeInteger(minimum) || minimum<1) throw Error('INVALID_AUCTION');
 return {playerId, closesAt:now+RULES.auctionMs, minimum, bid:null};
}
export function placeBid(auction, participant, amount, now) {
 if (!Number.isSafeInteger(now)||now>=auction.closesAt) throw Error('AUCTION_CLOSED');
 if (!participant.id||!Number.isSafeInteger(amount)||amount<auction.minimum||amount<=(auction.bid?.amount??0)||amount>participant.credits) throw Error('INVALID_BID');
 return {...auction,bid:{participantId:participant.id,amount}};
}
export function drawDue(start, now, processed, end=Infinity) {
 if (![start,now,processed].every(Number.isSafeInteger)||processed<0) throw Error('INVALID_CLOCK');
 if(now<start||end<=start)return 0;
 const last=Math.min(now,end-1);
 return Math.max(0,1+Math.floor((last-start)/RULES.drawMs)-processed);
}
export function armCard(card, now, targetId) {
 if(card.status!=='held'||!targetId||!Number.isSafeInteger(now))throw Error('INVALID_CARD');
 return {...card,status:'armed',targetId,armedAt:now,expiresAt:now+RULES.cardMs};
}
export function resolveAction(card,event) {
 if(!['armed','expired'].includes(card.status)||event.playerId!==card.targetId||event.type!==card.eventType||!Number.isSafeInteger(event.timestamp)||event.timestamp<card.armedAt||event.timestamp>=card.expiresAt)return {card,points:0};
 return {card:{...card,status:'consumed',eventId:event.id},points:card.points};
}
export function aggregateMatches(matches, metric) {
 const ids=new Set();let total=0,minutes=0,count=0;
 for(const m of matches){
 if(!m.id||ids.has(m.id))throw Error('INVALID_MATCH_ID');ids.add(m.id);
 const v=m.metrics?.[metric];
 if(!Number.isFinite(v)||!Number.isFinite(m.minutes)||m.minutes<0)continue;
 total+=v;minutes+=m.minutes;count++;
 }
 return {total:count?total:null,mean:count?total/count:null,per80:minutes>0?total*80/minutes:null,coveredMatches:count,totalMatches:matches.length,minutes};
}
export function successRate(success,attempts){
 if(!Number.isFinite(success)||!Number.isFinite(attempts)||attempts<=0||success<0||success>attempts)return null;
 return success/attempts;
}
export function upgradeCost(level){const cumulative=[0,25,75,150,300,550,950,1550,2450,3750];if(!Number.isInteger(level)||level<1||level>=10)throw Error('INVALID_LEVEL');return cumulative[level]-cumulative[level-1];}
