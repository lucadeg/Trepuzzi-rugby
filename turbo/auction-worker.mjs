export function advanceAuction(store,id,now,{retries=3}={}){
 if(!Number.isSafeInteger(now)||!Number.isInteger(retries)||retries<0||retries>10)throw Error('INVALID_SCHEDULER_INPUT');
 for(let i=0;;i++){const current=store.load(id),a=current.state.auction;if(current.state.phase!=='auction'||!a||a.closesAt>now)return current;try{return store.settle(id,current.revision,a.playerId,now)}catch(e){if(e.message!=='REVISION_CONFLICT'||i>=retries)throw e;}}
}
export function tickAuctions(store,now,onError=(e)=>{throw e}){for(const {id} of store.due(now)){try{advanceAuction(store,id,now)}catch(e){onError(e,id)}}}
