import {createServer} from 'node:http';
const errors={FORBIDDEN:403,MATCH_NOT_FOUND:404,REVISION_CONFLICT:409,REQUEST_CONFLICT:409,MATCH_NOT_LIVE:409,INVALID_REQUEST:400,CARD_NOT_HELD:409,INVALID_TARGET:400};
export function createGateway(service,{authenticate,maxBytes=16384,ipLimiter,actorLimiter,readiness}={}){
 if(typeof authenticate!=='function')throw Error('AUTH_REQUIRED');
 return createServer(async(req,res)=>{
 const send=(status,body)=>{res.writeHead(status,{'content-type':'application/json','cache-control':'no-store'});res.end(JSON.stringify(body));};
 try{
 const ip=ipLimiter?.check(req.socket.remoteAddress??'unknown');if(ip&&!ip.allowed){res.setHeader('Retry-After',ip.retryAfter);return send(429,{error:'RATE_LIMITED'});}
 if(req.method==='GET'&&req.url==='/health/live')return send(200,{status:'ok'});
 if(req.method==='GET'&&req.url==='/health/ready'){let ready=false;try{ready=typeof readiness==='function'&&await readiness()===true;}catch{}return send(ready?200:503,{status:ready?'ready':'unavailable'});}
 const actor=await authenticate(req);if(typeof actor!=='string'||!actor)return send(401,{error:'UNAUTHORIZED'});
 const quota=actorLimiter?.check(actor);if(quota&&!quota.allowed){res.setHeader('Retry-After',quota.retryAfter);return send(429,{error:'RATE_LIMITED'});}
 const match=/^\/api\/turbo\/matches\/([^/]+)(\/activate)?$/.exec(new URL(req.url,'http://localhost').pathname);
 if(!match)return send(404,{error:'NOT_FOUND'});
 const id=decodeURIComponent(match[1]);
 if(req.method==='GET'&&!match[2])return send(200,service.view(id,actor));
 if(req.method!=='POST'||!match[2])return send(405,{error:'METHOD_NOT_ALLOWED'});
 if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']??''))return send(415,{error:'UNSUPPORTED_MEDIA_TYPE'});
 let size=0;const chunks=[];for await(const chunk of req){size+=chunk.length;if(size>maxBytes){send(413,{error:'PAYLOAD_TOO_LARGE'});return;}chunks.push(chunk);}
 let body;try{body=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{return send(400,{error:'INVALID_JSON'});}
 if(!body||!Number.isSafeInteger(body.revision)||body.revision<0)return send(400,{error:'INVALID_REQUEST'});
 return send(200,service.activate(id,actor,body.revision,body));
 }catch(e){const status=errors[e.message]??500;return send(status,{error:status===500?'INTERNAL_ERROR':e.message});}
 });
}
