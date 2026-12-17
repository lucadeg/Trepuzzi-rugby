import {MatchStore} from './store.mjs';
import {SessionStore} from './session.mjs';
import {MatchService} from './service.mjs';
import {RateLimiter} from './rate-limit.mjs';
import {createGateway} from './gateway.mjs';
export function createRuntime({database,clock=Date.now,ipLimit=120,actorLimit=60}={}){
 if(typeof database!=='string'||!database||database===':memory:')throw Error('PERSISTENT_DATABASE_REQUIRED');
 const store=new MatchStore(database);let sessions;
 try{sessions=new SessionStore(database,{clock});const service=new MatchService(store,{clock});const server=createGateway(service,{authenticate:req=>sessions.authenticate(req),ipLimiter:new RateLimiter({limit:ipLimit,clock}),actorLimiter:new RateLimiter({limit:actorLimit,clock})});
 let closing;
 return {server,store,sessions,close(){return closing??=new Promise((resolve,reject)=>{const finish=()=>{try{sessions.close();store.close();resolve();}catch(e){reject(e);}};if(server.listening)server.close(err=>err?reject(err):finish());else finish();});}};
 }catch(e){sessions?.close();store.close();throw e;}
}
