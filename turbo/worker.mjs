import {advanceMatch} from './scheduler.mjs';
export function createWorker(store,{clock=Date.now,intervalMs=1000,onError=()=>{}}={}){
 if(!Number.isSafeInteger(intervalMs)||intervalMs<100)throw Error('INVALID_INTERVAL');
 let timer=null;
 function tick(){const now=clock();const rows=store.db.prepare("SELECT id FROM matches WHERE json_extract(snapshot,'$.baseline.matchClock.start') <= ? ORDER BY id").all(now);for(const {id} of rows){try{advanceMatch(store,id,now);}catch(e){onError(e,id);}}}
 function safeTick(){try{tick();}catch(e){onError(e,null);}}
 return {tick,start(){if(timer)return;timer=setInterval(safeTick,intervalMs);safeTick();},stop(){if(timer)clearInterval(timer);timer=null;}};
}
