export function createDraftScheduler({tick,intervalMs=1000,report=()=>{}}){
 if(typeof tick!=='function'||typeof report!=='function'||!Number.isSafeInteger(intervalMs)||intervalMs<250||intervalMs>60000)throw Error('Invalid scheduler configuration');
 let active=false,timer=null,inflight=null,stopping=false,stopPromise=null;
 function schedule(){if(active)timer=setTimeout(run,intervalMs)}
 function run(){timer=null;if(!active)return;inflight=Promise.resolve().then(tick).catch(error=>{try{report({type:'draft.scheduler.error',message:String(error?.message??error)})}catch{}}).finally(()=>{inflight=null;schedule()})}
 return {start(){if(active||stopping)return false;active=true;run();return true},stop(){if(stopPromise)return stopPromise;active=false;stopping=true;clearTimeout(timer);timer=null;stopPromise=Promise.resolve(inflight).finally(()=>{stopping=false;stopPromise=null});return stopPromise},status(){return {active,running:inflight!==null,stopping}}};
}
