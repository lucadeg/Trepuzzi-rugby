import {randomBytes} from 'node:crypto';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function createVerifiedPublicIdentity({getUser,query}){
 if(typeof getUser!=='function'||typeof query!=='function')throw Error('IDENTITY_ADAPTER_REQUIRED');
 return async proof=>{
  if(typeof proof!=='string'||!proof||proof.length>12000)return null;
  const u=await getUser(proof);
  if(!u||!uuid.test(u.id??'')||u.is_anonymous!==false||typeof u.email!=='string'||!u.email||!Number.isFinite(Date.parse(u.email_confirmed_at)))return null;
  const name='Giocatore '+randomBytes(8).toString('hex');
  const r=await query('select fantasy.provision_public_fan($1::uuid,$2::text) as ok',[u.id,name]);
  if(r?.rows?.[0]?.ok!==true)throw Error('PROFILE_UNAVAILABLE');
  return u.id;
 };
}
export function createPublicAuthProvider({url,publishableKey,fetcher=fetch}){
 const root=new URL(url);if(root.protocol!=='https:'||root.pathname!=='/'||root.search||root.hash||root.username||root.password||typeof publishableKey!=='string'||!publishableKey||(!publishableKey.startsWith('sb_publishable_')))throw Error('INVALID_PROVIDER_CONFIGURATION');
 const request=async(path,{body,proof}={})=>{
  const r=await fetcher(new URL('/auth/v1/'+path,root),{method:body===undefined?'GET':'POST',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000),headers:{apikey:publishableKey,'Content-Type':'application/json',...(proof?{Authorization:'Bearer '+proof}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})});
  if(!r.ok){if(r.status===429)throw Error('RATE_LIMIT');if([400,401,403,422].includes(r.status))return null;throw Error('PROVIDER_UNAVAILABLE')}
  return r.json();
 };
 return Object.freeze({
  async register({email,password,captchaToken}){const data=await request('signup',{body:{email,password,gotrue_meta_security:{captcha_token:captchaToken}}});if(data?.access_token||data?.session)throw Error('EMAIL_CONFIRMATION_REQUIRED');return data!==null},
  async password({email,password,captchaToken}){const data=await request('token?grant_type=password',{body:{email,password,gotrue_meta_security:{captcha_token:captchaToken}}});return typeof data?.access_token==='string'?data.access_token:null},
  getUser:proof=>request('user',{proof})
 });
}
