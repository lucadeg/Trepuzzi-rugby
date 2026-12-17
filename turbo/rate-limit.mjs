export class RateLimiter{
 constructor({limit=60,windowMs=60000,maxKeys=10000,clock=Date.now}={}){if(![limit,windowMs,maxKeys].every(n=>Number.isSafeInteger(n)&&n>0))throw Error('INVALID_LIMIT');Object.assign(this,{limit,windowMs,maxKeys,clock,buckets:new Map()});}
 check(key){const now=this.clock();let b=this.buckets.get(key);if(!b||now>=b.end){if(!b&&this.buckets.size>=this.maxKeys){for(const [k,v] of this.buckets)if(now>=v.end)this.buckets.delete(k);if(this.buckets.size>=this.maxKeys)return {allowed:false,retryAfter:Math.ceil(this.windowMs/1000)};}b={count:0,end:now+this.windowMs};this.buckets.set(key,b);}if(b.count>=this.limit)return {allowed:false,retryAfter:Math.max(1,Math.ceil((b.end-now)/1000))};b.count++;return {allowed:true,retryAfter:0};}
}
