export function createAuthVerifier(auth){
 if(typeof auth?.getUser!=='function')throw new TypeError('INVALID_AUTH_CLIENT');
 return async token=>{
  if(typeof token!=='string'||!token||token.length>8192)return null;
  const {data,error}=await auth.getUser(token);
  if(error){
   if([401,403].includes(error.status))return null;
   throw new Error('AUTH_UNAVAILABLE');
  }
  const user=data?.user;
  if(!user||user.is_anonymous!==false||typeof user.id!=='string')return null;
  return {id:user.id};
 };
}
