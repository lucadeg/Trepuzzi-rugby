// Bounded SSE transport. Durable history is the sole source of replayable updates.
export function createLeaderboardStreams(service,{authenticate,intervalMs=1000,heartbeatMs=15000,maxConnections=128,maxPerActor=2,maxFrameBytes=262144}={}){
 if(typeof authenticate!=='function'||![intervalMs,heartbeatMs,maxConnections,maxPerActor,maxFrameBytes].every(x=>Number.isSafeInteger(x)&&x>0)||intervalMs<50)throw Error('INVALID_STREAM_OPTIONS');
 const clients=new Set();let draining=false;
 function close(c,abort=false){if(!clients.delete(c))return;clearInterval(c.timer);if(abort)c.res.destroy();else c.res.end();}
 function write(c,frame){if(Buffer.byteLength(frame)>maxFrameBytes||c.res.writableLength>maxFrameBytes||!c.res.write(frame)){close(c,true);return false;}return true;}
 async function tick(c){if(c.busy||!clients.has(c))return;c.busy=true;try{
 const actor=await authenticate(c.req);if(!clients.has(c))return;if(actor!==c.actor){write(c,'event: auth-revoked\ndata: {}\n\n');close(c);return;}
 const page=service.leaderboardHistory(c.id,c.actor,{after:c.after,limit:20});if(!clients.has(c))return;
 for(const item of page.items){if(!write(c,'id: '+item.revision+'\nevent: leaderboard\ndata: '+JSON.stringify(item)+'\n\n'))return;c.after=item.revision;}
 if(Date.now()-c.heartbeat>=heartbeatMs){if(!write(c,': heartbeat\n\n'))return;c.heartbeat=Date.now();}
 }catch{if(clients.has(c)){write(c,'event: stream-error\ndata: {}\n\n');close(c);}}finally{c.busy=false;}}
 function open(req,res,id,actor,after){
 if(draining||clients.size>=maxConnections||[...clients].filter(c=>c.actor===actor).length>=maxPerActor)throw Error('STREAM_LIMIT');
 const current=service.leaderboard(id,actor);if(after>current.revision)throw Error('INVALID_REQUEST');
 // Authorize before sending headers. Recheck on every subsequent tick.
 res.writeHead(200,{'content-type':'text/event-stream; charset=utf-8','cache-control':'no-store, no-transform','x-accel-buffering':'no'});res.flushHeaders();
 const c={req,res,id,actor,after,busy:false,heartbeat:Date.now(),timer:null};clients.add(c);res.once('close',()=>close(c));res.once('error',()=>close(c));c.timer=setInterval(()=>void tick(c),intervalMs);if(write(c,'retry: 1000\n\n'))void tick(c);
 }
 return {open,closeAll(){draining=true;for(const c of [...clients])close(c,true);},count:()=>clients.size};
}
