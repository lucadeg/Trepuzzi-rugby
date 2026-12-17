export function createDraftWorker({query,batchSize=20,report=()=>{}}){
 if(typeof query!=='function'||typeof report!=='function'||!Number.isInteger(batchSize)||batchSize<1||batchSize>100)throw Error('Invalid worker configuration');
 let running=false;
 return async function tick(){
 if(running)return {busy:true};
 running=true;
 try{
 const result=await query('select * from fantasy.expired_drafts($1)',[batchSize]);
 if(!Array.isArray(result?.rows)||result.rows.length>batchSize)throw Error('Invalid discovery response');
 const summary={discovered:result.rows.length,resolved:0,skipped:0,failed:0};
 for(const row of result.rows){
 try{
 if(typeof row.league_id!=='string'||!Number.isSafeInteger(Number(row.version))||Number(row.version)<0)throw Error('Invalid candidate');
 const r=await query('select fantasy.resolve_draft_timeout($1,$2) as receipt',[row.league_id,row.version]);
 const receipt=r?.rows?.[0]?.receipt;
 if(r.rows.length!==1||receipt?.ok!==true||Number(receipt.version)!==Number(row.version)+1||typeof receipt.skipped!=='boolean')throw Error('Invalid timeout receipt');
 summary.resolved++;if(receipt.skipped)summary.skipped++;
 }catch(error){summary.failed++;report({type:'draft.timeout.failed',leagueId:row.league_id,message:String(error?.message??error)})}
 }
 return summary;
 }finally{running=false}
 };
}
