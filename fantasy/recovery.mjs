import {normalizeApplicationError} from './application-errors.mjs';

const retryable=new Set(['network','timeout','unavailable','rate_limit']);
const integer=(v,min,max)=>Number.isInteger(v)&&v>=min&&v<=max;
export class ReadHttpError extends Error{
 constructor(status,retryAfter=null){
 super('HTTP '+status);this.name='ReadHttpError';
 if(!integer(status,100,599))throw Error('Stato HTTP non valido');
 this.status=status;this.retryAfter=retryAfter;
 }
}
function retryAfterMs(value,now){
 if(typeof value!=='string'||!value.trim())return null;
 const s=value.trim();
 if(/^\d+$/.test(s))return Number(s)*1000;
 const date=Date.parse(s);return Number.isFinite(date)?Math.max(0,date-now):null;
}
function abortable(fn,signal){
 return new Promise((resolve,reject)=>{
 const abort=()=>reject(signal.reason);
 if(signal.aborted){abort();return}
 signal.addEventListener('abort',abort,{once:true});
 Promise.resolve().then(()=>{signal.throwIfAborted();return fn()}).then(resolve,reject).finally(()=>signal.removeEventListener('abort',abort));
 });
}
function sleep(ms,signal){
 return new Promise((resolve,reject)=>{
 if(signal.aborted){reject(signal.reason);return}
 const abort=()=>{clearTimeout(timer);signal.removeEventListener('abort',abort);reject(signal.reason)};
 const timer=setTimeout(()=>{signal.removeEventListener('abort',abort);resolve()},ms);
 signal.addEventListener('abort',abort,{once:true});
 });
}
export function createRecoveryManager({maxAttempts=3,baseDelayMs=500,maxDelayMs=10000,attemptTimeoutMs=10000,random=Math.random,clock=Date.now,wait=sleep}={}){
 if(!integer(maxAttempts,1,6)||!integer(baseDelayMs,1,60000)||!integer(maxDelayMs,baseDelayMs,120000)||!integer(attemptTimeoutMs,100,60000)||[random,clock,wait].some(fn=>typeof fn!=='function'))throw Error('Configurazione recupero non valida');
 return Object.freeze({
 async runRead({read,signal,isCurrent=()=>true,onRetry=()=>{}}={}){
 if([read,isCurrent,onRetry].some(fn=>typeof fn!=='function'))throw Error('Lettura non valida');
 const outer=signal??new AbortController().signal;
 const guard=()=>{outer.throwIfAborted();if(isCurrent()!==true)throw new DOMException('Contesto obsoleto','AbortError')};
 for(let attempt=1;attempt<=maxAttempts;attempt++){
 guard();
 const timeout=AbortSignal.timeout(attemptTimeoutMs),combined=AbortSignal.any([outer,timeout]);
 try{
 const result=await abortable(()=>read({signal:combined,attempt}),combined);
 guard();combined.throwIfAborted();return result;
 }catch(error){
 guard();
 const normalized=normalizeApplicationError({status:error instanceof ReadHttpError?error.status:null,error,operation:'read'});
 if(attempt===maxAttempts||!normalized.automaticRetry||!retryable.has(normalized.category))throw error;
 const retryAfter=error instanceof ReadHttpError?retryAfterMs(error.retryAfter,clock()):null;
 // A long server-mandated wait is surfaced to the caller, never shortened.
 if(retryAfter!==null&&(!Number.isFinite(retryAfter)||retryAfter>maxDelayMs))throw error;
 const n=random();if(!Number.isFinite(n)||n<0||n>1)throw Error('Jitter non valido');
 const ceiling=Math.min(maxDelayMs,baseDelayMs*2**(attempt-1));
 const delay=Math.max(retryAfter??0,Math.round(ceiling*(0.5+0.5*n)));
 onRetry(Object.freeze({attempt,nextAttempt:attempt+1,delayMs:delay,category:normalized.category}));
 guard();await abortable(()=>wait(delay,outer),outer);
 }
 }
 }
 });
}
