const json=(status,data,cookies=[])=>{const h=new Headers({'content-type':'application/json','cache-control':'no-store','x-content-type-options':'nosniff'});for(const c of cookies)h.append('set-cookie',c);return new Response(JSON.stringify(data),{status,headers:h})};
export function createPublicAuthRoute({origin,enabled=false,provider,allowAttempt,security,store,handle}){
 if(new URL(origin).origin!==origin||typeof handle!=='function')throw Error('INVALID_AUTH_CONFIG');
 if(enabled&&[provider?.register,provider?.password,allowAttempt,security?.authenticate,store?.issue].some(f=>typeof f!=='function'))throw Error('PUBLIC_AUTH_ADAPTER_REQUIRED');
 return async request=>{
  const u=new URL(request.url),path=u.pathname;
  if(!['/api/fantasy/auth/register','/api/fantasy/auth/password'].includes(path))return handle(request);
  if(!enabled)return json(503,{code:'REGISTRATION_DISABLED'});
  if(request.method!=='POST')return json(405,{code:'METHOD'});
  if(u.origin!==origin||u.search||request.headers.get('origin')!==origin||request.headers.get('sec-fetch-site')==='cross-site')return json(403,{code:'ORIGIN'});
  try{
   if(await security.authenticate(request))return json(409,{code:'ACTIVE_SESSION'});
   if(await allowAttempt(request)!==true)return json(429,{code:'RATE_LIMIT'});
   if(request.headers.get('content-type')?.split(';')[0].trim()!=='application/json')return json(415,{code:'CONTENT_TYPE'});
   const reader=request.body?.getReader();if(!reader)return json(400,{code:'BODY'});
   const chunks=[];let size=0;for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>16384){await reader.cancel();return json(413,{code:'BODY_LIMIT'})}chunks.push(Buffer.from(value))}
   let p;try{p=JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch{return json(400,{code:'BODY'})}
   if(!p||Array.isArray(p)||Object.keys(p).length!==3||Object.keys(p).some(k=>!['email','password','captchaToken'].includes(k))||typeof p.email!=='string'||p.email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p.email)||typeof p.password!=='string'||p.password.length<(path.endsWith('/register')?12:1)||p.password.length>128||typeof p.captchaToken!=='string'||!p.captchaToken||p.captchaToken.length>4096)return json(400,{code:'INVALID_INPUT'});
   if(path.endsWith('/register')){await provider.register(p);return json(202,{accepted:true})}
   const proof=await provider.password(p);if(!proof)return json(401,{code:'IDENTITY'});
   let issued;try{issued=await store.issue(proof)}catch(e){if(e.message==='Identity rejected')return json(401,{code:'IDENTITY'});throw e}
   return json(200,{ok:true},[issued.cookie,issued.csrfCookie]);
  }catch(e){return json(e?.message==='RATE_LIMIT'?429:503,{code:e?.message==='RATE_LIMIT'?'RATE_LIMIT':'AUTH_UNAVAILABLE'})}
 };
}
