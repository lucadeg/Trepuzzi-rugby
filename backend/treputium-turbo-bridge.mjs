const reply=(status,data)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const errors={FORBIDDEN:403,MATCH_NOT_FOUND:404,REVISION_CONFLICT:409,REQUEST_CONFLICT:409,MATCH_NOT_LIVE:409,INVALID_REQUEST:400,CARD_NOT_HELD:409,INVALID_TARGET:400,FIXTURE_UNAVAILABLE:409,ROSTER_UNAVAILABLE:409,CHALLENGE_EXISTS:409,ALREADY_WAITING:409,ALREADY_PAIRED:409,QUEUE_CONFLICT:409};
export function createTurboBridge({origin,enabled=false,authenticate,verifyCsrf,rateLimit,sessionContext,service,admit,hasAdmission,scheduledMatches,matchmaking,handle}){
 if(new URL(origin).origin!==origin||[authenticate,verifyCsrf,rateLimit,sessionContext,handle].some(f=>typeof f!=='function'))throw Error('INVALID_TURBO_BRIDGE');
 if(enabled&&([service?.view,service?.activate,service?.assertJoinable,admit,hasAdmission].some(f=>typeof f!=='function')))throw Error('MISSING_TURBO_ADAPTER');
 return async request=>{
  const url=new URL(request.url);
  if(!url.pathname.startsWith('/api/fantasy/turbo/'))return handle(request);
  if(!enabled)return reply(503,{code:'TURBO_DISABLED'});
  if(url.origin!==origin||request.headers.get('sec-fetch-site')==='cross-site')return reply(403,{code:'ORIGIN'});
  const match=/^\/api\/fantasy\/turbo\/matches\/([A-Za-z0-9_-]{1,100})(?:\/(join|activate))?$/.exec(url.pathname);
  const queueRoute=/^\/api\/fantasy\/turbo\/matchmaking\/(join|status|cancel)$/.exec(url.pathname);const isSession=url.pathname==='/api/fantasy/turbo/session',isCreate=url.pathname==='/api/fantasy/turbo/challenges',isOptions=url.pathname==='/api/fantasy/turbo/options';if((!match&&!isSession&&!isCreate&&!isOptions&&!queueRoute)||url.search)return reply(404,{code:'ROUTE'});
  const [,id,matchOp]=match??[];const op=queueRoute?'queue':isCreate?'create':matchOp;
  if(request.method!==(op?'POST':'GET'))return reply(405,{code:'METHOD'});
  try{
   const session=await authenticate(request);
   if(!session||!uuid.test(session.userId??''))return reply(401,{code:'SESSION'});
   if(op&&(request.headers.get('origin')!==origin||!await verifyCsrf(session,request.headers.get('x-csrf-token'))))return reply(403,{code:'CSRF'});
   if(!await rateLimit(session.userId))return reply(429,{code:'RATE_LIMIT'});
   const actor=session.userId;
   if(isSession){const context=await sessionContext(session,request);if(typeof context?.csrf!=='string'||!context.csrf||typeof context.sessionScope!=='string'||!context.sessionScope)return reply(503,{code:'SESSION_CONTEXT'});return reply(200,{csrf:context.csrf,sessionScope:context.sessionScope,challengesEnabled:typeof scheduledMatches?.create==='function',matchmakingEnabled:typeof matchmaking?.join==='function'})}
   if(isOptions){if(typeof scheduledMatches?.options!=='function')return reply(503,{code:'OPTIONS_UNAVAILABLE'});return reply(200,await scheduledMatches.options(actor))}
   let input;
   if(op){
    if(request.headers.get('content-type')?.split(';')[0].trim()!=='application/json')return reply(415,{code:'CONTENT_TYPE'});
    const reader=request.body?.getReader();if(!reader)return reply(400,{code:'BODY'});
    const chunks=[];let size=0;for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>16384){await reader.cancel();return reply(413,{code:'BODY_LIMIT'})}chunks.push(Buffer.from(value))}
    try{input=JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch{return reply(400,{code:'JSON'})}
    if(!input||typeof input!=='object'||Array.isArray(input))return reply(400,{code:'BODY'});
   }
   if(op==='queue'){
    const action=queueRoute[1],keys=action==='status'?['fixtureId']:['fixtureId','requestId'];
    if(Object.keys(input).length!==keys.length||keys.some(k=>!uuid.test(input[k]??'')))return reply(400,{code:'INVALID_REQUEST'});
    if(typeof matchmaking?.[action]!=='function')return reply(503,{code:'MATCHMAKING_DISABLED'});
    if(action==='cancel')return reply(200,{cancelled:await matchmaking.cancel(actor,input.fixtureId,input.requestId)});
    const row=await matchmaking[action](actor,input.fixtureId,input.requestId);
    return reply(200,{state:row?.state??'none',expires:row?.expires??null,matchId:row?.match_id??null});
   }
   if(op==='create'){
    if(typeof scheduledMatches?.create!=='function')return reply(503,{code:'CHALLENGES_DISABLED'});
    if(Object.keys(input).length!==4||Object.keys(input).some(k=>!['fixtureId','opponentId','side','requestId'].includes(k)))return reply(400,{code:'INVALID_REQUEST'});
    const receipt=await scheduledMatches.create(actor,input);
    if(typeof receipt?.matchId!=='string'||!/^[a-f0-9]{48}$/.test(receipt.matchId)||typeof receipt.replayed!=='boolean')return reply(503,{code:'SERVICE_UNAVAILABLE'});
    return reply(200,{matchId:receipt.matchId,replayed:receipt.replayed});
   }
   if(op==='join'){
    if(Object.keys(input).length)return reply(400,{code:'INVALID_REQUEST'});
    await service.assertJoinable(id,actor);
    const receipt=await admit(actor,'turbo',id);
    if(receipt?.allowed===false&&receipt.reason==='MONTHLY_LIMIT')return reply(402,{code:'MONTHLY_LIMIT',remaining:0});
    if(receipt?.allowed!==true)return reply(503,{code:'ADMISSION_UNAVAILABLE'});
    return reply(200,{admitted:true,remaining:receipt.remaining??null,paid:receipt.paid===true});
   }
   if(await hasAdmission(actor,'turbo',id)!==true)return reply(403,{code:'ADMISSION_REQUIRED'});
   let view;
   if(op==='activate'){
    if(Object.keys(input).some(k=>!['revision','requestId','instanceId','targetId','selectedIds'].includes(k))||!Number.isSafeInteger(input.revision)||input.revision<0||!uuid.test(input.requestId??'')||typeof input.instanceId!=='string'||!input.instanceId||input.instanceId.length>300||typeof input.targetId!=='string'||!input.targetId||input.targetId.length>300|| (input.selectedIds!==undefined&&(!Array.isArray(input.selectedIds)||input.selectedIds.length>20||input.selectedIds.some(x=>typeof x!=='string'||!x||x.length>300))))return reply(400,{code:'INVALID_REQUEST'});
    view=await service.activate(id,actor,input.revision,input);
   }else view=await service.view(id,actor);
   const context=await sessionContext(session,request);
   if(typeof context?.csrf!=='string'||!context.csrf||typeof context.sessionScope!=='string'||!context.sessionScope)return reply(503,{code:'SESSION_CONTEXT'});
   return reply(200,{...view,csrf:context.csrf,sessionScope:context.sessionScope});
  }catch(e){const code=Object.hasOwn(errors,e?.message)?e.message:'SERVICE_UNAVAILABLE';return reply(errors[code]??503,{code})}
 };
}
