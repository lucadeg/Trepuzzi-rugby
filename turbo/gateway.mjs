import {createHash} from 'node:crypto';
import {createLeaderboardStreams} from './leaderboard-stream.mjs';
import {readFileSync} from 'node:fs';
import {createServer} from 'node:http';
const staticAssets=new Map([['/turbo/collection-ui.mjs',['collection-ui.mjs','text/javascript; charset=utf-8']],['/turbo/game-center.html',['game-center.html','text/html; charset=utf-8']],['/turbo/game-center.css',['game-center.css','text/css; charset=utf-8']],['/turbo/game-center-ui.mjs',['game-center-ui.mjs','text/javascript; charset=utf-8']],['/turbo/game-center-client.mjs',['game-center-client.mjs','text/javascript; charset=utf-8']]]);
const errors={INVALID_APPROVAL:400,FINALITY_CONFLICT:409,MATCH_NOT_ENDED:409,APPROVAL_CONFLICT:409,INVALID_PERMISSION_CHANGE:400,SELF_ASSIGNMENT_FORBIDDEN:403,UNAUTHENTICATED:401,INVALID_COLLECTION_COMMAND:400,INVALID_OPERATION:400,INVALID_SKIN:400,INCOMPATIBLE_SKIN:400,CARD_NOT_OWNED:403,INSUFFICIENT_SHARDS:409,INVALID_LEVEL:409,OPERATION_CONFLICT:409,UNKNOWN_REWARD:404,INVALID_ACTION:400,INVALID_TARGET_KIND:400,INVALID_ARMED_CARD:409,ALREADY_MODIFIED:409,INVALID_RESERVE:409,INVALID_SUBSTITUTION:409,INVALID_CAPTAIN:409,NO_ELIGIBLE_EFFECT:409,ALREADY_ACTIVE:409,PROTECTED_TARGET:409,INVALID_TARGET_OWNER:403,UNSUPPORTED_OR_UNOWNED_CARD:403,EFFECT_LIMIT:409,ATTACK_COOLDOWN:409,ACTIVATION_FROZEN:409,TARGET_SHIELDED:409,BUFF_BLOCKED:409,DELAYED_ACTIVATION_REQUIRES_SCHEDULER:409,STREAM_LIMIT:429,TOURNAMENT_NOT_FOUND:404,AUCTION_CHANGED:409,PLAYER_POOL_UNAVAILABLE:503,JOIN_REJECTED:409,START_REJECTED:409,BID_REJECTED:409,INVALID_ID:400,FORBIDDEN:403,MATCH_NOT_FOUND:404,REVISION_CONFLICT:409,REQUEST_CONFLICT:409,MATCH_NOT_LIVE:409,INVALID_REQUEST:400,CARD_NOT_HELD:409,INVALID_TARGET:400};
export function createGateway(service,{authenticate,maxBytes=16384,ipLimiter,actorLimiter,readiness,auctionService,streamOptions,collectionStore,reviewerAdmin,finalityService}={}){
 if(typeof authenticate!=='function')throw Error('AUTH_REQUIRED');
 const streams=createLeaderboardStreams(service,{...streamOptions,authenticate});
 const server=createServer(async(req,res)=>{
 const send=(status,body)=>{res.writeHead(status,{'content-type':'application/json','cache-control':'no-store'});res.end(JSON.stringify(body));};
 try{
 const ip=ipLimiter?.check(req.socket.remoteAddress??'unknown');if(ip&&!ip.allowed){res.setHeader('Retry-After',ip.retryAfter);return send(429,{error:'RATE_LIMITED'});}
 if(req.method==='GET'&&req.url==='/health/live')return send(200,{status:'ok'});
 if(req.method==='GET'&&req.url==='/health/ready'){let ready=false;try{ready=typeof readiness==='function'&&await readiness()===true;}catch{}return send(ready?200:503,{status:ready?'ready':'unavailable'});}
 const asset=staticAssets.get(new URL(req.url,'http://localhost').pathname);if(asset){if(req.method!=='GET')return send(405,{error:'METHOD_NOT_ALLOWED'});const body=readFileSync(new URL('./'+asset[0],import.meta.url));res.writeHead(200,{'content-type':asset[1],'cache-control':'no-store','x-content-type-options':'nosniff','referrer-policy':'no-referrer','content-security-policy':"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"});res.end(body);return;}
 const actor=await authenticate(req);if(typeof actor!=='string'||!actor)return send(401,{error:'UNAUTHORIZED'});
 const quota=actorLimiter?.check(actor);if(quota&&!quota.allowed){res.setHeader('Retry-After',quota.retryAfter);return send(429,{error:'RATE_LIMITED'});}
 const adminPath=new URL(req.url,'http://localhost');
 if(adminPath.pathname==='/api/turbo/admin/reviewers'&&reviewerAdmin){
 if(req.method!=='POST')return send(405,{error:'METHOD_NOT_ALLOWED'});
 if(adminPath.search)return send(400,{error:'INVALID_REQUEST'});
 if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']??''))return send(415,{error:'UNSUPPORTED_MEDIA_TYPE'});
 let size=0;const chunks=[];for await(const chunk of req){size+=chunk.length;if(size>maxBytes)return send(413,{error:'PAYLOAD_TOO_LARGE'});chunks.push(chunk);}
 let b;try{b=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks)));}catch{return send(400,{error:'INVALID_JSON'});}
 if(!b||typeof b!=='object'||Array.isArray(b)||!['grant','revoke'].includes(b.action)||Object.keys(b).some(k=>!['actor','matchId','action',...(b.action==='grant'?['expiresAt']:[])].includes(k))||![b.actor,b.matchId].every(v=>typeof v==='string'&&v.trim()&&v.length<=256)||(b.action==='grant'&&!Number.isSafeInteger(b.expiresAt)))return send(400,{error:'INVALID_REQUEST'});
 if(await authenticate(req)!==actor)return send(401,{error:'UNAUTHORIZED'});
 const token=/^Bearer ([a-f0-9]{64})$/.exec(req.headers.authorization??'');if(!token)return send(401,{error:'UNAUTHORIZED'});const sessionHash=createHash('sha256').update(token[1]).digest('hex');
 return send(200,await reviewerAdmin.change({userId:actor,sessionHash},{actor:b.actor,matchId:b.matchId,action:b.action,expiresAt:b.expiresAt}));
 }
 const finalityPath=/^\/api\/turbo\/matches\/([^/]+)\/finality$/.exec(adminPath.pathname);
 if(finalityPath&&finalityService){
 if(req.method!=='POST')return send(405,{error:'METHOD_NOT_ALLOWED'});
 if(adminPath.search)return send(400,{error:'INVALID_REQUEST'});
 let matchId;try{matchId=decodeURIComponent(finalityPath[1])}catch{return send(400,{error:'INVALID_REQUEST'});}
 if(!matchId.trim()||matchId.length>256)return send(400,{error:'INVALID_REQUEST'});
 if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']??''))return send(415,{error:'UNSUPPORTED_MEDIA_TYPE'});
 let size=0;const chunks=[];for await(const chunk of req){size+=chunk.length;if(size>maxBytes)return send(413,{error:'PAYLOAD_TOO_LARGE'});chunks.push(chunk);}
 let b;try{b=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks)));}catch{return send(400,{error:'INVALID_JSON'});}
 if(!b||typeof b!=='object'||Array.isArray(b)||Object.keys(b).some(k=>!['revision','stateDigest'].includes(k))||!Number.isSafeInteger(b.revision)||b.revision<0||typeof b.stateDigest!=='string'||!/^[a-f0-9]{64}$/.test(b.stateDigest))return send(400,{error:'INVALID_REQUEST'});
 if(await authenticate(req)!==actor)return send(401,{error:'UNAUTHORIZED'});
 const token=/^Bearer ([a-f0-9]{64})$/.exec(req.headers.authorization??'');if(!token)return send(401,{error:'UNAUTHORIZED'});const sessionHash=createHash('sha256').update(token[1]).digest('hex');
 return send(200,await finalityService.approve({userId:actor,sessionHash},{matchId,revision:b.revision,stateDigest:b.stateDigest}));
 }
 const collectionPath=new URL(req.url,'http://localhost').pathname==='/api/turbo/collection';
 if(collectionPath&&collectionStore){if(req.method==='GET')return send(200,collectionStore.view(actor));if(req.method!=='POST')return send(405,{error:'METHOD_NOT_ALLOWED'});if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']??''))return send(415,{error:'UNSUPPORTED_MEDIA_TYPE'});let size=0;const chunks=[];for await(const chunk of req){size+=chunk.length;if(size>maxBytes)return send(413,{error:'PAYLOAD_TOO_LARGE'});chunks.push(chunk);}let b;try{b=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{return send(400,{error:'INVALID_JSON'});}if(!b||!Number.isSafeInteger(b.revision)||b.revision<0)return send(400,{error:'INVALID_REQUEST'});const fields={upgrade:['cardId','operationId'],equip:['cardId','side','skinId'],open:['rewardId']};if(!Object.hasOwn(fields,b.type)||fields[b.type].some(k=>typeof b[k]!=='string'||!b[k]||b[k].length>256))return send(400,{error:'INVALID_REQUEST'});return send(200,collectionStore.change(actor,b.revision,{type:b.type,...Object.fromEntries(fields[b.type].map(k=>[k,b[k]]))}));}
 const tournament=/^\/api\/turbo\/tournaments(?:\/([^/]+)(?:\/(join|start|bid|auction|results|roster))?)?$/.exec(new URL(req.url,'http://localhost').pathname);
 if(tournament&&auctionService){const id=tournament[1]?decodeURIComponent(tournament[1]):null,action=tournament[2];if(req.method==='GET'&&id&&(!action||['auction','results','roster'].includes(action))){const x=auctionService.view(id,actor);return send(200,!action?x:{revision:x.revision,serverTime:x.serverTime,data:action==='roster'?x.state.participants[actor]?.players??[]:x.state[action]});}if(req.method!=='POST'||(id&&!['join','start','bid'].includes(action)))return send(405,{error:'METHOD_NOT_ALLOWED'});if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']??''))return send(415,{error:'UNSUPPORTED_MEDIA_TYPE'});let size=0;const chunks=[];for await(const chunk of req){size+=chunk.length;if(size>maxBytes)return send(413,{error:'PAYLOAD_TOO_LARGE'});chunks.push(chunk);}let b;try{b=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{return send(400,{error:'INVALID_JSON'});}if(!b||typeof b!=='object'||Array.isArray(b))return send(400,{error:'INVALID_REQUEST'});if(!id){if(typeof b.id!=='string'||!b.id||b.id.length>128)return send(400,{error:'INVALID_REQUEST'});return send(201,auctionService.create(actor,b.id));}if(!Number.isSafeInteger(b.revision)||b.revision<0)return send(400,{error:'INVALID_REQUEST'});if(action==='join')return send(200,auctionService.join(id,actor,b.revision));if(action==='start')return send(200,await auctionService.start(id,actor,b.revision));if(!Number.isSafeInteger(b.amount)||b.amount<=0||typeof b.playerId!=='string')return send(400,{error:'INVALID_REQUEST'});return send(200,auctionService.bid(id,actor,b.revision,b.amount,b.playerId));}
 const match=/^\/api\/turbo\/matches\/([^/]+)(\/(?:activate|arena|leaderboard|leaderboard\/history|leaderboard\/stream))?$/.exec(new URL(req.url,'http://localhost').pathname);
 if(!match)return send(404,{error:'NOT_FOUND'});
 const id=decodeURIComponent(match[1]);
 if(req.method==='GET'&&match[2]==='/arena')return send(200,service.arena(id,actor));
 if(req.method==='GET'&&!match[2])return send(200,service.view(id,actor));
 if(req.method==='GET'&&match[2]==='/leaderboard/stream'){const q=new URL(req.url,'http://localhost').searchParams;const raw=req.headers['last-event-id']??q.get('after')??'-1';if([...q.keys()].some(k=>k!=='after')||q.getAll('after').length>1||typeof raw!=='string'||!/^(?:-1|0|[1-9]\d*)$/.test(raw)||!Number.isSafeInteger(Number(raw)))return send(400,{error:'INVALID_REQUEST'});streams.open(req,res,id,actor,Number(raw));return;}
 if(req.method==='GET'&&match[2]==='/leaderboard/history'){const q=new URL(req.url,'http://localhost').searchParams;const after=q.has('after')?Number(q.get('after')):-1,limit=q.has('limit')?Number(q.get('limit')):50;if([...q.keys()].some(k=>!['after','limit'].includes(k))||q.getAll('after').length>1||q.getAll('limit').length>1||q.has('after')&&!/^(?:-1|0|[1-9]\d*)$/.test(q.get('after'))||q.has('limit')&&!/^[1-9]\d*$/.test(q.get('limit')))return send(400,{error:'INVALID_REQUEST'});return send(200,service.leaderboardHistory(id,actor,{after,limit}));}
 if(req.method==='GET'&&match[2]==='/leaderboard')return send(200,service.leaderboard(id,actor));
 if(req.method!=='POST'||match[2]!=='/activate')return send(405,{error:'METHOD_NOT_ALLOWED'});
 if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']??''))return send(415,{error:'UNSUPPORTED_MEDIA_TYPE'});
 let size=0;const chunks=[];for await(const chunk of req){size+=chunk.length;if(size>maxBytes){send(413,{error:'PAYLOAD_TOO_LARGE'});return;}chunks.push(chunk);}
 let body;try{body=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{return send(400,{error:'INVALID_JSON'});}
 if(!body||!Number.isSafeInteger(body.revision)||body.revision<0)return send(400,{error:'INVALID_REQUEST'});
 return send(200,service.activate(id,actor,body.revision,body));
 }catch(e){if(res.headersSent){res.destroy();return;}const status=errors[e.message]??500;return send(status,{error:status===500?'INTERNAL_ERROR':e.message});}
 });
 server.closeStreams=()=>streams.closeAll();server.streamCount=()=>streams.count();return server;
}
