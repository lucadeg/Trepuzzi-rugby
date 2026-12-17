// Server-only Fetch API handler. Do not serve this directory as frontend assets.
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const errors={invalid_request:400,invalid_answers:400,level_locked:403,catalogue_unavailable:503,session_unavailable:404,session_expired:410,submission_conflict:409,invalid_catalogue:503};
function response(status,value){return new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}})}
async function body(request){if(!request.headers.get('content-type')?.toLowerCase().startsWith('application/json')||!request.body)throw Error('invalid_request');const reader=request.body.getReader(),decoder=new TextDecoder();let size=0,out='';try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>4096){await reader.cancel();throw Error('invalid_request')}out+=decoder.decode(value,{stream:true})}out+=decoder.decode();return JSON.parse(out)}catch{throw Error('invalid_request')}finally{reader.releaseLock()}}
export function createAcademyApi({supabaseUrl,publishableKey,serviceRoleKey,fetcher=fetch}){
 const url=new URL(supabaseUrl);
 if(url.protocol!=='https:'||url.username||url.password||url.search||url.hash||url.pathname!=='/'||!publishableKey||!serviceRoleKey||publishableKey===serviceRoleKey)throw Error('Invalid server configuration');
 async function requestUpstream(path,headers,options={}){return fetcher(new URL(path,url),{...options,headers,redirect:'error',cache:'no-store',signal:AbortSignal.timeout(10000)})}
 return async function handle(request){
  const token=request.headers.get('authorization')?.match(/^Bearer ([^\s]+)$/i)?.[1];
  if(!token||token.length>8192)return response(401,{error:'authentication_required'});
  const route=new URL(request.url).pathname.replace(/\/$/,'').split('/').at(-1);
  if(!['progress','start','submit'].includes(route))return response(404,{error:'not_found'});
  if(request.method!==(route==='progress'?'GET':'POST'))return response(405,{error:'method_not_allowed'});
  try{
   const user=await requestUpstream('/auth/v1/user',{apikey:publishableKey,Authorization:'Bearer '+token});
   if(!user.ok)return response(user.status===401||user.status===403?401:503,{error:user.status===401||user.status===403?'authentication_required':'service_unavailable'});
   const identity=await user.json();
   if(!UUID.test(identity.id??'')||identity.is_anonymous===true)return response(401,{error:'authentication_required'});
   let rpc='academy_progress_v2',args={p_user:identity.id};
   if(route!=='progress'){
    const input=await body(request);
    if(!input||typeof input!=='object'||Array.isArray(input))return response(400,{error:'invalid_request'});
    if(route==='start'){
     if(Object.keys(input).length!==1||!Number.isInteger(input.level)||input.level<1||input.level>5)return response(400,{error:'invalid_request'});
     rpc='academy_start_v2';args.p_level=input.level;
    }else{
     if(Object.keys(input).length!==2||!UUID.test(input.sessionId??'')||!Array.isArray(input.answers)||input.answers.length!==20||input.answers.some(a=>!Number.isInteger(a)||a<0||a>3))return response(400,{error:'invalid_answers'});
     rpc='academy_submit_v2';args.p_session=input.sessionId;args.p_answers=input.answers;
    }
   }
   const result=await requestUpstream('/rest/v1/rpc/'+rpc,{apikey:serviceRoleKey,Authorization:'Bearer '+serviceRoleKey,'Content-Type':'application/json',Accept:'application/json'},{method:'POST',body:JSON.stringify(args)});
   const value=await result.json();
   if(!result.ok){const code=Object.hasOwn(errors,value?.message)?value.message:'service_unavailable';return response(errors[code]??503,{error:code})}
   return response(200,value);
  }catch(e){if(e instanceof Error&&e.message==='invalid_request')return response(400,{error:'invalid_request'});return response(503,{error:'service_unavailable'})}
 }
}
