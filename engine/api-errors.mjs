const groups={
400:['INVALID_EXPECTED_PRICE','INVALID_EVENT_KEY','INVALID_PICKS','INVALID_PICK','INVALID_SLOT','INVALID_LINEUP_SIZE','INVALID_CAPTAIN_COUNT','INVALID_CLOCK_EVENT','INVALID_GAME_SECOND','INVALID_INPUT'],
403:['NOT_MEMBER','FORBIDDEN'],
404:['MATCH_NOT_FOUND','PLAYER_NOT_FOUND','ROUND_NOT_FOUND'],
409:['PRICE_CHANGED','IDEMPOTENCY_CONFLICT','MARKET_CLOSED','OFFER_UNAVAILABLE','ROSTER_FULL','TOURNAMENT_CLOSED','INSUFFICIENT_CREDITS','EVENT_ALREADY_PROCESSED','PLAYER_ALREADY_OWNED','CARD_ALREADY_USED','CARD_OVERLAP','LINEUP_LOCKED','MATCH_NOT_LIVE','CLOCK_STOPPED','CLOCK_REVISION_CONFLICT','CLOCK_REGRESSION'],
503:['CLOCK_STALE']
};
const known=new Map(Object.entries(groups).flatMap(([status,codes])=>codes.map(code=>[code,Number(status)])));
export function normalizeApiError(error){
 const message=typeof error?.message==='string'?error.message:'';
 if(known.has(message))return {status:known.get(message),code:message};
 switch(error?.code){
 case '23505':return {status:409,code:'CONFLICT'};
 case '23503':case '23514':case '22P02':return {status:400,code:'INVALID_INPUT'};
 case '42501':return {status:403,code:'FORBIDDEN'};
 case '40001':case '40P01':case '55P03':case '57014':return {status:503,code:'TEMPORARILY_UNAVAILABLE'};
 default:return {status:500,code:'INTERNAL_ERROR'};
 }
}
