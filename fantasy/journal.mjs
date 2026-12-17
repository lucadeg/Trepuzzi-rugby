// Persist only a transaction key and request digest, never CSRF or payload.
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function createJournal(storage,scope){
 if(!storage||typeof scope!=='string'||!scope)throw Error('Registro transazioni non disponibile');
 const name='fantasy.pending.v1:'+scope;
 function read(){
 const raw=storage.getItem(name);if(raw===null)return null;
 const x=JSON.parse(raw);
 if(!x||!uuid.test(x.key)||typeof x.digest!=='string'||!/^[a-f0-9]{64}$/.test(x.digest)||!Number.isSafeInteger(x.version)||x.version<0)throw Error('Registro transazioni non valido');
 return x;
 }
 return Object.freeze({read,save(x){const prior=read();if(prior&&(prior.key!==x.key||prior.digest!==x.digest||prior.version!==x.version))throw Error('Transazione precedente da riconciliare');storage.setItem(name,JSON.stringify(x));const check=read();if(check?.key!==x.key||check.digest!==x.digest||check.version!==x.version)throw Error('Persistenza transazione fallita')},clear(key){const prior=read();if(prior?.key!==key)throw Error('Registro transazioni modificato');storage.removeItem(name);if(read()!==null)throw Error('Rimozione transazione fallita')}});
}
export async function requestDigest(signature){const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(signature));return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('')}
