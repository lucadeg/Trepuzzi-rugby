import {validPayload} from './fantasy-validation.mjs';
import {createHash} from 'node:crypto';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const canonical=v=>Array.isArray(v)?v.map(canonical):v!==null&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
const json=(status,body)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
export function createFantasyHandler({origin,authenticate,verifyCsrf,rateLimit,execute,read,sessionContext}){
 if(new URL(origin).origin!==origin||[authenticate,verifyCsrf,rateLimit,execute,read,sessionContext].some(f=>typeof f!=='function'))throw Error('Invalid API configuration');
 return async function handle(request){
 try{
 const url=new URL(request.url);
 if(url.origin!==origin)return json(403,{code:'ORIGIN'});
 if(!['GET','POST'].includes(request.method))return json(405,{code:'METHOD'});
 if(request.method==='POST'&&request.headers.get('origin')!==origin)return json(403,{code:'ORIGIN'});
 const session=await authenticate(request);
 if(!session||!uuid.test(session.userId))return json(401,{code:'SESSION'});
 if(request.method==='POST'&&!await verifyCsrf(session,request.headers.get('x-csrf-token')))return json(403,{code:'CSRF'});
 if(!await rateLimit(session.userId))return json(429,{code:'RATE_LIMIT'});
 if(request.method==='GET'){
 const match=/^\/api\/fantasy\/(teams|players|lineups|leagues|league-admin|draft|standings|community|notifications)$/.exec(url.pathname);
 if(!match)return json(404,{code:'ROUTE'});
 if(request.headers.get('sec-fetch-site')==='cross-site')return json(403,{code:'ORIGIN'});
 const selection={};for(const [key,value] of url.searchParams){if(Object.hasOwn(selection,key)||!uuid.test(value)||!(['league-admin','draft'].includes(match[1])?key==='leagueId':['players','lineups','standings'].includes(match[1])&&(key==='teamId'||(key==='roundId'&&match[1]==='lineups'))))return json(400,{code:'INVALID_SELECTION'});selection[key]=value;}if(['league-admin','draft'].includes(match[1])&&!selection.leagueId)return json(400,{code:'INVALID_SELECTION'});let data;try{data=await read(match[1],session.userId,selection)}catch(e){if(e?.message==='Team unavailable'||e?.message==='Round unavailable'||e?.message==='League unavailable')return json(404,{code:'RESOURCE_UNAVAILABLE'});throw e}
 const context=await sessionContext(session,request);
 if(typeof context?.csrf!=='string'||!context.csrf||typeof context.sessionScope!=='string'||!context.sessionScope)return json(503,{code:'SESSION_CONTEXT'});
 return json(200,{...data,csrf:context.csrf,sessionScope:context.sessionScope,loginAttemptId:context.loginAttemptId??null});
 }
 if(request.headers.get('content-type')?.split(';')[0].trim()!=='application/json')return json(415,{code:'CONTENT_TYPE'});
 const reader=request.body?.getReader();if(!reader)return json(400,{code:'BODY'});
 const chunks=[];let size=0;for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>32768){await reader.cancel();return json(413,{code:'BODY_LIMIT'})}chunks.push(Buffer.from(value))}
 let payload;try{payload=JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch{return json(400,{code:'JSON'})}
 if(!payload||typeof payload!=='object'||Array.isArray(payload))return json(400,{code:'BODY'});
 const path=url.pathname;
 if(path==='/api/fantasy/transactions/reconcile'){
 if(!uuid.test(payload.key)||Object.keys(payload).length!==1)return json(400,{code:'KEY'});
 return json(200,await execute({operation:'reconcile',userId:session.userId,key:payload.key}));
 }
 const routes={'/api/fantasy/draft/configure':'draft.configure','/api/fantasy/draft/pick':'draft.pick','/api/fantasy/market/buy':'buy','/api/fantasy/market/sell':'sell','/api/fantasy/lineups/save':'lineup.save','/api/fantasy/leagues/create':'league.create','/api/fantasy/leagues/join':'league.join','/api/fantasy/leagues/h2h/configure':'h2h.configure','/api/fantasy/leagues/h2h/rounds':'h2h.rounds','/api/fantasy/leagues/knockout/configure':'knockout.configure','/api/fantasy/leagues/invites/issue':'invite.issue','/api/fantasy/leagues/invites/revoke':'invite.revoke','/api/fantasy/community/follow':'community.follow','/api/fantasy/community/unfollow':'community.unfollow','/api/fantasy/community/block':'community.block','/api/fantasy/community/unblock':'community.unblock','/api/fantasy/community/report':'community.report'};
 const operation=Object.hasOwn(routes,path)?routes[path]:null;if(!operation)return json(404,{code:'ROUTE'});
 if(!validPayload(operation,payload))return json(400,{code:'INVALID_PAYLOAD'});
 const key=request.headers.get('idempotency-key'),match=/^"(0|[1-9][0-9]*)"$/.exec(request.headers.get('if-match')||'');
 if(!key||!uuid.test(key)||!match||!Number.isSafeInteger(Number(match[1])))return json(400,{code:'TRANSACTION_HEADERS'});
 const version=Number(match[1]);
 const hash=createHash('sha256').update(JSON.stringify(canonical({operation,version,payload}))).digest('hex');
 const result=await execute({operation,userId:session.userId,key,version,hash,payload});
 if(!result||typeof result.ok!=='boolean'||!Number.isSafeInteger(result.version))return json(502,{code:'INVALID_RECEIPT'});
 return json(result.ok?200:409,result);
 }catch{return json(500,{code:'INTERNAL'})}
 }
}
