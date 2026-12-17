export function createConnectivityManager({probe,target=globalThis.window,isOnline=()=>globalThis.navigator?.onLine!==false,timeoutMs=10000,onError=()=>{}}={}){
 if(typeof probe!=='function'||typeof isOnline!=='function'||typeof onError!=='function'||!Number.isInteger(timeoutMs)||timeoutMs<100||timeoutMs>60000)throw Error('Configurazione connettività non valida');
 let state=Object.freeze({phase:'unknown',generation:0}),active=null,disposed=false;
 const listeners=new Set();
 const update=phase=>{
 const previous=state;state=Object.freeze({phase,generation:previous.generation+1});
 for(const fn of [...listeners]){if(!listeners.has(fn))continue;try{fn(state,previous)}catch(error){try{onError(error)}catch{}}}
 };
 const cancel=()=>{const old=active;active=null;old?.abort()};
 const verify=async()=>{
 if(disposed)return false;
 cancel();
 if(!isOnline()){update('offline');return false}
 const controller=new AbortController();active=controller;update('checking');
 if(active!==controller||disposed)return false;
 const signal=AbortSignal.any([controller.signal,AbortSignal.timeout(timeoutMs)]);
 let abort;
 try{
 const cancelled=new Promise((_,reject)=>{abort=()=>reject(signal.reason);signal.addEventListener('abort',abort,{once:true});if(signal.aborted)abort()});
 const reachable=await Promise.race([Promise.resolve().then(()=>{signal.throwIfAborted();return probe({signal})}),cancelled]);
 if(disposed||active!==controller||signal.aborted)return false;
 update(reachable===true?'reachable':'unavailable');return reachable===true;
 }catch{
 if(!disposed&&active===controller)update(isOnline()?'unavailable':'offline');
 return false;
 }finally{signal.removeEventListener('abort',abort);if(active===controller)active=null}
 };
 const offline=()=>{if(disposed)return;cancel();update('offline')};
 const online=()=>{if(!disposed)void verify()};
 target?.addEventListener('offline',offline);
 target?.addEventListener('online',online);
 return Object.freeze({
 snapshot:()=>state,
 subscribe(fn){if(disposed||typeof fn!=='function')throw Error('Sottoscrizione non valida');listeners.add(fn);return ()=>listeners.delete(fn)},
 verify,
 dispose(){if(disposed)return;disposed=true;cancel();target?.removeEventListener('offline',offline);target?.removeEventListener('online',online);listeners.clear()}
 });
}
