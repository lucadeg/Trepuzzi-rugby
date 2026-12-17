export function createQuotaMaintenance(db,{batch=1000,maxBatches=10}={}){
 if(!db||typeof db.query!=='function'||!Number.isInteger(batch)||batch<1||batch>10000||!Number.isInteger(maxBatches)||maxBatches<1||maxBatches>100)throw new TypeError('INVALID_MAINTENANCE_CONFIG');
 let running=false;
 return async function run(){
 if(running)return {status:'skipped',reason:'ALREADY_RUNNING'};
 running=true;
 try{
 let deleted=0;
 for(let i=0;i<maxBatches;i++){
 const r=await db.query('select fantasy_private.prune_command_quota_locked($1::integer) as n',[batch]);
 const n=r.rows?.[0]?.n;
 if(n===-1)return {status:'skipped',reason:'SKIPPED_LOCKED',deleted};
 if(!Number.isInteger(n)||n<0||n>batch)throw Error('INVALID_RETENTION_RESULT');
 deleted+=n;
 if(n<batch)return {status:'completed',deleted};
 }
 return {status:'bounded',deleted};
 }finally{running=false;}
 };
}
