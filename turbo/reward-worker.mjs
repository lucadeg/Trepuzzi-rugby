import {settleRewards} from './reward-settlement.mjs';
export function createRewardWorker({matches,collections,finality,clock=Date.now,intervalMs=5000,onError=()=>{}}){
 if(!Number.isSafeInteger(intervalMs)||intervalMs<100)throw Error('INVALID_INTERVAL');
 let timer=null,health={lastTick:null,processed:0,granted:0,failed:0};
 function tick(){const now=clock();if(!Number.isSafeInteger(now))throw Error('INVALID_CLOCK');let processed=0,granted=0,failed=0;for(const approval of finality.pending()){try{const result=settleRewards({matches,collections,matchId:approval.matchId,approval,now});processed++;granted+=result.granted}catch(e){failed++;onError(e,approval.matchId)}}health={lastTick:now,processed,granted,failed};return {...health}}
 function safeTick(){try{tick()}catch(e){health={...health,failed:health.failed+1};onError(e,null)}}
 return {tick,status:()=>({...health,running:timer!==null}),start(){if(timer!==null)return;timer=setInterval(safeTick,intervalMs);safeTick()},stop(){if(timer!==null)clearInterval(timer);timer=null}};
}
