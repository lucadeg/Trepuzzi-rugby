import {csrfCookie,clearCsrfCookie} from './fantasy-session-context.mjs';
import {randomBytes,createHash} from 'node:crypto';
const hash=x=>createHash('sha256').update(x).digest('hex');
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function createSessionStore({query,verifyIdentity,ttlSeconds=3600,limit=60}){
 if(typeof query!=='function'||typeof verifyIdentity!=='function'||!Number.isInteger(ttlSeconds)||ttlSeconds<60||ttlSeconds>86400||!Number.isInteger(limit)||limit<1||limit>10000)throw Error('Invalid configuration');
 return Object.freeze({
 async issue(identityProof){
 const user=await verifyIdentity(identityProof);
 if(typeof user!=='string'||!uuid.test(user))throw Error('Identity rejected');
 const token=randomBytes(32).toString('base64url'),csrf=randomBytes(32).toString('base64url');
 await query("insert into fantasy.sessions(token_hash,user_id,csrf_hash,expires_at) values($1,$2,$3,clock_timestamp()+$4*interval '1 second')",[hash(token),user,hash(csrf),ttlSeconds]);
 return {cookie:'__Host-fantasy='+token+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age='+ttlSeconds,csrf,csrfCookie:csrfCookie(csrf,ttlSeconds)};
 },
 async lookupSession(tokenHash){
 const r=await query('select user_id as "userId",csrf_hash as "csrfHash",extract(epoch from expires_at)*1000 as "expiresAt",revoked_at is not null as revoked from fantasy.sessions where token_hash=$1',[tokenHash]);
 const row=r.rows[0];return row?{...row,expiresAt:Number(row.expiresAt)}:null;
 },
 async revoke(tokenHash,userId){
 await query('update fantasy.sessions set revoked_at=clock_timestamp() where token_hash=$1 and user_id=$2 and revoked_at is null',[tokenHash,userId]);
 return '__Host-fantasy=; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=0';
 },
 clearCsrfCookie,
 async rateLimit(userId){
 const r=await query("insert into fantasy.rate_windows(user_id,window_start,hits) values($1,clock_timestamp(),1) on conflict(user_id) do update set hits=case when fantasy.rate_windows.window_start<=clock_timestamp()-interval '60 seconds' then 1 else least(fantasy.rate_windows.hits+1,10001) end,window_start=case when fantasy.rate_windows.window_start<=clock_timestamp()-interval '60 seconds' then clock_timestamp() else fantasy.rate_windows.window_start end returning hits",[userId]);
 return Number(r.rows[0]?.hits)<=limit;
 }
 });
}
