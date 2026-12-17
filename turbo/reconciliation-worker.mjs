import {performance} from 'node:perf_hooks';
export function createReconciliationWorker(store,repository,{clock=Date.now,intervalMs=1000,retries=3,onError=()=>{}}={}){
 if(!Number.isSafeInteger(intervalMs)||intervalMs<100||!Number.isInteger(retries)||retries<0||retries>10)throw Error('INVALID_WORKER_OPTIONS');
 let timer=null,health={lastTick:null,failed:0,processed:0,changed:0,elapsedMs:0};
 function tick(){const started=performance.now(),now=clock();if(!Number.isSafeInteger(now))throw Error('INVALID_CLOCK');let failed=0,processed=0,changed=0;
 for(const binding of store.bindings()){try{for(let attempt=0;;attempt++){try{const old=store.load(binding.id);const next=store.reconcile(binding.id,old.revision,{repository,provider:binding.provider,matchId:binding.matchId,matchIds:binding.matchIds,asOf:now});processed++;if(next.revision!==old.revision)changed++;break;}catch(e){if(e.message!=='REVISION_CONFLICT'||attempt>=retries)throw e;}}}catch(e){failed++;onError(e,binding.id);}}
 health={lastTick:now,failed,processed,changed,elapsedMs:performance.now()-started};return {...health};}
 function safeTick(){try{tick();}catch(e){health={...health,failed:health.failed+1};onError(e,null);}}
 return {tick,status:()=>({...health,running:timer!==null}),start(){if(timer!==null)return;timer=setInterval(safeTick,intervalMs);safeTick();},stop(){if(timer!==null)clearInterval(timer);timer=null;}};
}
