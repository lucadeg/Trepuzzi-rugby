import {projectRound} from './fantasy-round-projection.mjs';
export async function runScoreBatch(db,{limit=10}={}){
 if(!Number.isInteger(limit)||limit<1||limit>100)throw Error('INVALID_BATCH_LIMIT');
 const outcomes=[];
 for(let i=0;i<limit;i++){
 const {rows}=await db.query('select * from fantasy_private.claim_score_rounds(1,60)');
 if(!rows.length)break;
 const row=rows[0];const args=[row.round_id,row.generation,row.token];
 try{
 const input=(await db.query('select fantasy_private.round_projection_input($1::uuid) as data',[row.round_id])).rows[0].data;
 const projection=projectRound(input);
 const revision=(await db.query('select fantasy_private.store_claimed_projection($1::uuid,$2::bigint,$3::uuid,$4::jsonb,$5::text,$6::jsonb)::text as revision',[...args,JSON.stringify(input),projection.sourceDigest,JSON.stringify(projection.results)])).rows[0].revision;
 const ack=await db.query('select fantasy_private.finish_score_claim($1::uuid,$2::bigint,$3::uuid,$4::text) as acknowledged',[...args,projection.sourceDigest]);
 outcomes.push({roundId:row.round_id,status:ack.rows[0].acknowledged?'processed':'pending',revision});
 }catch(error){try{await db.query('select fantasy_private.finish_score_claim($1::uuid,$2::bigint,$3::uuid,null)',args);}catch{}outcomes.push({roundId:row.round_id,status:'failed',code:error.code||'PROJECTION_FAILED'});}
 }
 return outcomes;
}
