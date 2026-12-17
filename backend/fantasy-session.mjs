import {createHash,timingSafeEqual} from 'node:crypto';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const tokenPattern=/^[A-Za-z0-9_-]{43}$/;
const digest=s=>createHash('sha256').update(s).digest('hex');
export function createSessionSecurity({lookupSession,clock=Date.now}){
 if(typeof lookupSession!=='function')throw Error('Missing session store');
 return Object.freeze({
 async authenticate(request){
 const cookies=(request.headers.get('cookie')||'').split(';').map(x=>x.trim()).filter(x=>x.startsWith('__Host-fantasy='));
 if(cookies.length!==1)return null;
 const token=cookies[0].slice('__Host-fantasy='.length);
 if(!tokenPattern.test(token))return null;
 const row=await lookupSession(digest(token));
 if(!row||typeof row.userId!=='string'||!uuid.test(row.userId)||row.revoked!==false||!Number.isFinite(row.expiresAt)||row.expiresAt<=clock()||typeof row.csrfHash!=='string'||!/^[0-9a-f]{64}$/.test(row.csrfHash))return null;
 return Object.freeze({userId:row.userId,csrfHash:row.csrfHash,...(typeof row.loginAttemptId==='string'&&uuid.test(row.loginAttemptId)?{loginAttemptId:row.loginAttemptId}:{})});
 },
 verifyCsrf(session,token){
 if(!session||typeof token!=='string'||!tokenPattern.test(token)||typeof session.csrfHash!=='string'||!/^[0-9a-f]{64}$/.test(session.csrfHash))return false;
 return timingSafeEqual(Buffer.from(digest(token),'hex'),Buffer.from(session.csrfHash,'hex'));
 }
 });
}
