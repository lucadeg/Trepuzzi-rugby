import {randomUUID} from 'node:crypto';
export function createHttpHandler(dispatch){
 if(typeof dispatch!=='function')throw new TypeError('INVALID_DISPATCH');
 return async function handle(request){
  const requestId=randomUUID();
  const respond=(status,body)=>new Response(JSON.stringify({...body,requestId}),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff','x-request-id':requestId,...(status===429?{'retry-after':'60'}:{})}});
  try{
   if(request.method!=='POST')return respond(405,{code:'METHOD_NOT_ALLOWED'});
   if(request.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json')return respond(415,{code:'UNSUPPORTED_MEDIA_TYPE'});
   const command=new URL(request.url).pathname.split('/').pop();
   if(!request.body)return respond(400,{code:'INVALID_INPUT'});
   const reader=request.body.getReader();let size=0;const chunks=[];
   try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>16384){await reader.cancel();return respond(413,{code:'PAYLOAD_TOO_LARGE'});}chunks.push(value);}}finally{reader.releaseLock();}
   let body;try{body=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks)));}catch{return respond(400,{code:'INVALID_JSON'});}
   const result=await dispatch({authorization:request.headers.get('authorization'),command,body});
   return respond(result.status,result.body);
  }catch{return respond(500,{code:'INTERNAL_ERROR'});}
 };
}
