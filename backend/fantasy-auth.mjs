import {createHash} from 'node:crypto';
const json=(status,body,cookies=[])=>{const h=new Headers({'content-type':'application/json','cache-control':'no-store'});for(const cookie of cookies)h.append('set-cookie',cookie);return new Response(JSON.stringify(body),{status,headers:h})};
const attemptPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
async function proof(request){
 if(request.headers.get('content-type')?.split(';')[0].trim()!=='application/json')return null;
 const reader=request.body?.getReader();if(!reader)return null;
 const chunks=[];let size=0;for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>16384){await reader.cancel();return null}chunks.push(Buffer.from(value))}
 try{const p=JSON.parse(Buffer.concat(chunks).toString('utf8'));return p&&typeof p==='object'&&!Array.isArray(p)&&Object.keys(p).every(k=>k==='proof'||k==='loginAttemptId')&&typeof p.proof==='string'&&p.proof.length>0&&p.proof.length<=12000&&(!Object.hasOwn(p,'loginAttemptId')||(typeof p.loginAttemptId==='string'&&attemptPattern.test(p.loginAttemptId)))?{proof:p.proof,loginAttemptId:p.loginAttemptId??null}:null}catch{return null}
}
export function createAuthHandler({origin,store,security,allowLogin,handle}){
 if(new URL(origin).origin!==origin||typeof allowLogin!=='function'||typeof handle!=='function')throw Error('Invalid auth configuration');
 return async request=>{
 const url=new URL(request.url),path=url.pathname;
 if(!['/api/fantasy/auth/login','/api/fantasy/auth/logout'].includes(path))return handle(request);
 try{
 if(request.method!=='POST')return json(405,{code:'METHOD'});
 if(url.origin!==origin||request.headers.get('origin')!==origin||request.headers.get('sec-fetch-site')==='cross-site')return json(403,{code:'ORIGIN'});
 const session=await security.authenticate(request);
 if(path.endsWith('/login')){
 if(session)return json(409,{code:'ACTIVE_SESSION'});
 if(!await allowLogin(request))return json(429,{code:'LOGIN_LIMIT'});
 const token=await proof(request);if(!token)return json(400,{code:'INVALID_PROOF'});
 let issued;try{issued=await store.issue(token.proof,token.loginAttemptId)}catch(e){if(e?.message==='Identity rejected')return json(401,{code:'IDENTITY'});throw e}
 return json(200,{ok:true},[issued.cookie,issued.csrfCookie]);
 }
 if(!session)return json(401,{code:'SESSION'});
 if(!await security.verifyCsrf(session,request.headers.get('x-csrf-token')))return json(403,{code:'CSRF'});
 const cookie=(request.headers.get('cookie')||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('__Host-fantasy='));
 const token=cookie?.slice('__Host-fantasy='.length);
 if(!token||!/^[A-Za-z0-9_-]{43}$/.test(token))return json(401,{code:'SESSION'});
 const clear=await store.revoke(createHash('sha256').update(token).digest('hex'),session.userId);
 return json(200,{ok:true},[clear,store.clearCsrfCookie()]);
 }catch{return json(503,{code:'AUTH_UNAVAILABLE'})}
 };
}
