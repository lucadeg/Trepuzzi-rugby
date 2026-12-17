// Caller must supply a dedicated disposable database and independent pg clients.
export async function raceTransactions({connect,first,second,verify,timeoutMs=5000}){
 if(typeof connect!=='function'||typeof first!=='function'||typeof second!=='function'||typeof verify!=='function'||!Number.isInteger(timeoutMs)||timeoutMs<100||timeoutMs>30000)throw Error('invalid harness configuration');
 const clients=[];
 try{
 for(let i=0;i<3;i++)clients.push(await connect());
 const [a,b,reader]=clients;
 const identities=await Promise.all(clients.map(c=>c.query("select pg_backend_pid() as pid,current_database() as db")));
 const ids=identities.map(x=>x.rows[0]);
 if(new Set(ids.map(x=>x.pid)).size!==3||new Set(ids.map(x=>x.db)).size!==1||!/^fantasy_qa_[a-z0-9_]+$/.test(ids[0].db))throw Error('independent disposable QA connections required');
 let ready=0,release;
 const barrier=new Promise(resolve=>{release=resolve});
 const run=async(c,fn)=>{
 try{
 await c.query('begin');
 await c.query("select set_config('lock_timeout',$1,true),set_config('statement_timeout',$1,true)",[timeoutMs+'ms']);
 ready++;if(ready===2)release();
 await barrier;
 const value=await fn(c);
 await c.query('commit');
 return {committed:true,value};
 }catch(error){release();await c.query('rollback');return {committed:false,code:error.code??null,message:error.message};}
 };
 const results=await Promise.all([run(a,first),run(b,second)]);
 if(results.some(x=>['40P01','55P03','57014','40001'].includes(x.code)))throw Error('Concurrency gate failed: '+JSON.stringify(results));
 await verify(reader,results);
 return results;
 }finally{await Promise.allSettled(clients.map(c=>c.end()));}
}
