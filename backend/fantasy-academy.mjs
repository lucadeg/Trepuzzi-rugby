// Academy uses the existing Fantasy cookie session; no parallel identity system.
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const paths=Object.freeze({
 '/api/fantasy/academy/progress':'progress',
 '/api/fantasy/academy/start':'start',
 '/api/fantasy/academy/submit':'submit'
});
const domainErrors=Object.freeze({invalid_request:400,invalid_answers:400,level_locked:403,catalogue_unavailable:503,session_unavailable:404,session_expired:410,submission_conflict:409,invalid_catalogue:503});
const json=(status,body)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
export function createAcademyExecutor({query,version='v2'}){
 if(typeof query!=='function'||!['v2','v3'].includes(version))throw Error('Missing Academy query adapter');
 return async (op,userId,input)=>{
  if(!uuid.test(userId??''))throw Error('Invalid verified identity');
  let sql,args;
  switch(op){
  case 'badges':if(version!=='v3')throw Error('Invalid version');sql='select public.academy_badges_v3($1::uuid) as value';args=[userId];break;
  case 'ranking':if(version!=='v3')throw Error('Invalid version');sql='select public.academy_ranking_v3($1::uuid,$2::text) as value';args=[userId,input.period];break;
  case 'ranking-consent':if(version!=='v3')throw Error('Invalid version');sql='select public.academy_ranking_consent_v3($1::uuid,$2::boolean) as value';args=[userId,input.enabled];break;
  case 'progress':sql=version==='v3'?'select public.academy_progress_v3($1::uuid) as value':'select public.academy_progress_v2($1::uuid) as value';args=[userId];break;
  case 'start':sql=version==='v3'?'select public.academy_start_v3($1::uuid,$2::integer) as value':'select public.academy_start_v2($1::uuid,$2::integer) as value';args=[userId,input.level];break;
  case 'submit':sql=version==='v3'?'select public.academy_submit_v3($1::uuid,$2::uuid,$3::jsonb) as value':'select public.academy_submit_v2($1::uuid,$2::uuid,$3::jsonb) as value';args=[userId,input.sessionId,JSON.stringify(input.answers)];break;
  default:throw Error('Invalid Academy operation');
  }
  const r=await query(sql,args);
  const v=r?.rows?.[0]?.value;
  if(!v||typeof v!=='object'||Array.isArray(v))throw Error('Invalid Academy receipt');
  return v;
 };
}
export function createAcademyRoute({origin,enabled=false,version='v2',rankingEnabled=false,badgesEnabled=false,authenticate,verifyCsrf,rateLimit,sessionContext,execute,handle}){
 if(new URL(origin).origin!==origin||typeof enabled!=='boolean'||!['v2','v3'].includes(version)||[authenticate,verifyCsrf,rateLimit,sessionContext,execute,handle].some(f=>typeof f!=='function'))throw Error('Invalid Academy route configuration');
 return async request=>{
  const url=new URL(request.url);
  const pathname=version==='v3'&&url.pathname.startsWith('/api/fantasy/academy/v3/')?url.pathname.replace('/academy/v3/','/academy/'):version==='v2'?url.pathname:'';
  const op=version==='v3'&&pathname==='/api/fantasy/academy/badges'?'badges':version==='v3'&&pathname==='/api/fantasy/academy/ranking'?'ranking':version==='v3'&&pathname==='/api/fantasy/academy/ranking-consent'?'ranking-consent':Object.hasOwn(paths,pathname)?paths[pathname]:null;
  const read=['progress','ranking'].includes(op);
  if(!op)return handle(request);
  if(url.origin!==origin||request.headers.get('sec-fetch-site')==='cross-site')return json(403,{error:'origin'});
  if(!enabled||(op==='badges'&&badgesEnabled!==true)||(['ranking','ranking-consent'].includes(op)&&rankingEnabled!==true))return json(503,{error:'academy_disabled'});
  if(request.method!==(read?'GET':'POST'))return json(405,{error:'method_not_allowed'});
  if(!read&&request.headers.get('origin')!==origin)return json(403,{error:'origin'});
  try{
   const session=await authenticate(request);
   if(!session||!uuid.test(session.userId??''))return json(401,{error:'authentication_required'});
   if(!read&&!await verifyCsrf(session,request.headers.get('x-csrf-token')))return json(403,{error:'csrf'});
   if(!await rateLimit(session.userId))return json(429,{error:'rate_limit'});
   let input={};
   if(op==='ranking'){const period=url.searchParams.get('period');if(!['all','week','month'].includes(period)||[...url.searchParams].length!==1)return json(400,{error:'invalid_request'});input={period}}
   if(!read){
    if(request.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json')return json(415,{error:'content_type'});
    const reader=request.body?.getReader();if(!reader)return json(400,{error:'invalid_request'});
    let size=0;const chunks=[];try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>4096){await reader.cancel();return json(413,{error:'body_limit'})}chunks.push(Buffer.from(value))}}finally{reader.releaseLock()}
    try{input=JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch{return json(400,{error:'invalid_request'})}
    if(!input||typeof input!=='object'||Array.isArray(input))return json(400,{error:'invalid_request'});
    if(op==='badges'&&Object.keys(input).length!==0)return json(400,{error:'invalid_request'});
    if(op==='ranking-consent'&&(Object.keys(input).length!==1||typeof input.enabled!=='boolean'))return json(400,{error:'invalid_request'});
    if(op==='start'&&(Object.keys(input).length!==1||!Number.isInteger(input.level)||input.level<1||input.level>5))return json(400,{error:'invalid_request'});
    if(op==='submit'&&(Object.keys(input).length!==2||typeof input.sessionId!=='string'||!uuid.test(input.sessionId)||!Array.isArray(input.answers)||input.answers.length!==20||input.answers.some(a=>!Number.isInteger(a)||a<0||a>3)))return json(400,{error:'invalid_answers'});
   }
   if(read){
    const context=await sessionContext(session,request);if(!context?.csrf||!context?.sessionScope)return json(503,{error:'session_context'});
    const data=await execute(op,session.userId,input);
    return json(200,{...data,csrf:context.csrf,sessionScope:context.sessionScope});
   }
   if(op==='badges'){const context=await sessionContext(session,request);if(!context?.sessionScope)return json(503,{error:'session_context'});const data=await execute(op,session.userId,input);return json(200,{...data,sessionScope:context.sessionScope})}
   const data=await execute(op,session.userId,input);
   return json(200,data);
  }catch(e){const code=e?.code==='P0001'&&Object.hasOwn(domainErrors,e.message)?e.message:'service_unavailable';return json(domainErrors[code]??503,{error:code})}
 };
}
