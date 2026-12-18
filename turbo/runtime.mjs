import {AdminPermissions} from './admin-permissions.mjs';
import {ReviewerPermissions} from './reviewer-permissions.mjs';
import {ReviewerAdmin} from './reviewer-admin.mjs';
import {FinalityService} from './finality-service.mjs';
import {FinalityStore} from './finality-store.mjs';
import {createRewardWorker} from './reward-worker.mjs';
import {CollectionStore} from './collection-store.mjs';
import {SportsStatistics} from './sports-statistics.mjs';
import {createReconciliationWorker} from './reconciliation-worker.mjs';
import {AuctionService} from './auction-service.mjs';
import {AuctionStore} from './auction-store.mjs';
import {tickAuctions} from './auction-worker.mjs';
import {createWorker} from './worker.mjs';
import {MatchStore} from './store.mjs';
import {SessionStore} from './session.mjs';
import {MatchService} from './service.mjs';
import {RateLimiter} from './rate-limit.mjs';
import {createGateway} from './gateway.mjs';
export function createRuntime({database,clock=Date.now,ipLimit=120,actorLimit=60,playerPool,sportsDatabase,enableRewards=false}={}){
 if(typeof database!=='string'||!database||database===':memory:')throw Error('PERSISTENT_DATABASE_REQUIRED');
 const store=new MatchStore(database,{clock});let sessions,auctions,auctionTimer,sports,reconciliation,collection,finality,rewardWorker,admins,reviewers,reviewerAdmin,finalityService;
 try{collection=new CollectionStore(database);if(enableRewards===true){finality=new FinalityStore(database,{clock,requireSession:true});admins=new AdminPermissions(database,{clock});reviewers=new ReviewerPermissions(database,{clock,requireSession:true});reviewerAdmin=new ReviewerAdmin({permissions:reviewers,authorize:admins.authorize.bind(admins)});finalityService=new FinalityService({store:finality,authorize:reviewers.authorize.bind(reviewers)});rewardWorker=createRewardWorker({matches:store,collections:collection,finality,clock,onError:(e,id)=>console.error('Turbo reward failure',id,e.message)});}if(sportsDatabase!==undefined){if(typeof sportsDatabase!=='string'||!sportsDatabase||sportsDatabase===':memory:')throw Error('PERSISTENT_SPORTS_DATABASE_REQUIRED');sports=new SportsStatistics(sportsDatabase);reconciliation=createReconciliationWorker(store,sports,{clock,onError:(e,id)=>console.error('Turbo reconciliation failure',id,e.message)});}auctions=new AuctionStore(database);sessions=new SessionStore(database,{clock});const service=new MatchService(store,{clock});let draining=false;const server=createGateway(service,{reviewerAdmin,finalityService,collectionStore:collection,auctionService:new AuctionService(auctions,{clock,playerPool}),readiness:()=>!draining&&(!admins||admins.db.prepare('SELECT 1 AS ok').get().ok===1)&&(!reviewers||reviewers.db.prepare('SELECT 1 AS ok').get().ok===1)&&(!rewardWorker||(rewardWorker.status().running&&rewardWorker.status().lastTick!==null&&rewardWorker.status().failed===0&&clock()-rewardWorker.status().lastTick<=15000))&&(!reconciliation||(reconciliation.status().running&&reconciliation.status().lastTick!==null&&reconciliation.status().failed===0&&clock()-reconciliation.status().lastTick<=5000))&&store.db.prepare('SELECT 1 AS ok').get().ok===1&&sessions.db.prepare('SELECT 1 AS ok').get().ok===1,authenticate:req=>sessions.authenticate(req),ipLimiter:new RateLimiter({limit:ipLimit,clock}),actorLimiter:new RateLimiter({limit:actorLimit,clock})});
 const worker=createWorker(store,{clock,onError:(e,id)=>console.error('Turbo scheduler failure',id,e.message)});server.once('listening',()=>{worker.start();reconciliation?.start();rewardWorker?.start();const tick=()=>{try{tickAuctions(auctions,clock(),(e,id)=>console.error('Turbo auction failure',id,e.message));}catch(e){console.error('Turbo auction scheduler failure',e.message)}};auctionTimer=setInterval(tick,250);tick();});
 let closing;
 return {server,store,sessions,auctions,sports,reconciliation,collection,finality,rewardWorker,admins,reviewers,reviewerAdmin,finalityService,close(){draining=true;server.closeStreams();worker.stop();reconciliation?.stop();rewardWorker?.stop();clearInterval(auctionTimer);return closing??=new Promise((resolve,reject)=>{const finish=()=>{try{sessions.close();auctions.close();sports?.close();reviewers?.close();admins?.close();finality?.close();collection?.close();store.close();resolve();}catch(e){reject(e);}};if(server.listening)server.close(err=>err?reject(err):finish());else finish();});}};
 }catch(e){sessions?.close();auctions?.close();sports?.close();reviewers?.close();admins?.close();finality?.close();collection?.close();store.close();throw e;}
}
