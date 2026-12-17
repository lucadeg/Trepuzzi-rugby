import {createHmac} from 'node:crypto';
const pattern=/^[A-Za-z0-9_-]{43}$/;
function cookie(request,name){
 const entries=(request.headers.get('cookie')||'').split(';').map(x=>x.trim()).filter(x=>x.startsWith(name+'='));
 if(entries.length!==1)return null;
 const value=entries[0].slice(name.length+1);return pattern.test(value)?value:null;
}
export function createSessionContext({secret,verifyCsrf}){
 if(!Buffer.isBuffer(secret)||secret.length<32||typeof verifyCsrf!=='function')throw Error('Invalid session context configuration');
 const key=Buffer.from(secret);
 return async (session,request)=>{
 const token=cookie(request,'__Host-fantasy'),csrf=cookie(request,'__Host-fantasy-csrf');
 if(!token||!csrf||!session?.userId||!await verifyCsrf(session,csrf))return null;
 return {...(typeof session.loginAttemptId==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(session.loginAttemptId)?{loginAttemptId:session.loginAttemptId}:{}),csrf,sessionScope:createHmac('sha256',key).update(JSON.stringify([session.userId,token])).digest('base64url')};
 };
}
export function csrfCookie(csrf,ttlSeconds){
 if(!pattern.test(csrf)||!Number.isInteger(ttlSeconds)||ttlSeconds<60||ttlSeconds>86400)throw Error('Invalid CSRF cookie');
 return '__Host-fantasy-csrf='+csrf+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age='+ttlSeconds;
}
export const clearCsrfCookie=()=> '__Host-fantasy-csrf=; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=0';
