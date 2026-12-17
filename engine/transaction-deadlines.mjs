export function createDeadlineDatabase(pool,{statementMs=5000,lockMs=2000}={}){
 if(typeof pool?.connect!=='function'||!Number.isInteger(statementMs)||statementMs<1||statementMs>60000||!Number.isInteger(lockMs)||lockMs<1||lockMs>statementMs)throw new TypeError('INVALID_DEADLINE_CONFIG');
 return Object.freeze({async query(sql,params=[]){
 const client=await pool.connect();let discard=false;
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
