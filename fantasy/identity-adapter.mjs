export function createIdentityAdapter({requestProof}){
 if(typeof requestProof!=='function')throw new TypeError('Identity provider non configurato');
 let pending=false;
 return Object.freeze({
 async acquireProof({signal}={}){
 if(signal?.aborted)throw new DOMException('Accesso annullato','AbortError');
 if(pending)throw Error('Autenticazione già in corso');
 pending=true;
 try{
 const proof=await requestProof({signal});
 if(signal?.aborted)throw new DOMException('Accesso annullato','AbortError');
 if(typeof proof!=='string'||!proof.trim()||proof.length>12000)throw Error('Prova di identità non valida');
 return proof;
 }finally{pending=false}
 }
 });
}
