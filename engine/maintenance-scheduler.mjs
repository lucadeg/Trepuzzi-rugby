export function createMaintenanceScheduler({run,onResult,onError,intervalMs=3600000}){
 if(typeof run!=='function'||typeof onResult!=='function'||typeof onError!=='function'||!Number.isInteger(intervalMs)||intervalMs<1000||intervalMs>86400000)throw new TypeError('INVALID_SCHEDULER_CONFIG');
 let timer=null,active=false,inflight=null;
 const tick=()=>{if(!active||inflight)return;inflight=Promise.resolve().then(run).then(onResult).catch(onError).catch(()=>{}).finally(()=>{inflight=null;if(active)timer=setTimeout(tick,intervalMs);});};
 return Object.freeze({start(){if(active)return false;active=true;if(!inflight)timer=setTimeout(tick,intervalMs);return true;},async stop(){active=false;clearTimeout(timer);timer=null;await inflight;},get running(){return active;}});
}
