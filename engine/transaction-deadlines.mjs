export function createDeadlineDatabase(pool,{statementMs=5000,lockMs=2000,acquireMs=3000,acquireMs=3000}={}){
 if(typeof pool?.connect!=='function'||!Number.isInteger(acquireMs)||acquireMs<1||acquireMs>60000||!Number.isInteger(statementMs)||statementMs<1||statementMs>60000||!Number.isInteger(lockMs)||lockMs<1||lockMs>statementMs||!Number.isInteger(acquireMs)||acquireMs<1||acquireMs>60000)throw new TypeError('INVALID_DEADLINE_CONFIG');
 return Object.freeze({async query(sql,params=[]){
 let timer,expired=false;
 const pending=Promise.resolve().then(()=>pool.connect()).then(client=>{if(expired){client.release();return null;}return client;});
 const client=await Promise.race([pending,new Promise((_,reject)=>{timer=setTimeout(()=>{expired=true;reject(Object.assign(new Error('POOL_ACQUIRE_TIMEOUT'),{code:'57014'}));},acquireMs);})]).finally(()=>clearTimeout(timer));
 let discard=false;
 try{
 await client.query('BEGIN');
 await client.query("select set_config('statement_timeout',$1,true),set_config('lock_timeout',$2,true)",[String(statementMs),String(lockMs)]);
 const result=await client.query(sql,params);
 await client.query('COMMIT');
 return result;
 }catch(error){
 try{await client.query('ROLLBACK');}catch{discard=true;}
 throw error;
 }finally{client.release(discard);}
 }});
}
