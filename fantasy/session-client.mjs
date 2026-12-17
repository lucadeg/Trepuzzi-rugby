// Identity proof is supplied by a trusted identity provider integration, never stored.
const attemptPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export function createSessionClient({base,origin,fetcher=fetch}){
 const root=new URL(base,origin);
 if(root.origin!==origin||root.search||root.hash||root.username||root.password||root.pathname.replace(/\/$/,'')!=='/api/fantasy')throw Error('Endpoint sessione non autorizzato');
 const request=async(path,options={})=>{
 const response=await fetcher(new URL(root.href.replace(/\/$/,'')+'/'+path),{credentials:'same-origin',redirect:'error',cache:'no-store',...options,signal:options.signal?AbortSignal.any([options.signal,AbortSignal.timeout(15000)]):AbortSignal.timeout(15000)});
 if(response.status===401)return {status:'unauthenticated'};
 if(!response.ok)throw Error('Servizio sessione non disponibile ('+response.status+').');
 const data=await response.json();return {status:'ok',data};
 };
 return Object.freeze({
 async login(proof,loginAttemptId=null){if(loginAttemptId!==null&&(typeof loginAttemptId!=='string'||!attemptPattern.test(loginAttemptId)))throw Error('Identificativo accesso non valido');if(typeof proof!=='string'||!proof||proof.length>12000)throw Error('Identità non valida');const result=await request('auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(loginAttemptId===null?{proof}:{proof,loginAttemptId})});if(result.status!=='ok'||result.data?.ok!==true)throw Error('Accesso non confermato');return true},
 async status(signal){const r=await request('teams',{signal});if(r.status==='unauthenticated')return null;if(typeof r.data?.csrf!=='string'||!r.data.csrf||typeof r.data.sessionScope!=='string'||!r.data.sessionScope)throw Error('Sessione non verificata');const attempt=r.data.loginAttemptId;if(attempt!=null&&(typeof attempt!=='string'||!attemptPattern.test(attempt)))throw Error('Correlazione sessione non valida');return {csrf:r.data.csrf,sessionScope:r.data.sessionScope,...(attempt==null?{}:{loginAttemptId:attempt.toLowerCase()})}},
 async logout(csrf){if(typeof csrf!=='string'||!csrf)throw Error('Sessione non verificata');const result=await request('auth/logout',{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':csrf},body:'{}'});if(result.status==='unauthenticated')return true;if(result.data?.ok!==true)throw Error('Uscita non confermata');return true}
 });
}
